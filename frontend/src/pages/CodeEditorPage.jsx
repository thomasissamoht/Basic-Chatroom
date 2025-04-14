// src/pages/CodeEditorPage.jsx
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import CodeMirror from '@uiw/react-codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { json } from '@codemirror/lang-json';
import { oneDark } from '@codemirror/theme-one-dark';
import { EditorView } from '@codemirror/view'; // Import EditorView for extensions
import debounce from 'lodash.debounce';
import { useAuth } from '../context/AuthContext'; // Corrected import
import { io } from "socket.io-client";
import '../styles/CodeEditorPage.css';

const SOCKET_URL = 'http://localhost:53841';
const CODE_CHANGE_DEBOUNCE_MS = 750;

const languageMap = { /* ... as before ... */
    javascript: () => javascript({ jsx: true }), python: () => python(), html: () => html(), css: () => css(), json: () => json(), plaintext: () => [],
};
const availableLanguages = Object.keys(languageMap);


function CodeEditorPage() {
    const { docId } = useParams();
    // --- CORRECTED: Destructure logout ---
    const { authState, logout } = useAuth(); // Get logout function
    // --- END CORRECTION ---
    const navigate = useNavigate();

    const [code, setCode] = useState('// Loading document...');
    const [language, setLanguage] = useState('javascript');
    const [isConnected, setIsConnected] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [serverState, setServerState] = useState('');

    const socketRef = useRef(null);
    const isUpdateFromSocket = useRef(false);

    const debouncedEmitCodeChange = useRef( /* ... as before ... */
        debounce((newCode) => { if (socketRef.current?.connected) { console.log('Emitting code_change'); socketRef.current.emit('code_change', { content: newCode }); setServerState(newCode); } }, CODE_CHANGE_DEBOUNCE_MS)
    ).current;

    const onCodeMirrorChange = useCallback((value, viewUpdate) => { /* ... as before ... */
        if (isUpdateFromSocket.current) { isUpdateFromSocket.current = false; return; } setCode(value); debouncedEmitCodeChange(value);
    }, [debouncedEmitCodeChange]);

    const handleLanguageChange = (event) => { /* ... as before ... */
        const newLanguage = event.target.value; setLanguage(newLanguage); if (socketRef.current?.connected) { console.log(`Emitting language_change: ${newLanguage}`); socketRef.current.emit('language_change', { language: newLanguage }); }
    };

    useEffect(() => { /* ... socket connection logic ... */
        if (!authState.token || !docId) { console.error("Auth token or docId missing."); navigate('/login'); return; }
        if (socketRef.current) return;

        console.log(`Attempting Socket.IO connection for code doc: ${docId}`);
        socketRef.current = io(SOCKET_URL, { auth: { token: authState.token } });
        const socket = socketRef.current;

        socket.on('connect', () => { console.log('Socket.IO Connected:', socket.id); setIsConnected(true); socket.emit('join_code_doc', docId); });
        socket.on('disconnect', (reason) => { console.log('Socket.IO Disconnected:', reason); setIsConnected(false); setCode(`// Disconnected: ${reason}.`); setIsLoading(true); });
        // --- connect_error handler now has access to logout and navigate from closure ---
        socket.on('connect_error', (error) => { console.error('Socket.IO Conn Error:', error); setIsConnected(false); setCode(`// Conn Error: ${error.message}`); setIsLoading(true); if (error.message.includes('Auth error')) { logout(); navigate('/login', { replace: true }); } });
        socket.on('doc_loaded', (data) => { console.log('Document loaded:', data); isUpdateFromSocket.current = true; setCode(data.content || ''); const loadedLang = data.language?.toLowerCase() || 'plaintext'; setLanguage(availableLanguages.includes(loadedLang) ? loadedLang : 'plaintext'); setServerState(data.content || ''); setIsLoading(false); });
        socket.on('doc_updated', (data) => { if (data.content !== serverState) { console.log('Document updated from server'); isUpdateFromSocket.current = true; setCode(data.content); setServerState(data.content); } });
        socket.on('language_updated', (data) => { console.log('Language updated:', data.language); const updatedLang = data.language?.toLowerCase() || 'plaintext'; setLanguage(availableLanguages.includes(updatedLang) ? updatedLang : 'plaintext'); });
        socket.on('error_message', (errorMessage) => { console.error('Server error msg:', errorMessage); });

        return () => { /* ... same cleanup ... */
            if (socketRef.current) { console.log('Disconnecting Code Editor Socket...'); socketRef.current.off(); socketRef.current.disconnect(); socketRef.current = null; }
        };
    // --- Include logout/navigate in dependency array as they are used in effect ---
    }, [docId, authState.token, navigate, logout]);

    const getLanguageExtension = useCallback(() => { /* ... as before ... */
        const langLoader = languageMap[language]; return langLoader ? [langLoader()] : [languageMap['plaintext']()];
    }, [language]);

    return (
        <div className="code-editor-page-container">
            <div className="editor-header"> {/* ... header content with language selector ... */ }
                 <h3>Editor: {docId}</h3>
                 <div className="language-selector-container">
                     <label htmlFor="language-select">Language:</label>
                     <select id="language-select" value={language} onChange={handleLanguageChange} disabled={isLoading || !isConnected} className="language-select-dropdown" >
                         {availableLanguages.map(lang => (<option key={lang} value={lang}>{lang}</option>))}
                     </select>
                 </div>
                 <span>Status: {isConnected ? 'Connected' : 'Disconnected'}</span>
            </div>
            {isLoading ? ( <div className="loading-indicator">Loading document...</div> ) : (
                <CodeMirror
                    value={code}
                    height="calc(100vh - 100px)" // Adjust if header/navbar height differs
                    theme={oneDark}
                    extensions={[ ...getLanguageExtension(), EditorView.lineWrapping ]}
                    onChange={onCodeMirrorChange}
                    className="codemirror-editor-instance"
                    basicSetup={{ lineNumbers: true, highlightActiveLine: true, highlightSelectionMatches: true }}
                />
            )}
        </div>
    );
}

export default CodeEditorPage;