// src/pages/RegisterPage.jsx
import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext'; // Import useAuth for auto-login
import '../styles/Login.css'; // Reusing login styles

// Ensure this matches your backend server's address and port
const BACKEND_URL = 'http://localhost:53841'; // Or use import.meta.env.VITE_BACKEND_URL

function RegisterPage() {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const { login } = useAuth(); // Get login function for auto-login
  const navigate = useNavigate();

  const handleRegister = async (event) => {
    event.preventDefault();
    setError('');

    // Basic Frontend Validation
    if (!username || !email || !password || !confirmPassword) {
      setError('Please fill in all fields.');
      return;
    }
    if (!/\S+@\S+\.\S+/.test(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match!');
      return;
    }
    // Optional: Add password strength validation here

    try {
      // --- Actual API Call ---
      const response = await fetch(`${BACKEND_URL}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, email, password }),
      });

      const data = await response.json();

      if (!response.ok) {
         // Use error message from backend if available
        throw new Error(data.message || `Registration failed (${response.status} - ${response.statusText})`);
      }

      // --- Handle Success (Auto-Login) ---
      console.log('Registration successful:', data);
      // Assuming the backend returns token and user data on successful registration
      login(data, true); // Persist login by default after successful registration
      navigate('/chat'); // Redirect directly to chat page

    } catch (err) {
      console.error('Registration failed:', err);
      setError(err.message || 'Registration failed. Please try again or check server status.');
    }
  };

  return (
    <div className="login-card">
      <h1 className="login-title">Register</h1>
      {error && <p style={{ color: 'red', marginBottom: '15px' }}>{error}</p>}

      <form className="login-form" onSubmit={handleRegister}>
        <input
          type="text"
          placeholder="Username"
          className="login-input"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
        />
        <input
          type="email"
          placeholder="Email"
          className="login-input"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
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
        <input
          type="password"
          placeholder="Confirm Password"
          className="login-input"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
        />
        <button type="submit" className="login-button">Register</button>
      </form>
      <div className="auth-link">
        Already have an account? <Link to="/login">Login</Link>
      </div>
    </div>
  );
}

export default RegisterPage;