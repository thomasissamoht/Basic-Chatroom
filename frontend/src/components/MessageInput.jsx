// src/components/MessageInput.jsx
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import '../styles/Home.css'; // Assuming input styles are here
import '../styles/MessageInput.css'; // Styles for input area

const BACKEND_URL = 'http://localhost:53841';

const TYPING_TIMER_LENGTH = 2000;

// Note: Removed commonLanguages array

function MessageInput({ onSendMessage, onSendFile, socket }) { // Socket needed for typing indicators
    const [messageText, setMessageText] = useState('');
    const [isUploading, setIsUploading] = useState(false);
    const [uploadError, setUploadError] = useState('');
    // REMOVED: isCodeMode state
    // REMOVED: selectedLanguage state
    const fileInputRef = useRef(null);
    const { authState } = useAuth();

    // Typing Indicator State (Keep this)
    const typingTimeoutRef = useRef(null);
    const isTypingRef = useRef(false);

    // emitStopTyping function (Keep this)
    const emitStopTyping = useCallback(() => {
        if (!socket || !isTypingRef.current) return;
        socket.emit('stop_typing');
        isTypingRef.current = false;
        if (typingTimeoutRef.current) { clearTimeout(typingTimeoutRef.current); typingTimeoutRef.current = null; }
    }, [socket]);

    // Update handleInputChange for typing indicators (Keep this)
    const handleInputChange = (event) => {
        setMessageText(event.target.value);
        if (!socket) return;
        if (!isTypingRef.current) { socket.emit('start_typing'); isTypingRef.current = true; }
        if (typingTimeoutRef.current) { clearTimeout(typingTimeoutRef.current); }
        typingTimeoutRef.current = setTimeout(emitStopTyping, TYPING_TIMER_LENGTH);
    };

    // Cleanup timer (Keep this)
    useEffect(() => { return () => { if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current); }; }, []);

    // --- UPDATED handleSubmit ---
    // Simplified to only send text messages
    const handleSubmit = (event) => {
        event.preventDefault();
        const trimmedMessage = messageText.trim();
        if (trimmedMessage && !isUploading) {
            emitStopTyping(); // Stop typing on send
            // Send as simple text message object (or just string if backend handles it)
            onSendMessage({
                 message: trimmedMessage,
                 type: 'text' // Explicitly text
            });
            setMessageText('');
            setUploadError('');
        }
    };
    // --- End UPDATED handleSubmit ---

    // handleAttachClick (Keep this)
    const handleAttachClick = () => { setUploadError(''); fileInputRef.current?.click(); };

    // handleFileChange (Keep this)
    const handleFileChange = async (event) => { /* ... as before ... */
        const file = event.target.files?.[0]; if (!file || !authState.token) return;
        const maxSize = 100 * 1024 * 1024; if (file.size > maxSize) { setUploadError(`File too large.`); if(fileInputRef.current) fileInputRef.current.value = ''; return; }
        setIsUploading(true); setUploadError(''); const formData = new FormData(); formData.append('file', file);
        try { const response = await fetch(`${BACKEND_URL}/api/upload`, { method: 'POST', headers: { 'Authorization': `Bearer ${authState.token}` }, body: formData, }); const data = await response.json(); if (!response.ok) throw new Error(data.message || `Upload failed (${response.status})`);
            onSendFile(data.url, data.fileType, data.originalName);
        } catch (err) { console.error('Upload failed:', err); setUploadError(err.message || 'Upload failed.');
        } finally { setIsUploading(false); if(fileInputRef.current) fileInputRef.current.value = ''; }
    };

    // REMOVED: toggleCodeMode function

    return (
        <div className="chat-input-container">
            {uploadError && <p className="upload-error-message">{uploadError}</p>}
            {/* REMOVED Code Mode UI Elements */}
            {/* <div className={`code-mode-controls ...`}> ... </div> */}

            <form className="chat-input" onSubmit={handleSubmit}>
                <input type="file" ref={fileInputRef} onChange={handleFileChange} style={{ display: 'none' }} accept="image/*, video/*, audio/*" disabled={isUploading} />

                <button type="button" onClick={handleAttachClick} className="file-input-label" title="Attach file" disabled={isUploading} >
                    {isUploading ? '...' : '📎'}
                </button>

                {/* --- ALWAYS use text input now --- */}
                <input
                    type="text"
                    placeholder={isUploading ? "Uploading..." : "Type a message..."}
                    value={messageText}
                    onChange={handleInputChange} // Use the handler that triggers typing events
                    disabled={isUploading}
                    className="text-input-field"
                />
                {/* REMOVED textarea */}

                <button type="submit" disabled={isUploading || !messageText.trim()}> Send </button>
            </form>
        </div>
    );
}

export default MessageInput;