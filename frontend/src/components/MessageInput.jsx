// src/components/MessageInput.jsx
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import Picker from 'emoji-picker-react'; // Import the emoji picker
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPaperPlane, faPaperclip, faSmile } from '@fortawesome/free-solid-svg-icons'; // Import icons

import '../styles/Home.css'; // Assuming some base styles might be here
import '../styles/MessageInput.css'; // Styles specific to the input area

const BACKEND_URL = 'http://localhost:53841';
const TYPING_TIMER_LENGTH = 2000;

function MessageInput({ onSendMessage, onSendFile, socket }) {
    const [messageText, setMessageText] = useState('');
    const [isUploading, setIsUploading] = useState(false);
    const [uploadError, setUploadError] = useState('');
    const [showPicker, setShowPicker] = useState(false); // State for emoji picker visibility
    const fileInputRef = useRef(null);
    const pickerButtonRef = useRef(null); // Ref for the emoji toggle button
    const pickerRef = useRef(null); // Ref for the picker component itself
    const { authState } = useAuth();

    // Typing Indicator State
    const typingTimeoutRef = useRef(null);
    const isTypingRef = useRef(false);

    // emitStopTyping function
    const emitStopTyping = useCallback(() => {
        if (!socket || !isTypingRef.current) return;
        socket.emit('stop_typing');
        isTypingRef.current = false;
        if (typingTimeoutRef.current) { clearTimeout(typingTimeoutRef.current); typingTimeoutRef.current = null; }
    }, [socket]);

    // handleInputChange - centralized state update and typing logic
    const handleInputChange = (value) => {
        console.log("[handleInputChange] Received value:", value, "Type:", typeof value); // Log input value
        // Check if the value itself is undefined before setting state
        if (typeof value === 'undefined') {
            console.error("[handleInputChange] ERROR: Received undefined value. Not updating state.");
            return; // Prevent setting state to undefined
        }
        setMessageText(value); // Update state directly
        if (!socket) return;
        if (!isTypingRef.current) { socket.emit('start_typing'); isTypingRef.current = true; }
        if (typingTimeoutRef.current) { clearTimeout(typingTimeoutRef.current); }
        typingTimeoutRef.current = setTimeout(emitStopTyping, TYPING_TIMER_LENGTH);
    };

    // Wrapper for text input's onChange event
    const handleTextInputChange = (event) => {
        handleInputChange(event.target.value);
    };

    // Emoji Click Handler - WITH ROBUST CHECKING
    // Emoji Click Handler - REVISED to check BOTH arguments
    const onEmojiClick = (firstArg, secondArg) => {
        console.log("[onEmojiClick] Handler invoked.");
        console.log("[onEmojiClick] First argument received:", firstArg); // Log first arg
        console.log("[onEmojiClick] Second argument received:", secondArg); // Log second arg (PointerEvent)

        let emojiData = null; // Variable to hold the actual emoji data string

        // *** PRIMARY CHECK: Check if the FIRST argument has the emoji data ***
        // This is where it *should* be if the library changed its API slightly
        // from (event, emojiObject) to (emojiObject, event)
        if (firstArg && typeof firstArg.emoji === 'string' && firstArg.emoji.length > 0) {
            console.log("[onEmojiClick] SUCCESS: Emoji data found in FIRST argument:", firstArg.emoji);
            emojiData = firstArg.emoji;
        }
        // *** FALLBACK CHECK: Check if the SECOND argument *unexpectedly* has the emoji data ***
        // This would be very weird, but let's check just in case.
        else if (secondArg && typeof secondArg.emoji === 'string' && secondArg.emoji.length > 0) {
            console.warn("[onEmojiClick] UNEXPECTED: Emoji data found in SECOND argument:", secondArg.emoji);
            emojiData = secondArg.emoji; // Use it if found here
        }

        // Now, process if we found valid emoji data in either argument
        if (emojiData) {
            const newValue = messageText + emojiData;
            console.log("[onEmojiClick] Calculated newValue for input:", newValue);
            handleInputChange(newValue); // Append the found emoji
        } else {
            // Log an error if emoji data wasn't found in either argument
            console.error("[onEmojiClick] ERROR: Could not find valid emoji data in either the first or second argument.", "First Arg:", firstArg, "Second Arg:", secondArg);
        }

        setShowPicker(false); // Close picker regardless
    };

    // Cleanup timer for typing indicator
    useEffect(() => { return () => { if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current); }; }, []);

    // Log state changes (Useful for debugging)
    useEffect(() => {
        console.log("[State Update] messageText is now:", messageText);
    }, [messageText]);

    // Close picker if clicked outside
    useEffect(() => {
        function handleClickOutside(event) {
            // Check if the click is outside the picker AND outside the toggle button
            if (pickerRef.current && !pickerRef.current.contains(event.target) &&
                pickerButtonRef.current && !pickerButtonRef.current.contains(event.target)) {
                setShowPicker(false);
            }
        }
        if (showPicker) {
            document.addEventListener("mousedown", handleClickOutside);
        } else {
            document.removeEventListener("mousedown", handleClickOutside);
        }
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, [showPicker]); // Only re-run if showPicker changes

    // handleSubmit - Handles sending the message
    const handleSubmit = (event) => {
        event.preventDefault();
        console.log("handleSubmit triggered. Current messageText state:", messageText);
        const trimmedMessage = messageText.trim();
        console.log("Trimmed message:", trimmedMessage);

        if (trimmedMessage && !isUploading) {
            emitStopTyping();
            const messageData = {
                message: trimmedMessage,
                type: 'text'
            };
            console.log("Data being sent via onSendMessage:", messageData);
            onSendMessage(messageData);
            setMessageText('');
            setUploadError('');
            setShowPicker(false);
        } else {
             console.log("Submit condition not met or message empty after trim.");
        }
    };

    // handleAttachClick - Opens the file dialog
    const handleAttachClick = () => { setUploadError(''); fileInputRef.current?.click(); };

    // handleFileChange - Handles file selection and upload
    const handleFileChange = async (event) => {
        const file = event.target.files?.[0]; if (!file || !authState.token) return;
        const maxSize = 100 * 1024 * 1024; if (file.size > maxSize) { setUploadError(`File too large.`); if(fileInputRef.current) fileInputRef.current.value = ''; return; }
        setIsUploading(true); setUploadError(''); const formData = new FormData(); formData.append('file', file);
        try { const response = await fetch(`${BACKEND_URL}/api/upload`, { method: 'POST', headers: { 'Authorization': `Bearer ${authState.token}` }, body: formData, }); const data = await response.json(); if (!response.ok) throw new Error(data.message || `Upload failed (${response.status})`);
            onSendFile(data.url, data.fileType, data.originalName);
        } catch (err) { console.error('Upload failed:', err); setUploadError(err.message || 'Upload failed.');
        } finally { setIsUploading(false); if(fileInputRef.current) fileInputRef.current.value = ''; }
    };

    // JSX Rendering
    return (
        <div className="chat-input-container">
            {/* Conditionally render picker */}
            {showPicker && (
                <div ref={pickerRef} className="emoji-picker-wrapper">
                    {/* Pass the robust onEmojiClick handler */}
                    <Picker onEmojiClick={onEmojiClick} pickerStyle={{ width: '100%' }}/>
                </div>
            )}

            {/* Upload error message */}
            {uploadError && <p className="upload-error-message">{uploadError}</p>}

            {/* Form */}
            <form className="chat-input" onSubmit={handleSubmit}>
                {/* Hidden File Input */}
                <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    style={{ display: 'none' }}
                    accept="image/*, video/*, audio/*" // Consider adding other types if needed
                    disabled={isUploading}
                />
                {/* Attach File Button */}
                <button
                    type="button"
                    onClick={handleAttachClick}
                    className="chat-input-button file-attach-button"
                    title="Attach file"
                    disabled={isUploading}
                    aria-label="Attach file"
                >
                    <FontAwesomeIcon icon={faPaperclip} />
                </button>

                {/* Emoji Toggle Button */}
                 <button
                    ref={pickerButtonRef} // Add ref to the button
                    type="button"
                    className="chat-input-button emoji-toggle-button"
                    onClick={() => setShowPicker(val => !val)}
                    title="Select emoji"
                    aria-label="Open emoji picker"
                    disabled={isUploading}
                >
                    <FontAwesomeIcon icon={faSmile} />
                </button>

                {/* Text Input */}
                <input
                    type="text"
                    placeholder={isUploading ? "Uploading..." : "Type a message..."}
                    value={messageText}
                    onChange={handleTextInputChange} // Use the specific handler for direct input
                    disabled={isUploading}
                    className="text-input-field"
                />

                {/* Send Button */}
                <button
                    type="submit"
                    className="chat-input-button send-button"
                    disabled={isUploading || !messageText.trim()}
                    title="Send message"
                    aria-label="Send message"
                >
                    <FontAwesomeIcon icon={faPaperPlane} />
                </button>
            </form>
        </div>
    );
}

export default MessageInput;