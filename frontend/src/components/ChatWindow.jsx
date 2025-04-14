// src/components/ChatWindow.jsx
import React, { useEffect, useRef } from 'react';

// REMOVED: highlight.js imports and registration
// import hljs from 'highlight.js';
// import ... various languages ...
// hljs.registerLanguage(...)

// Import Marked and DOMPurify (Keep for Markdown)
import { marked } from 'marked';
import DOMPurify from 'dompurify';

marked.setOptions({
  breaks: true,
  gfm: true,
});

import '../styles/Home.css';
import '../styles/ChatWindow.css'; // Keep this for general message styling

// Helper function to resolve URLs (Keep)
const resolveUrl = (baseUrl, relativeUrl) => { /* ... same as before ... */ if(!relativeUrl)return'';if(relativeUrl.startsWith('http:')||relativeUrl.startsWith('https:')||relativeUrl.startsWith('//'))return relativeUrl;try{const cB=baseUrl.endsWith('/')?baseUrl.slice(0,-1):baseUrl;const cR=relativeUrl.startsWith('/')?relativeUrl:`/${relativeUrl}`;return`${cB}${cR}`; }catch(e){console.error("URL resolution error:",e);return relativeUrl;}};

// Component to display individual messages
function MessageItem({ msg, backendUrlBase }) {
    // REMOVED: codeBlockRef

    // REMOVED: useEffect for highlight.js

    const formatTimestamp = (isoString) => { /* ... as before ... */ if (!isoString) return ''; try { return new Date(isoString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }

    // REMOVED: handleCopyCode function

    // Render message content based on type (Removed 'code' case)
    const renderMessageContent = () => {
        const fileUrl = resolveUrl(backendUrlBase, msg.url);
        switch (msg.type) {
            // REMOVED 'code' case
            // case 'code': return (...)
            case 'image': return ( <a href={fileUrl} target="_blank" rel="noopener noreferrer" title={`View image: ${msg.originalName}`}><img src={fileUrl} alt={msg.originalName||'Uploaded image'} className="chat-image-preview"/></a> );
            case 'video': return ( <video controls src={fileUrl} className="chat-video-preview" title={msg.originalName}>Video not supported.<a href={fileUrl} target="_blank" rel="noopener noreferrer">Download</a></video>);
            case 'audio': return ( <audio controls src={fileUrl} className="chat-audio-player" title={msg.originalName}>Audio not supported.<a href={fileUrl} target="_blank" rel="noopener noreferrer">Download</a></audio>);
            case 'file': return ( <a href={fileUrl} target="_blank" rel="noopener noreferrer" title={`Download file: ${msg.originalName}`} className="chat-file-link">📄 {msg.originalName||'Download File'} ({msg.fileType})</a> );
            case 'text':
            default:
                // Parse Markdown and Sanitize (Keep this)
                const rawHtml = marked.parse(msg.message || '');
                const cleanHtml = DOMPurify.sanitize(rawHtml);
                return <span dangerouslySetInnerHTML={{ __html: cleanHtml }} />;
        }
    };

     // --- Message Structure ---
    return (
        <div className={msg.sender === 'System' ? 'system-message' : 'user-message'} data-sender={msg.sender}>
            {/* Optional Avatar */}
            {/* {msg.sender !== 'System' && msg.senderPic && ( <img src={resolveUrl(backendUrlBase, msg.senderPic)} alt={`${msg.sender}'s avatar`} className="message-avatar" /> )} */}
            <div className="message-content">
                {msg.sender !== 'System' && ( <strong className="message-sender">{msg.sender}</strong> )}
                {renderMessageContent()}
                <span className="message-timestamp"> {formatTimestamp(msg.sent_time)} </span>
            </div>
        </div>
    );
}


// Main ChatWindow component
function ChatWindow({ messages, backendUrlBase }) {
    const messagesEndRef = useRef(null);

    const scrollToBottom = () => { messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }); };

    useEffect(() => { scrollToBottom(); }, [messages]);

    return (
        <div className="chat-messages">
            {messages.map((msg, index) => (
                <MessageItem key={msg._id || index} msg={msg} backendUrlBase={backendUrlBase} />
            ))}
            <div ref={messagesEndRef} id="message-end-marker"/>
        </div>
    );
}

export default ChatWindow;