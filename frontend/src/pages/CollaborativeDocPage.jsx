import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext';
import '../styles/CollaborativeDocPage.css';

const SOCKET_URL = 'http://localhost:53841';
const USER_COLOR_PALETTE = [
  [255, 228, 196],
  [219, 234, 254],
  [209, 250, 229],
  [252, 231, 243],
  [237, 233, 254],
  [220, 252, 231],
  [254, 249, 195],
  [254, 226, 226],
  [224, 242, 254],
  [204, 251, 241],
];

const hashString = (value) => {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = ((hash << 5) - hash) + value.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
};

const getUserColor = (username) => {
  const base = USER_COLOR_PALETTE[hashString(username || 'user') % USER_COLOR_PALETTE.length];
  return `rgb(${base[0]}, ${base[1]}, ${base[2]})`;
};

const escapeHtml = (text) => text
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');

const looksLikeHtml = (value) => /<\/?[a-z][\s\S]*>/i.test(value);

const buildUserColoredHtmlFromText = (text, username, color) => {
  const lines = (text || '').split('\n');
  return lines.map((line) => {
    const safeLine = line.length > 0 ? escapeHtml(line) : '&nbsp;';
    return `<span class="author-chunk" data-author="${escapeHtml(username)}" style="--author-color: ${color}">${safeLine}</span>`;
  }).join('<br>');
};

function CollaborativeDocPage() {
  const { docId } = useParams();
  const navigate = useNavigate();
  const { authState, logout } = useAuth();
  const socketRef = useRef(null);
  const editorRef = useRef(null);
  const emitTimerRef = useRef(null);
  const [contentHtml, setContentHtml] = useState('');
  const [isConnected, setIsConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [lastEditedBy, setLastEditedBy] = useState('');
  const [participants, setParticipants] = useState([]);

  const safeDocId = useMemo(() => (docId || 'shared-doc').trim(), [docId]);
  const currentUsername = authState?.user?.username || 'Anonymous';
  const currentUserColor = useMemo(() => getUserColor(currentUsername), [currentUsername]);

  const scheduleEmit = (nextHtml) => {
    if (!socketRef.current?.connected) return;
    if (emitTimerRef.current) {
      clearTimeout(emitTimerRef.current);
    }

    emitTimerRef.current = setTimeout(() => {
      if (!socketRef.current?.connected) return;
      socketRef.current.emit('doc_content_change', {
        docId: safeDocId,
        content: nextHtml,
      });
    }, 120);
  };

  const placeCaretAfter = (node) => {
    const selection = window.getSelection();
    if (!selection) return;
    const range = document.createRange();
    range.setStartAfter(node);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
  };

  const insertStyledFragmentAtCursor = (fragment) => {
    const selection = window.getSelection();
    const editor = editorRef.current;
    if (!selection || !editor || selection.rangeCount === 0) return false;

    const range = selection.getRangeAt(0);
    if (!editor.contains(range.commonAncestorContainer)) return false;

    range.deleteContents();
    const lastNode = fragment.lastChild;
    range.insertNode(fragment);
    if (lastNode) {
      placeCaretAfter(lastNode);
    }
    return true;
  };

  const buildAuthorSpan = (text) => {
    const span = document.createElement('span');
    span.className = 'author-chunk';
    span.dataset.author = currentUsername;
    span.style.setProperty('--author-color', currentUserColor);
    span.textContent = text;
    return span;
  };

  const insertStyledText = (text) => {
    const fragment = document.createDocumentFragment();
    fragment.appendChild(buildAuthorSpan(text));
    return insertStyledFragmentAtCursor(fragment);
  };

  const insertStyledMultilineText = (text) => {
    const lines = text.split('\n');
    const fragment = document.createDocumentFragment();
    lines.forEach((line, index) => {
      if (line.length > 0) {
        fragment.appendChild(buildAuthorSpan(line));
      }
      if (index < lines.length - 1) {
        fragment.appendChild(document.createElement('br'));
      }
    });
    return insertStyledFragmentAtCursor(fragment);
  };

  const syncEditorHtml = (nextHtml) => {
    const editor = editorRef.current;
    if (!editor) return;
    if (editor.innerHTML === nextHtml) return;
    editor.innerHTML = nextHtml;
  };

  useEffect(() => {
    if (!authState.token) {
      navigate('/login', { replace: true });
      return;
    }

    const socket = io(SOCKET_URL, { auth: { token: authState.token } });
    socketRef.current = socket;

    socket.on('connect', () => {
      setIsConnected(true);
      socket.emit('join_text_doc', { docId: safeDocId });
    });

    socket.on('disconnect', () => {
      setIsConnected(false);
    });

    socket.on('connect_error', (error) => {
      if (error.message.includes('Auth error')) {
        logout();
        navigate('/login', { replace: true });
      }
    });

    socket.on('doc_loaded', (payload) => {
      const incoming = payload?.content || '';
      const normalized = looksLikeHtml(incoming)
        ? incoming
        : buildUserColoredHtmlFromText(incoming, payload?.updatedBy || currentUsername, getUserColor(payload?.updatedBy || currentUsername));
      setContentHtml(normalized);
      syncEditorHtml(normalized);
      setLastEditedBy(payload?.updatedBy || '');
      setParticipants(Array.isArray(payload?.participants) ? payload.participants : []);
      setIsLoading(false);
    });

    socket.on('doc_updated', (payload) => {
      const incoming = payload?.content || '';
      const normalized = looksLikeHtml(incoming)
        ? incoming
        : buildUserColoredHtmlFromText(incoming, payload?.updatedBy || 'Unknown', getUserColor(payload?.updatedBy || 'Unknown'));
      setContentHtml(normalized);
      syncEditorHtml(normalized);
      setLastEditedBy(payload?.updatedBy || '');
    });

    socket.on('doc_presence_update', (payload) => {
      setParticipants(Array.isArray(payload?.participants) ? payload.participants : []);
    });

    return () => {
      if (emitTimerRef.current) {
        clearTimeout(emitTimerRef.current);
      }
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [authState.token, navigate, logout, safeDocId, currentUsername]);

  useEffect(() => {
    syncEditorHtml(contentHtml);
  }, [contentHtml]);

  const onEditorInput = () => {
    const editor = editorRef.current;
    if (!editor) return;
    const nextHtml = editor.innerHTML;
    setContentHtml(nextHtml);
    scheduleEmit(nextHtml);
  };

  const onEditorKeyDown = (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    if (event.key === 'Tab') {
      event.preventDefault();
      if (insertStyledText('    ')) {
        onEditorInput();
      }
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      if (insertStyledMultilineText('\n')) {
        onEditorInput();
      }
      return;
    }

    if (event.key.length === 1) {
      event.preventDefault();
      if (insertStyledText(event.key)) {
        onEditorInput();
      }
    }
  };

  const onEditorPaste = (event) => {
    event.preventDefault();
    const pastedText = event.clipboardData?.getData('text/plain') || '';
    if (!pastedText) return;
    if (insertStyledMultilineText(pastedText)) {
      onEditorInput();
    }
  };

  const shareUrl = `${window.location.origin}/docs/${safeDocId}`;
  const legendUsers = Array.from(new Set([
    ...participants,
    currentUsername,
  ])).filter(Boolean);

  return (
    <div className="doc-page-wrap">
      <header className="doc-topbar">
        <div>
          <h1 className="doc-title">Collaborative Document</h1>
          <p className="doc-meta">Document ID: {safeDocId}</p>
        </div>
        <div className="doc-status-wrap">
          <span className={`doc-status ${isConnected ? 'connected' : 'disconnected'}`}>
            {isConnected ? 'Connected' : 'Disconnected'}
          </span>
          <button
            type="button"
            className="doc-copy-btn"
            onClick={() => navigator.clipboard.writeText(shareUrl)}
          >
            Copy Share Link
          </button>
        </div>
      </header>

      <div className="doc-legend" aria-label="Participant colors">
        {legendUsers.map((username) => (
          <div key={username} className="doc-legend-item">
            <span className="doc-legend-chip" style={{ backgroundColor: getUserColor(username) }} />
            <span className="doc-legend-name">{username}</span>
          </div>
        ))}
      </div>

      <main className="doc-canvas">
        {isLoading ? (
          <p className="doc-loading">Loading shared document...</p>
        ) : (
          <div
            ref={editorRef}
            className="doc-editor"
            contentEditable
            suppressContentEditableWarning
            data-placeholder="Start typing here. Changes sync live for everyone on the same document URL."
            onInput={onEditorInput}
            onKeyDown={onEditorKeyDown}
            onPaste={onEditorPaste}
          />
        )}
      </main>

      <footer className="doc-footer">
        <span>Share this link with teammates: {shareUrl}</span>
        {lastEditedBy && <span>Last remote edit by: {lastEditedBy}</span>}
      </footer>
    </div>
  );
}

export default CollaborativeDocPage;
