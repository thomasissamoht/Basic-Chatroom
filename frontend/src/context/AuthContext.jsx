// src/context/AuthContext.jsx
import React, { createContext, useState, useContext } from 'react';

// Create the context object
const AuthContext = createContext(null);

// Create the provider component
export const AuthProvider = ({ children }) => {
    // Initialize state directly to null (logged out)
    // REMOVED: Reading from localStorage on initial load
    const [authState, setAuthState] = useState({
        token: null,
        user: null,
    });

    // Function to handle login: updates state in memory ONLY
    const login = (authData) => {
        // authData expected to have { token, user: { id, username, email, profilePictureUrl } }
        if (authData.token && authData.user) {
            // REMOVED: localStorage.setItem('chatToken', authData.token);
            // REMOVED: localStorage.setItem('chatUser', JSON.stringify(authData.user));
            // Update React state ONLY
            setAuthState({ token: authData.token, user: authData.user });
            console.log("Auth state set (In-Memory Login/Register):", authData);
        } else {
            console.error("Login function called with invalid data:", authData);
        }
    };

    // Function to update user data in memory ONLY
    const updateUser = (updatedUserData) => {
        // Expects updatedUserData = { id, username, email, profilePictureUrl }
        if (updatedUserData && authState.token) { // Need existing token
            // REMOVED: localStorage.setItem('chatUser', JSON.stringify(newUserState));
            // Update React state ONLY
            const newUserState = { ...updatedUserData };
            setAuthState(prevState => ({
                ...prevState, // Keep existing token
                user: newUserState // Update user details
            }));
            console.log("Auth state updated (In-Memory User Profile):", newUserState);
        } else {
            console.error("UpdateUser function called with invalid data or missing token:", updatedUserData);
        }
    };


    // Function to handle logout: clears state in memory ONLY
    const logout = () => {
        // REMOVED: localStorage.removeItem('chatToken');
        // REMOVED: localStorage.removeItem('chatUser');
        // Clear React state ONLY
        setAuthState({ token: null, user: null });
        console.log("User logged out (In-Memory State Cleared).");
        // Optional: force navigation if needed, although redirect logic in App.jsx should handle it
        // window.location.href = '/login';
    };

    // Provide the current auth state and the functions to modify it
    return (
        <AuthContext.Provider value={{ authState, login, logout, updateUser }}>
            {children}
        </AuthContext.Provider>
    );
};

// Custom hook for easy access to the auth context
export const useAuth = () => {
    return useContext(AuthContext);
};