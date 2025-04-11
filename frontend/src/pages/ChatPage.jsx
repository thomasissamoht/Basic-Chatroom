// src/pages/ChatPage.jsx

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { io } from "socket.io-client"; // Import socket.io client library
import { useAuth } from '../context/AuthContext'; // Import authentication context hook
import Sidebar from '../components/Sidebar'; // Component to display active users
import ChatWindow from '../components/ChatWindow'; // Component to display messages
import MessageInput from '../components/MessageInput'; // Component for text/file input
import '../styles/App.css'; // Styles for the overall application layout
import { useNavigate } from 'react-router-dom'; // Import hook for programmatic navigation

// Define the base URL for the Socket.IO server connection
// In production, use environment variables: e.g., import.meta.env.VITE_SOCKET_URL
const SOCKET_URL = 'http://localhost:53841'; // Ensure port matches the backend server

function ChatPage() {
  // Get authentication state and logout function from the context
  const { authState, logout } = useAuth();
  // Destructure user details from the auth state
  const { user } = authState;
  // State to hold the list of chat messages
  const [messages, setMessages] = useState([]);
  // State to hold the list of active usernames
  const [activeUsers, setActiveUsers] = useState([]);
  // Ref to hold the Socket.IO client instance, persisting across renders
  const socketRef = useRef(null);
  // Hook to programmatically navigate between routes
  const navigate = useNavigate();

  // Callback function to establish and manage the WebSocket connection
  // Memoized with useCallback to prevent re-creation on every render unless dependencies change
  const connectWebSocket = useCallback(() => {
    // Check for necessary authentication details before attempting connection
    if (!user?.username || !authState.token) {
      console.log("Connection prerequisites missing (user/token). Redirecting to login.");
      // If user or token is missing, force logout and redirect to the login page
      logout();
      navigate('/login', { replace: true }); // Use replace to prevent adding chat page to history
      return; // Stop connection attempt
    }

    // Prevent establishing a new connection if one is already active
    if (socketRef.current?.connected) {
      console.log("Socket.IO already connected.");
      return;
    }

    console.log(`Attempting Socket.IO connection for user: ${user.username}`);

    // Initialize Socket.IO client connection
    socketRef.current = io(SOCKET_URL, {
      // Send the JWT token for server-side authentication middleware
      auth: {
        token: authState.token
      },
      // Optional: Configure reconnection behavior
      reconnectionAttempts: 5,
      reconnectionDelay: 3000,
      // transports: ['websocket'] // Optional: Force websocket transport if needed
    });

    // Assign the current socket instance to a variable for easier access in handlers
    const socket = socketRef.current;

    // --- Define Socket Event Handlers ---

    // Handle successful connection
    socket.on('connect', () => {
      console.log("Socket.IO Connected, socket ID:", socket.id);
      // Optional: Add a local system message indicating successful connection
      // setMessages(prev => [...prev, { sender: 'System', message: 'Connected to chat!', type: 'text' }]);
    });

    // Handle disconnection
    socket.on('disconnect', (reason) => {
      console.log("Socket.IO Disconnected:", reason);
      setActiveUsers([]); // Clear the active users list upon disconnection
      // Inform the user about the disconnection
      setMessages(prev => [...prev, { sender: 'System', message: `Disconnected: ${reason}. Reconnecting...`, type: 'text' }]);
      // Note: Socket.IO client handles reconnection attempts automatically based on config
    });

    // Handle connection errors (including authentication failures)
    socket.on('connect_error', (error) => {
      console.error("Socket.IO Connection Error:", error);
      let errorMsg = 'Connection error.'; // Default error message
      // Check if the error message indicates an authentication issue (e.g., expired token)
      if (error.message && error.message.includes('Authentication error')) {
        errorMsg = `Authentication Error: ${error.message}. Logging out...`;
        console.log("Authentication failed, logging out user.");
        // Perform logout (clear token/user data) and redirect to login page
        logout();
        navigate('/login', { replace: true }); // Use replace to prevent broken history
      } else {
        // Display message for other connection errors (network, server down)
        setMessages(prev => [...prev, { sender: 'System', message: errorMsg, type: 'text' }]);
      }
    });

    // Handle receiving chat history upon connection
    socket.on('history', (historyData) => {
      console.log("History received:", historyData);
      // Update state with the received message history, ensuring it's an array
      setMessages(historyData || []);
    });

    // Handle updates to the list of active users
    socket.on('active_users', (usersData) => {
      console.log("Active users received:", usersData);
      // Update state with usernames, ensuring it's always an array
      setActiveUsers(Array.isArray(usersData) ? usersData.map(u => u.username) : []);
    });

    // Generic handler for incoming messages (text or file)
    const handleNewMessage = (messageData) => {
      console.log("Message received:", messageData);
      // Validate that the message has expected properties before adding to state
      if (messageData.sender && (messageData.message || messageData.url)) {
        setMessages(prevMessages => [...prevMessages, messageData]);
      } else {
        console.warn("Received malformed message:", messageData);
      }
    };

    // Register the handler for both text and file message events from the server
    socket.on('chat_message', handleNewMessage);
    socket.on('file_message', handleNewMessage);

    // Handle custom error messages broadcast by the server
    socket.on('error_message', (errorMessage) => {
      console.log("Server error message received:", errorMessage);
      // Display server-side errors as system messages
      setMessages(prev => [...prev, { sender: 'System', message: `Server Error: ${errorMessage}`, type: 'text' }]);
    });

    // --- End of Socket Event Handlers ---

  }, [user, authState.token, logout, navigate]); // Dependencies for useCallback

  // Effect hook to manage the WebSocket connection lifecycle
  useEffect(() => {
    connectWebSocket(); // Establish connection when the component mounts or dependencies change

    // Cleanup function runs when component unmounts or before the effect re-runs
    return () => {
      if (socketRef.current) {
        console.log("Disconnecting Socket.IO and removing listeners...");
        const socket = socketRef.current;
        // --- Remove all event listeners specific to this socket instance ---
        socket.off('connect');
        socket.off('disconnect');
        socket.off('connect_error');
        socket.off('history');
        socket.off('active_users');
        socket.off('chat_message');
        socket.off('file_message');
        socket.off('error_message');
        // --- Disconnect the socket ---
        socket.disconnect();
        socketRef.current = null; // Clear the ref
      }
    };
  }, [connectWebSocket]); // Re-run effect if connectWebSocket function itself changes

  // Function to send a text message via the WebSocket connection
  const sendTextMessage = (messageText) => {
    // Check if the socket exists and is connected
    if (socketRef.current && socketRef.current.connected) {
      const trimmedMessage = messageText.trim();
      if (trimmedMessage) { // Ensure message is not empty
        try {
          // Emit the 'chat_message' event to the server with the message payload
          socketRef.current.emit('chat_message', { message: trimmedMessage });
          console.log("Text Message sent:", trimmedMessage);
        } catch (error) {
          console.error("Failed to send text message:", error);
          setMessages(prev => [...prev, { sender: 'System', message: 'Error sending message.', type: 'text' }]);
        }
      }
    } else {
      // Handle cases where the socket is not connected
      console.error("Cannot send text: Socket.IO not connected.");
      setMessages(prev => [...prev, { sender: 'System', message: 'Error: Not connected.', type: 'text' }]);
      // Optionally attempt to reconnect here if desired
      // connectWebSocket();
    }
  };

  // Function to send file metadata via the WebSocket connection (after successful upload)
  const sendFileMessage = (url, fileType, originalName) => {
    // Check if the socket exists and is connected
    if (socketRef.current && socketRef.current.connected) {
       // Prepare the payload with file information
       const filePayload = { url, fileType, originalName };
       try {
         // Emit the 'file_message' event to the server
         socketRef.current.emit('file_message', filePayload);
         console.log("File Message info sent:", filePayload);
       } catch (error) {
         console.error("Failed to send file message info:", error);
         setMessages(prev => [...prev, { sender: 'System', message: 'Upload OK, but failed to send info to chat.', type: 'text' }]);
       }
    } else {
       // Handle cases where the socket is not connected after upload
       console.error("Cannot send file info: Socket.IO not connected.");
       setMessages(prev => [...prev, { sender: 'System', message: 'Upload OK, but failed to send info to chat.', type: 'text' }]);
    }
  };

  // Render the main chat page layout
  return (
    <div className="app-container">
      <div className="chat-layout">
        {/* Sidebar component displaying the list of active users */}
        <Sidebar users={activeUsers} />
        <div className="chat-content">
          {/* Container for the chat window and input */}
          <div className="chat-room">
            {/* Chat window component displaying messages */}
            {/* Pass the backend base URL to resolve relative file paths */}
            <ChatWindow messages={messages} backendUrlBase={SOCKET_URL} />
            {/* Input component for sending text and triggering file uploads */}
            {/* Pass down the handler functions as props */}
            <MessageInput
              onSendMessage={sendTextMessage}
              onSendFile={sendFileMessage}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default ChatPage;