import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import '../styles/DocsHomePage.css';

const API_BASE_URL = 'http://localhost:53841';

const slugifyDocId = (value) => value
  .trim()
  .toLowerCase()
  .replace(/[^a-z0-9\s-]/g, '')
  .replace(/\s+/g, '-')
  .replace(/-+/g, '-')
  .replace(/^-|-$/g, '');

function DocsHomePage() {
  const navigate = useNavigate();
  const { authState } = useAuth();
  const [docInput, setDocInput] = useState('');
  const [docs, setDocs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [deletingDocId, setDeletingDocId] = useState('');
  const [error, setError] = useState('');

  const token = authState?.token || '';
  const username = authState?.user?.username || 'User';

  const recentDocs = useMemo(() => docs.slice(0, 8), [docs]);

  const fetchDocs = async () => {
    if (!token) return;
    setIsLoading(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE_URL}/api/docs`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload?.message || 'Failed to load docs.');
      }
      setDocs(Array.isArray(payload) ? payload : []);
    } catch (err) {
      setError(err.message || 'Failed to load docs.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDocs();
  }, [token]);

  const openDoc = (docId) => {
    if (!docId) return;
    navigate(`/docs/${docId}`);
  };

  const handleCreateOrOpen = (event) => {
    event.preventDefault();
    const normalized = slugifyDocId(docInput);
    if (!normalized) return;
    openDoc(normalized);
  };

  const handleDeleteDoc = async (docId) => {
    if (!docId) return;
    const confirmed = window.confirm(`Delete document "${docId}"? This cannot be undone.`);
    if (!confirmed) return;

    setDeletingDocId(docId);
    setError('');
    try {
      const response = await fetch(`${API_BASE_URL}/api/docs/${encodeURIComponent(docId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload?.message || 'Failed to delete document.');
      }

      setDocs((prev) => prev.filter((doc) => doc.docId !== docId));
    } catch (err) {
      setError(err.message || 'Failed to delete document.');
    } finally {
      setDeletingDocId('');
    }
  };

  return (
    <div className="docs-home-wrap">
      <header className="docs-home-header">
        <h1>Docs Workspace</h1>
        <p>Welcome, {username}. Choose an existing shared doc or create a new one.</p>
      </header>

      <section className="docs-create-card">
        <h2>Create / Open a Document</h2>
        <form onSubmit={handleCreateOrOpen} className="docs-create-form">
          <input
            type="text"
            value={docInput}
            onChange={(e) => setDocInput(e.target.value)}
            placeholder="Example: interview-notes-round-2"
            className="docs-input"
          />
          <button type="submit" className="docs-open-btn" disabled={!slugifyDocId(docInput)}>
            Open Document
          </button>
        </form>
      </section>

      <section className="docs-list-card">
        <h2>Recent Documents</h2>
        {isLoading && <p>Loading docs...</p>}
        {!isLoading && error && <p className="docs-error">{error}</p>}
        {!isLoading && !error && recentDocs.length === 0 && (
          <p>No docs yet. Create the first one above.</p>
        )}
        {!isLoading && !error && recentDocs.length > 0 && (
          <ul className="docs-list">
            {recentDocs.map((doc) => (
              <li key={doc.docId} className="docs-list-item">
                <div>
                  <div className="docs-id">{doc.docId}</div>
                  <div className="docs-meta">
                    Last modified: {new Date(doc.lastModified).toLocaleString()}
                  </div>
                </div>
                <div className="docs-row-actions">
                  <button type="button" className="docs-open-inline-btn" onClick={() => openDoc(doc.docId)}>
                    Open
                  </button>
                  <button
                    type="button"
                    className="docs-delete-inline-btn"
                    onClick={() => handleDeleteDoc(doc.docId)}
                    disabled={deletingDocId === doc.docId}
                  >
                    {deletingDocId === doc.docId ? 'Deleting...' : 'Delete'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default DocsHomePage;
