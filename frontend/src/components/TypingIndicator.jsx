// src/components/TypingIndicator.jsx
import React from 'react';
import '../styles/TypingIndicator.css'; // Create this CSS file

function TypingIndicator({ typingUsers }) {
    if (!typingUsers || typingUsers.length === 0) {
        return <div className="typing-indicator-placeholder"></div>; // Render empty or placeholder
    }

    let message = '';
    if (typingUsers.length === 1) {
        message = `${typingUsers[0]} is typing...`;
    } else if (typingUsers.length === 2) {
        message = `${typingUsers[0]} and ${typingUsers[1]} are typing...`;
    } else { // 3 or more
        message = `${typingUsers[0]}, ${typingUsers[1]} and others are typing...`;
        // Or: message = `${typingUsers.length} users are typing...`;
    }

    return (
        <div className="typing-indicator">
            {message}
        </div>
    );
}

export default TypingIndicator;