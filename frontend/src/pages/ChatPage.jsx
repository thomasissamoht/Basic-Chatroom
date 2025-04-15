// src/pages/ChatPage.jsx
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { io } from "socket.io-client";
import { useAuth } from '../context/AuthContext';
// REMOVED: import Sidebar from '../components/Sidebar';
import ChatWindow from '../components/ChatWindow';
import MessageInput from '../components/MessageInput';
import TypingIndicator from '../components/TypingIndicator';
import TodoList from '../components/TodoList'; // Import TodoList
import AddTaskForm from '../components/AddTaskForm'; // Import AddTaskForm
import '../styles/App.css';
import '../styles/TodoList.css'; // Import TodoList styles
import { useNavigate } from 'react-router-dom';

const SOCKET_URL = 'http://localhost:53841'; // Backend Socket/API URL
const API_BASE_URL = 'http://localhost:53841'; // Backend API URL

function ChatPage() {
    const { authState, logout } = useAuth();
    const { user, token } = authState; // Get token for API calls
    const [messages, setMessages] = useState([]);
    // REMOVED: const [activeUsers, setActiveUsers] = useState([]);
    const [typingUsers, setTypingUsers] = useState([]);
    const [tasks, setTasks] = useState([]); // --- State for tasks ---
    const [isLoadingTasks, setIsLoadingTasks] = useState(true); // --- Loading state for tasks ---
    const [isSubmittingTask, setIsSubmittingTask] = useState(false); // Loading for add form

    const socketRef = useRef(null);
    const navigate = useNavigate();

    // --- Fetch Initial Tasks ---
    const fetchTasks = useCallback(async () => {
        if (!token) return; // Need token for API calls
        setIsLoadingTasks(true);
        try {
            const response = await fetch(`${API_BASE_URL}/api/tasks`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!response.ok) throw new Error(`Failed to fetch tasks (${response.status})`);
            const data = await response.json();
            setTasks(data || []);
        } catch (error) {
            console.error("Error fetching tasks:", error);
            // Handle error display if needed
        } finally {
            setIsLoadingTasks(false);
        }
    }, [token]); // Dependency on token

    // WebSocket connection logic (modified to include task listeners)
    const connectWebSocket = useCallback(() => {
        if (!user?.username || !token) { /* ... */ logout(); navigate('/login',{replace:true}); return; }
        if (socketRef.current?.connected) return;

        console.log(`Attempting Socket.IO connection for ${user.username}`);
        socketRef.current = io(SOCKET_URL, { auth: { token }, reconnectionAttempts: 5, reconnectionDelay: 3000 });
        const socket = socketRef.current;

        // Standard connection listeners
        socket.on('connect', () => console.log("Socket.IO Connected:", socket.id));
        socket.on('disconnect', (reason) => { console.log("Socket.IO Disconnected:", reason); /*setActiveUsers([]);*/ setTypingUsers([]); setMessages(prev => [...prev, { sender: 'System', message: `Disconnected: ${reason}. Reconnecting...`, type: 'text' }]); });
        socket.on('connect_error', (error) => { console.error("Socket.IO Connect Error:", error); /* ... handle auth error, logout/redirect ... */ let msg = 'Connection error.'; if (error.message.includes('Authentication error')) { msg = `Auth Error: ${error.message}. Logging out...`; logout(); navigate('/login', { replace: true }); } setMessages(prev => [...prev, { sender: 'System', message: msg, type: 'text' }]); });

        // Chat/History/User listeners
        socket.on('history', (historyData) => { setMessages(historyData || []); });
        // REMOVED: socket.on('active_users', (usersData) => { /* ... */ }); // Removed active users list display
        socket.on('typing_users_update', (typingUsernames) => { setTypingUsers(typingUsernames.filter(name => name !== user.username)); });
        const handleNewMessage = (messageData) => { if (messageData.sender && (messageData.message || messageData.url)) { setMessages(prev => [...prev, messageData]); } else { console.warn("Malformed msg:", messageData); } };
        socket.on('chat_message', handleNewMessage);
        socket.on('file_message', handleNewMessage);
        socket.on('error_message', (errorMessage) => { setMessages(prev => [...prev, { sender: 'System', message: `Server Error: ${errorMessage}`, type: 'text' }]); });

        // --- Task Event Listeners ---
        socket.on('task_created', (newTask) => {
            console.log('Socket received task_created:', newTask);
            setTasks(prevTasks => [...prevTasks, newTask]);
            // Optional: Scroll task list?
        });

        socket.on('task_updated', (updatedTask) => {
            console.log('Socket received task_updated:', updatedTask);
            setTasks(prevTasks => prevTasks.map(task =>
                task._id === updatedTask._id ? updatedTask : task
            ));
        });

        socket.on('task_deleted', (deletedInfo) => {
            console.log('Socket received task_deleted:', deletedInfo);
            setTasks(prevTasks => prevTasks.filter(task =>
                task._id !== deletedInfo.taskId
            ));
        });
        // --- End Task Listeners ---


    }, [user, token, logout, navigate]); // Dependencies

    // Effect for WebSocket connection
    useEffect(() => {
        connectWebSocket();
        // Fetch initial tasks when component mounts and connection is ready (or token changes)
        fetchTasks();

        return () => {
            if (socketRef.current) {
                console.log("Disconnecting Socket.IO and removing listeners...");
                 // Remove task listeners too
                socketRef.current.off('task_created');
                socketRef.current.off('task_updated');
                socketRef.current.off('task_deleted');
                // Remove other listeners...
                socketRef.current.off('connect'); socketRef.current.off('disconnect'); socketRef.current.off('connect_error');
                socketRef.current.off('history'); //socketRef.current.off('active_users');
                socketRef.current.off('chat_message'); socketRef.current.off('file_message');
                socketRef.current.off('error_message'); socketRef.current.off('typing_users_update');
                socketRef.current.disconnect(); socketRef.current = null;
            }
        };
    }, [connectWebSocket, fetchTasks]); // Run when connect or fetch function changes


    // --- Task Action Handlers ---
    const handleAddTask = async (taskText) => {
        if (!token) return;
        setIsSubmittingTask(true);
        try {
            const response = await fetch(`${API_BASE_URL}/api/tasks`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ text: taskText })
            });
            if (!response.ok) {
                 const errorData = await response.json();
                 throw new Error(errorData.message || `Failed to add task (${response.status})`);
            }
            // No need to manually add task to state, rely on 'task_created' socket event
            // const newTask = await response.json();
            // setTasks(prev => [...prev, newTask]);
        } catch (error) {
            console.error("Error adding task:", error);
            // Show error to user?
        } finally {
             setIsSubmittingTask(false);
        }
    };

    const handleToggleTask = async (taskId) => {
        if (!token) return;
        // Optimistic UI update (optional) - toggle locally first
        setTasks(prevTasks => prevTasks.map(task =>
             task._id === taskId ? { ...task, isCompleted: !task.isCompleted } : task
        ));
        try {
            const response = await fetch(`${API_BASE_URL}/api/tasks/${taskId}/toggle`, {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${token}` }
            });
             if (!response.ok) {
                 const errorData = await response.json();
                 throw new Error(errorData.message || `Failed to toggle task (${response.status})`);
             }
            // No need to manually update state, rely on 'task_updated' socket event
        } catch (error) {
            console.error("Error toggling task:", error);
             // Revert optimistic update on error
             fetchTasks(); // Refetch to be sure
             // Show error to user?
        }
    };

    const handleDeleteTask = async (taskId) => {
         if (!token) return;
         // Optimistic UI update (optional) - remove locally first
         setTasks(prevTasks => prevTasks.filter(task => task._id !== taskId));
         try {
             const response = await fetch(`${API_BASE_URL}/api/tasks/${taskId}`, {
                 method: 'DELETE',
                 headers: { 'Authorization': `Bearer ${token}` }
             });
             if (!response.ok && response.status !== 204) { // 204 No Content is also OK
                  const errorData = await response.json();
                  throw new Error(errorData.message || `Failed to delete task (${response.status})`);
             }
             // No need to manually update state, rely on 'task_deleted' socket event
         } catch (error) {
             console.error("Error deleting task:", error);
             // Revert optimistic update on error
             fetchTasks(); // Refetch to be sure
             // Show error to user?
         }
    };
    // --- End Task Action Handlers ---


    // Function to send TEXT messages (Unchanged)
    const sendTextMessage = (messagePayload) => { /* ... as before ... */ if(socketRef.current?.connected){socketRef.current.emit('chat_message',messagePayload);console.log("Msg sent:",messagePayload);}else{console.error("Cannot send: Socket disconnected.");}};
    // Function to send FILE messages (Unchanged)
    const sendFileMessage = (url, fileType, originalName) => { /* ... as before ... */ if(socketRef.current?.connected){const p={url,fileType,originalName};socketRef.current.emit('file_message',p);console.log("File info sent:",p);}else{console.error("Cannot send file: Socket disconnected.");}};

    // Render the layout
    return (
        <div className="app-container">
            <div className="chat-layout">
                {/* --- Replace Sidebar with TodoList Container --- */}
                <div className="todo-list-container">
                    <TodoList
                        tasks={tasks}
                        onToggleTask={handleToggleTask}
                        onDeleteTask={handleDeleteTask}
                        isLoading={isLoadingTasks}
                    />
                    <AddTaskForm
                        onAddTask={handleAddTask}
                        isLoading={isSubmittingTask}
                     />
                </div>
                {/* --- End TodoList Container --- */}

                <div className="chat-content">
                    <div className="chat-room">
                        <ChatWindow messages={messages} backendUrlBase={SOCKET_URL} />
                        <TypingIndicator typingUsers={typingUsers} />
                        <MessageInput
                            onSendMessage={sendTextMessage}
                            onSendFile={sendFileMessage}
                            socket={socketRef.current}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}

export default ChatPage;