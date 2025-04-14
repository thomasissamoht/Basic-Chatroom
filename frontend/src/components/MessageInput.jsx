// src/components/MessageInput.jsx
import React, { useState, useRef, useEffect, useCallback } from 'react'; // Added useEffect, useCallback
import { useAuth } from '../context/AuthContext';
import '../styles/Home.css';
import '../styles/MessageInput.css';

const BACKEND_URL = 'http://localhost:53841';

const commonLanguages = [ /* ... languages list ... */
    'plaintext', 'javascript', 'python', 'java', 'csharp', 'php', 'ruby', 'swift',
    'golang', 'html', 'css', 'scss', 'sql', 'bash', 'json', 'yaml', 'markdown' ];

// --- Typing Indicator Logic ---
const TYPING_TIMER_LENGTH = 2000; // Milliseconds user needs to stop typing to trigger 'stop_typing'

function MessageInput({ onSendMessage, onSendFile, socket }) { // Receive socket instance as prop
    const [messageText, setMessageText] = useState('');
    const [isUploading, setIsUploading] = useState(false);
    const [uploadError, setUploadError] = useState('');
    const [isCodeMode, setIsCodeMode] = useState(false);
    const [selectedLanguage, setSelectedLanguage] = useState('plaintext');
    const fileInputRef = useRef(null);
    const { authState } = useAuth();

    // --- Typing Indicator State ---
    const typingTimeoutRef = useRef(null); // Ref to store the setTimeout ID
    const isTypingRef = useRef(false);    // Ref to track if 'start_typing' was emitted

    // Function to emit 'stop_typing'
    const emitStopTyping = useCallback(() => {
        if (!socket || !isTypingRef.current) return; // Check socket and if currently typing
        // console.log("Emitting stop_typing"); // Debug log
        socket.emit('stop_typing');
        isTypingRef.current = false; // Reset typing status
        if (typingTimeoutRef.current) { // Clear any existing timer
            clearTimeout(typingTimeoutRef.current);
            typingTimeoutRef.current = null;
        }
    }, [socket]); // Dependency: socket

    // Handles changes in the text input/textarea
    const handleInputChange = (event) => {
        setMessageText(event.target.value);

        if (!socket) return; // Exit if socket is not available

        // --- Emit 'start_typing' ---
        if (!isTypingRef.current) {
            // console.log("Emitting start_typing"); // Debug log
            socket.emit('start_typing');
            isTypingRef.current = true;
        }

        // --- Reset 'stop_typing' timer ---
        if (typingTimeoutRef.current) { // Clear previous timer
            clearTimeout(typingTimeoutRef.current);
        }
        // Set a new timer
        typingTimeoutRef.current = setTimeout(() => {
            // This function runs after TYPING_TIMER_LENGTH ms of inactivity
            emitStopTyping();
        }, TYPING_TIMER_LENGTH);
    };

    // Cleanup timer on component unmount
    useEffect(() => {
        // Return a cleanup function
        return () => {
            if (typingTimeoutRef.current) {
                clearTimeout(typingTimeoutRef.current);
            }
            // Optional: Emit stop_typing if component unmounts while user was marked as typing
            // if (isTypingRef.current && socketRef.current?.connected) { // Need socketRef here
            //    socketRef.current.emit('stop_typing');
            // }
        };
    }, []); // Empty dependency array means run only on mount and unmount

    // Handles sending text or code messages
    const handleSubmit = (event) => {
        event.preventDefault();
        const trimmedMessage = messageText.trim(); // Trim for check, send raw code later
        if (trimmedMessage && !isUploading) {
             // --- Emit 'stop_typing' immediately on send ---
            emitStopTyping();

            if (isCodeMode) {
                onSendMessage({ message: messageText, language: selectedLanguage, type: 'code' });
            } else {
                onSendMessage({ message: trimmedMessage, type: 'text' });
            }
            setMessageText('');
            setUploadError('');
        }
    };

    // Triggers file input
    const handleAttachClick = () => { /* ... as before ... */
        setUploadError(''); fileInputRef.current?.click(); };

    // Handles file selection and upload
    const handleFileChange = async (event) => { /* ... as before ... */
        const file = event.target.files?.[0]; if (!file || !authState.token) return;
        const maxSize = 100 * 1024 * 1024; if (file.size > maxSize) { setUploadError(`File too large.`); if(fileInputRef.current) fileInputRef.current.value = ''; return; }
        setIsUploading(true); setUploadError(''); const formData = new FormData(); formData.append('file', file);
        try { const response = await fetch(`${BACKEND_URL}/api/upload`, { method: 'POST', headers: { 'Authorization': `Bearer ${authState.token}` }, body: formData, }); const data = await response.json(); if (!response.ok) throw new Error(data.message || `Upload failed (${response.status})`);
            onSendFile(data.url, data.fileType, data.originalName); // Call parent handler
        } catch (err) { console.error('Upload failed:', err); setUploadError(err.message || 'Upload failed.');
        } finally { setIsUploading(false); if(fileInputRef.current) fileInputRef.current.value = ''; }
    };

    // Toggle code mode
    const toggleCodeMode = () => { /* ... as before ... */
        setIsCodeMode(!isCodeMode); if (!isCodeMode) { setSelectedLanguage('javascript'); } else { setSelectedLanguage('plaintext'); } };

    return (
        <div className="chat-input-container">
            {uploadError && <p className="upload-error-message">{uploadError}</p>}
            <div className={`code-mode-controls ${isCodeMode ? 'active' : ''}`}>
                 <button type="button" onClick={toggleCodeMode} className="code-mode-toggle" title={isCodeMode ? "Text mode" : "Code mode"} > {isCodeMode ? '</>' : '{ }'} </button>
                 {isCodeMode && ( <select value={selectedLanguage} onChange={(e) => setSelectedLanguage(e.target.value)} className="language-select" > {commonLanguages.map(lang => (<option key={lang} value={lang}>{lang}</option>))} </select> )}
            </div>

            <form className="chat-input" onSubmit={handleSubmit}>
                <input type="file" ref={fileInputRef} onChange={handleFileChange} style={{ display: 'none' }} accept="image/*, video/*, audio/*" disabled={isUploading} />
                <button type="button" onClick={handleAttachClick} className="file-input-label" title="Attach file" disabled={isUploading} > {isUploading ? '...' : '📎'} </button>

                {isCodeMode ? (
                     <textarea placeholder={`Enter ${selectedLanguage} code...`} value={messageText} onChange={handleInputChange} disabled={isUploading} className="code-input-textarea" rows={4} />
                ) : (
                     <input type="text" placeholder={isUploading ? "Uploading..." : "Type a message..."} value={messageText} onChange={handleInputChange} disabled={isUploading} className="text-input-field" />
                )}

                <button type="submit" disabled={isUploading || !messageText.trim()}> Send </button>
            </form>
        </div>
    );
}

export default MessageInput;