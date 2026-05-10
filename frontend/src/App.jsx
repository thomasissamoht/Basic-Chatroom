// src/App.jsx
import React from 'react';
import { BrowserRouter as Router, Routes, Route, Link, Navigate } from 'react-router-dom';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ChatPage from './pages/ChatPage';
import ProfilePage from './pages/ProfilePage';
import DocsHomePage from './pages/DocsHomePage';
import CollaborativeDocPage from './pages/CollaborativeDocPage';
import ProtectedRoute from './components/ProtectedRoute';
import { useAuth } from './context/AuthContext';
import './styles/index.css'; // Base styles
import './styles/Navbar.css'; // Navbar specific styles
import './styles/App.css';   // App layout specific styles

// Default Avatar (ensure path is correct)
import defaultAvatar from './assets/default-avatar.png';

// Define backend base URL for resolving image paths
const BACKEND_URL_BASE = 'http://localhost:53841'; // Ensure port matches backend

// Helper to resolve profile picture URL
const resolveProfilePicUrl = (url) => {
    if (!url) return defaultAvatar;
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('//')) {
        return url; // Already absolute
    }
    // Combine with base URL for relative paths like /uploads/avatars/...
    try {
        const cleanedBase = BACKEND_URL_BASE.endsWith('/') ? BACKEND_URL_BASE.slice(0, -1) : BACKEND_URL_BASE;
        const cleanedRelative = url.startsWith('/') ? url : `/${url}`;
        return `${cleanedBase}${cleanedRelative}`;
    } catch (e) {
        console.error("Error resolving profile picture URL:", e);
        return defaultAvatar; // Fallback to default on error
    }
}


function App() {
    // Get authentication state and logout function from context
    const { authState, logout } = useAuth();
    // Destructure user from authState for easier access
    const { user } = authState;

    return (
        <Router>
            {/* Outermost wrapper using flexbox to structure Navbar and Main Content vertically */}
            <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' /* Prevent scroll on this wrapper */ }}>

                {/* --- Navigation Bar --- */}
                {/* Render Navbar only if needed, or always present */}
                <nav className="navbar">
                    <div className="navbar-left">
                        {/* Conditionally show links based on login state */}
                        {!user && <Link to="/login" className="navbar-link">Login</Link>}
                        {!user && <Link to="/register" className="navbar-link">Register</Link>}
                        {user && <Link to="/chat" className="navbar-link">Chat</Link>}
                        {user && <Link to="/docs" className="navbar-link">Docs</Link>}
                        {user && <Link to="/profile" className="navbar-link">Profile</Link>}
                    </div>
                    <div className="navbar-right">
                        {user && (
                            <>
                                {/* Display Profile Picture and Welcome Message */}
                                <img
                                    // Use onError to fallback if image fails to load
                                    onError={(e) => { e.target.onerror = null; e.target.src = defaultAvatar; }}
                                    src={resolveProfilePicUrl(user.profilePictureUrl)}
                                    alt={`${user.username}'s avatar`}
                                    className="navbar-avatar"
                                />
                                <span className="navbar-welcome">Welcome, {user.username}!</span>
                                <button onClick={() => {
                                    logout(); // Call the context logout function
                                    // Force reload to ensure clean state and navigation
                                    window.location.href = '/login';
                                }} className="navbar-logout-button">
                                    Logout
                                </button>
                            </>
                        )}
                    </div>
                </nav> {/* End of Navbar */}

                {/* --- Main Content Area --- */}
                {/* This main element will grow to fill the remaining vertical space */}
                <main style={{ flexGrow: 1, overflowY: 'hidden', position: 'relative' /* Needed for potential absolute children */ }}>
                    {/* The Routes component renders the matched page component */}
                    <Routes>
                        {/* Redirect root path based on login state */}
                        <Route path="/" element={user ? <Navigate to="/chat" replace /> : <Navigate to="/login" replace />} />

                        {/* Public Routes (redirect if logged in) */}
                        <Route path="/login" element={!user ? <LoginPage /> : <Navigate to="/chat" replace />} />
                        <Route path="/register" element={!user ? <RegisterPage /> : <Navigate to="/chat" replace />} />

                        {/* Protected Routes Wrapper */}
                        <Route element={<ProtectedRoute />}>
                            {/* Routes accessible only when logged in */}
                            <Route path="/chat" element={<ChatPage />} />
                            <Route path="/docs" element={<DocsHomePage />} />
                            <Route path="/docs/:docId" element={<CollaborativeDocPage />} />
                            <Route path="/profile" element={<ProfilePage />} />
                            {/* Add other future protected routes here */}
                        </Route>

                        {/* Optional: Catch-all 404 Route */}
                        <Route path="*" element={
                            <div style={{ textAlign: 'center', marginTop: '50px', padding: '20px' }}>
                                <h2>404 - Page Not Found</h2>
                                <Link to="/">Go Home</Link>
                            </div>
                        } />
                    </Routes>
                </main> {/* End of Main Content Area */}

            </div> {/* End of Outermost Wrapper */}
        </Router>
    );
}

export default App;