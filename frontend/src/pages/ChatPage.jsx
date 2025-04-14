// src/pages/ChatPage.jsx
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { io } from "socket.io-client";
import { useAuth } from '../context/AuthContext';
import Sidebar from '../components/Sidebar';
import ChatWindow from '../components/ChatWindow';
import MessageInput from '../components/MessageInput'; // Input component
import TypingIndicator from '../components/TypingIndicator'; // Import TypingIndicator component
import '../styles/App.css';
import { useNavigate } from 'react-router-dom';

const SOCKET_URL = 'http://localhost:53841';

function ChatPage() {
    const { authState, logout } = useAuth();
    const { user } = authState; // User object { id, username, email, profilePictureUrl }
    const [messages, setMessages] = useState([]);
    const [activeUsers, setActiveUsers] = useState([]);
    const [typingUsers, setTypingUsers] = useState([]); // --- State for typing users ---
    const socketRef = useRef(null);
    const navigate = useNavigate();

    const connectWebSocket = useCallback(() => {
        if (!user?.username || !authState.token) { /* ... handle missing auth ... */ logout(); navigate('/login', {replace: true}); return; }
        if (socketRef.current?.connected) return;

        console.log(`Attempting Socket.IO connection for ${user.username}`);
        socketRef.current = io(SOCKET_URL, { /* ... auth, reconnection options ... */
            auth: { token: authState.token }, reconnectionAttempts: 5, reconnectionDelay: 3000, });
        const socket = socketRef.current;

        socket.on('connect', () => console.log("Socket.IO Connected:", socket.id));
        socket.on('disconnect', (reason) => { /* ... handle disconnect ... */ console.log("Socket.IO Disconnected:", reason); setActiveUsers([]); setTypingUsers([]); setMessages(prev => [...prev, { sender: 'System', message: `Disconnected: ${reason}. Reconnecting...`, type: 'text' }]);});
        socket.on('connect_error', (error) => { /* ... handle connection error / auth error ... */ console.error("Socket.IO Connection Error:", error); let msg = 'Connection error.'; if (error.message.includes('Authentication error')) { msg = `Auth Error: ${error.message}. Logging out...`; logout(); navigate('/login', { replace: true }); } setMessages(prev => [...prev, { sender: 'System', message: msg, type: 'text' }]);});
        socket.on('history', (historyData) => { /* ... handle history ... */ console.log("History received:", historyData); setMessages(historyData || []); });
        socket.on('active_users', (usersData) => { /* ... handle active users ... */ console.log("Active users received:", usersData); setActiveUsers(Array.isArray(usersData) ? usersData.map(u => u.username) : []); });

        const handleNewMessage = (messageData) => { /* ... handle chat_message & file_message ... */ console.log("Message received:", messageData); if (messageData.sender && (messageData.message || messageData.url)) { setMessages(prevMessages => [...prevMessages, messageData]); } else { console.warn("Received malformed message:", messageData); }};
        socket.on('chat_message', handleNewMessage);
        socket.on('file_message', handleNewMessage);

        socket.on('error_message', (errorMessage) => { /* ... handle server error message ... */ console.log("Server error msg:", errorMessage); setMessages(prev => [...prev, { sender: 'System', message: `Server Error: ${errorMessage}`, type: 'text' }]);});

        // --- Listener for Typing Indicator Updates ---
        socket.on('typing_users_update', (typingUsernames) => {
            // console.log("Typing update:", typingUsernames); // Debug log
            // Filter out the current user from the list
            setTypingUsers(typingUsernames.filter(name => name !== user.username));
        });
        // --- End Typing Listener ---

    }, [user, authState.token, logout, navigate]);

    useEffect(() => {
        connectWebSocket();
        return () => {
            if (socketRef.current) { /* ... disconnect socket and remove listeners ... */
                console.log("Disconnecting Socket.IO and removing listeners...");
                socketRef.current.off('connect'); socketRef.current.off('disconnect'); socketRef.current.off('connect_error');
                socketRef.current.off('history'); socketRef.current.off('active_users');
                socketRef.current.off('chat_message'); socketRef.current.off('file_message');
                socketRef.current.off('error_message');
                socketRef.current.off('typing_users_update'); // Remove typing listener
                socketRef.current.disconnect(); socketRef.current = null;
            }
        };
    }, [connectWebSocket]);

    const sendTextMessage = (messagePayload) => { // Expects { message, type, language? }
        if (socketRef.current?.connected) {
            socketRef.current.emit('chat_message', messagePayload); // Send the object
            console.log("Message sent:", messagePayload);
        } else { console.error("Cannot send: Socket.IO not connected."); /* ... */ }
    };
    const sendFileMessage = (url, fileType, originalName) => {
        if (socketRef.current?.connected) {
            const filePayload = { url, fileType, originalName };
            socketRef.current.emit('file_message', filePayload);
            console.log("File Message info sent:", filePayload);
        } else { console.error("Cannot send file: Socket.IO not connected."); /* ... */ }
    };

    return (
        <div className="app-container">
            <div className="chat-layout">
                <Sidebar users={activeUsers} />
                <div className="chat-content">
                    <div className="chat-room">
                        <ChatWindow messages={messages} backendUrlBase={SOCKET_URL} />
                        {/* --- Typing Indicator Display --- */}
                        <TypingIndicator typingUsers={typingUsers} />
                        {/* --- Pass socket instance to MessageInput --- */}
                        <MessageInput
                            onSendMessage={sendTextMessage}
                            onSendFile={sendFileMessage}
                            socket={socketRef.current} // Pass the current socket instance
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}

export default ChatPage;