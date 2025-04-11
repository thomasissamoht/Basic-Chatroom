// src/pages/LoginPage.jsx
import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext'; // Import useAuth
import '../styles/Login.css';

// Ensure this matches your backend server's address and port
const BACKEND_URL = 'http://localhost:53841'; // Or use import.meta.env.VITE_BACKEND_URL

function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(''); // State for displaying errors
  const { login } = useAuth(); // Get the login function from context
  const navigate = useNavigate();

  const handleLogin = async (event) => {
    event.preventDefault();
    setError(''); // Clear previous errors

    if (!username || !password) {
      setError('Please enter both username and password.');
      return;
    }

    try {
      // --- Actual API Call ---
      const response = await fetch(`${BACKEND_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        // Use error message from backend if available, otherwise use status text
        throw new Error(data.message || `Login failed (${response.status} - ${response.statusText})`);
      }

      // --- Handle Success ---
      console.log('Login successful:', data);
      login(data); // Update auth context with token and user data from response
      navigate('/chat'); // Redirect to chat page on successful login

    } catch (err) {
      console.error('Login failed:', err);
      setError(err.message || 'Login failed. Please check credentials or server status.');
    }
  };

  return (
    <div className="login-card">
      <h1 className="login-title">Login</h1>
      <p className="login-prompt">Enter your username and password</p>

      {/* Display error messages */}
      {error && <p style={{ color: 'red', marginBottom: '15px' }}>{error}</p>}

      <form className="login-form" onSubmit={handleLogin}>
        <input
          type="text"
          placeholder="Username"
          className="login-input"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
        />
        <input
          type="password"
          placeholder="Password"
          className="login-input"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <button type="submit" className="login-button">Login</button>
      </form>
      <div className="auth-link">
        Need an account? <Link to="/register">Register</Link>
      </div>
    </div>
  );
}

export default LoginPage;