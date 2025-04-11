// src/components/MessageInput.jsx
import React, { useState, useRef } from 'react';
import { useAuth } from '../context/AuthContext'; // To get the token for upload request
import '../styles/Home.css'; // Assuming input styles are in Home.css

// Ensure this matches your backend server's address and port
const BACKEND_URL = 'http://localhost:53841'; // Or use import.meta.env.VITE_BACKEND_URL


function MessageInput({ onSendMessage, onSendFile }) { // Add onSendFile prop
    const [messageText, setMessageText] = useState('');
    const [isUploading, setIsUploading] = useState(false); // State for loading indicator
    const [uploadError, setUploadError] = useState(''); // State for upload errors
    const fileInputRef = useRef(null); // Ref to access file input
    const { authState } = useAuth(); // Get auth state for token

    // Handles sending text messages
    const handleTextSubmit = (event) => {
        event.preventDefault();
        if (messageText.trim() && !isUploading) { // Prevent sending text while uploading
            onSendMessage(messageText);
            setMessageText('');
            setUploadError(''); // Clear any previous upload errors
        }
    };

    // Triggers the hidden file input click
    const handleAttachClick = () => {
        setUploadError(''); // Clear errors when trying to attach
        fileInputRef.current?.click(); // Use optional chaining
    };

    // Handles file selection and initiates upload
    const handleFileChange = async (event) => {
        const file = event.target.files?.[0]; // Get the selected file
        if (!file || !authState.token) {
            if (!authState.token) console.error("Cannot upload: Missing auth token.");
            return; // Exit if no file or no token
        }

        // Optional: Check file size locally before uploading
        const maxSize = 100 * 1024 * 1024; // 100MB limit (matches backend)
        if (file.size > maxSize) {
            setUploadError(`File too large. Max size is ${maxSize / 1024 / 1024}MB.`);
            // Clear the file input value so user can select again
            if(fileInputRef.current) fileInputRef.current.value = '';
            return;
        }


        setIsUploading(true); // Set loading state
        setUploadError('');   // Clear previous errors
        console.log("Starting upload for:", file.name);

        const formData = new FormData();
        formData.append('file', file); // 'file' must match multer field name on backend

        try {
            // Make the API request to the upload endpoint
            const response = await fetch(`${BACKEND_URL}/api/upload`, {
                method: 'POST',
                headers: {
                    // Include Authorization header with JWT token
                    'Authorization': `Bearer ${authState.token}`
                    // 'Content-Type' is automatically set by browser for FormData
                },
                body: formData,
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || `Upload failed (${response.status})`);
            }

            // --- Upload Success ---
            console.log('Upload successful:', data);
            // Call the onSendFile prop function passed from ChatPage
            onSendFile(data.url, data.fileType, data.originalName);

        } catch (err) {
            console.error('Upload failed:', err);
            setUploadError(err.message || 'Upload failed. Please try again.');
        } finally {
            setIsUploading(false); // Reset loading state
             // Clear the file input value so user can select again
            if(fileInputRef.current) fileInputRef.current.value = '';
        }
    };


    return (
        <div className="chat-input-container"> {/* Optional wrapper */}
            {uploadError && <p style={{ color: 'red', fontSize: '0.8em', textAlign: 'center', marginBottom: '5px' }}>{uploadError}</p>}
            <form className="chat-input" onSubmit={handleTextSubmit}>
                {/* Hidden File Input */}
                <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    style={{ display: 'none' }}
                    // Accept common media types (matches backend filter ideally)
                    accept="image/*, video/*, audio/*"
                    disabled={isUploading} // Disable while uploading
                />

                {/* Attach Button */}
                <button
                    type="button" // Important: type="button" prevents form submission
                    onClick={handleAttachClick}
                    className="file-input-label" // Reuse style or create new
                    title="Attach file"
                    disabled={isUploading} // Disable while uploading
                    style={{ marginRight: '5px' }} // Add some spacing
                >
                    {isUploading ? '...' : '📎'} {/* Show loading indicator or paperclip */}
                </button>

                {/* Text Input */}
                <input
                    type="text"
                    placeholder={isUploading ? "Uploading..." : "Type a message..."}
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    disabled={isUploading} // Disable text input during upload
                />

                {/* Send Button (for text) */}
                <button type="submit" disabled={isUploading || !messageText.trim()}>
                    Send
                </button>
            </form>
        </div>
    );
}

export default MessageInput;