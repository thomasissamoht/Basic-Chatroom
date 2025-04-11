// src/components/ChatWindow.jsx
import React, { useEffect, useRef } from 'react';
import '../styles/Home.css'; // Message styles

// Helper function to resolve potentially relative URLs from the backend
const resolveUrl = (baseUrl, relativeUrl) => {
    if (!relativeUrl) return '';
    // If url is already absolute, return it
    if (relativeUrl.startsWith('http://') || relativeUrl.startsWith('https://') || relativeUrl.startsWith('//')) {
        return relativeUrl;
    }
    // Otherwise, combine with base URL
    try {
        // Ensure base URL doesn't end with '/' if relative doesn't start with '/'
        const cleanedBase = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
        const cleanedRelative = relativeUrl.startsWith('/') ? relativeUrl : `/${relativeUrl}`;
        return `${cleanedBase}${cleanedRelative}`;
    } catch (e) {
        console.error("URL resolution error:", e);
        return relativeUrl; // Fallback
    }
};


function ChatWindow({ messages, backendUrlBase }) { // Receive messages and backend base URL
    const messagesEndRef = useRef(null);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages]); // Scroll whenever messages change

    const formatTimestamp = (isoString) => {
        if (!isoString) return '';
        try {
            return new Date(isoString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        } catch (e) { return ''; }
    }

    // --- Function to render message content based on type ---
    const renderMessageContent = (msg) => {
        // Resolve the URL before using it
        const fileUrl = resolveUrl(backendUrlBase, msg.url);

        switch (msg.type) {
            case 'image':
                return (
                    <a href={fileUrl} target="_blank" rel="noopener noreferrer" title={`View image: ${msg.originalName}`}>
                        <img
                            src={fileUrl}
                            alt={msg.originalName || 'Uploaded image'}
                            style={{ maxWidth: '200px', maxHeight: '200px', display: 'block', marginTop: '5px', borderRadius: '5px' }}
                        />
                    </a>
                );
            case 'video':
                return (
                    <video
                        controls
                        src={fileUrl}
                        style={{ maxWidth: '300px', display: 'block', marginTop: '5px', borderRadius: '5px' }}
                        title={msg.originalName}
                    >
                        Your browser does not support the video tag. <a href={fileUrl} target="_blank" rel="noopener noreferrer">Download video</a>
                    </video>
                );
            case 'audio':
                return (
                    <audio
                        controls
                        src={fileUrl}
                        style={{ display: 'block', marginTop: '5px', width: '100%', maxWidth: '300px' }}
                        title={msg.originalName}
                    >
                        Your browser does not support the audio element. <a href={fileUrl} target="_blank" rel="noopener noreferrer">Download audio</a>
                    </audio>
                );
            case 'file': // Generic file type
                return (
                     <a href={fileUrl} target="_blank" rel="noopener noreferrer" title={`Download file: ${msg.originalName}`}>
                        📄 {msg.originalName || 'Download File'} ({msg.fileType})
                     </a>
                 );
            case 'text':
            default: // Default to text
                return msg.message;
        }
    };


    return (
        <div className="chat-messages">
            {messages.map((msg, index) => (
                <div key={index} className={msg.sender === 'System' ? 'system-message' : 'user-message'}>
                    {/* Display sender and timestamp */}
                    {msg.sender !== 'System' && (
                        <strong title={`User ID: ${msg.senderId}`}>{msg.sender}: </strong> // Use senderId if available for tooltip
                    )}

                    {/* Render the appropriate content */}
                    {renderMessageContent(msg)}

                    {/* Display timestamp */}
                    <span style={{ fontSize: '0.7em', marginLeft: '10px', color: '#666', display: 'block', textAlign: msg.sender === 'System' ? 'center' : 'right', marginTop: '3px' }}>
                         {formatTimestamp(msg.sent_time)}
                    </span>
                </div>
            ))}
            {/* Empty div for scrolling */}
            <div ref={messagesEndRef} id="message-end-marker"/>
        </div>
    );
}

export default ChatWindow;