// src/context/AuthContext.jsx
import React, { createContext, useState, useContext } from 'react';

// Create the context object
const AuthContext = createContext(null);

const TOKEN_KEY = 'chatToken';
const USER_KEY = 'chatUser';

const getStoredAuthState = () => {
    const fromLocalToken = localStorage.getItem(TOKEN_KEY);
    const fromLocalUser = localStorage.getItem(USER_KEY);
    if (fromLocalToken && fromLocalUser) {
        try {
            return {
                token: fromLocalToken,
                user: JSON.parse(fromLocalUser),
                rememberMe: true,
            };
        } catch (e) {
            localStorage.removeItem(TOKEN_KEY);
            localStorage.removeItem(USER_KEY);
        }
    }

    const fromSessionToken = sessionStorage.getItem(TOKEN_KEY);
    const fromSessionUser = sessionStorage.getItem(USER_KEY);
    if (fromSessionToken && fromSessionUser) {
        try {
            return {
                token: fromSessionToken,
                user: JSON.parse(fromSessionUser),
                rememberMe: false,
            };
        } catch (e) {
            sessionStorage.removeItem(TOKEN_KEY);
            sessionStorage.removeItem(USER_KEY);
        }
    }

    return { token: null, user: null, rememberMe: false };
};

// Create the provider component
export const AuthProvider = ({ children }) => {
    const [authState, setAuthState] = useState(getStoredAuthState);

    // rememberMe=true persists across browser restarts; false keeps session-only auth.
    const login = (authData, rememberMe = true) => {
        // authData expected to have { token, user: { id, username, email, profilePictureUrl } }
        if (authData.token && authData.user) {
            const targetStorage = rememberMe ? localStorage : sessionStorage;
            const otherStorage = rememberMe ? sessionStorage : localStorage;

            otherStorage.removeItem(TOKEN_KEY);
            otherStorage.removeItem(USER_KEY);
            targetStorage.setItem(TOKEN_KEY, authData.token);
            targetStorage.setItem(USER_KEY, JSON.stringify(authData.user));

            setAuthState({ token: authData.token, user: authData.user, rememberMe });
            console.log("Auth state set:", authData);
        } else {
            console.error("Login function called with invalid data:", authData);
        }
    };

    const updateUser = (updatedUserData) => {
        // Expects updatedUserData = { id, username, email, profilePictureUrl }
        if (updatedUserData && authState.token) {
            const newUserState = { ...updatedUserData };
            setAuthState(prevState => ({
                ...prevState,
                user: newUserState
            }));

            const targetStorage = authState.rememberMe ? localStorage : sessionStorage;
            targetStorage.setItem(USER_KEY, JSON.stringify(newUserState));
            console.log("Auth state updated:", newUserState);
        } else {
            console.error("UpdateUser function called with invalid data or missing token:", updatedUserData);
        }
    };

    const logout = () => {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
        sessionStorage.removeItem(TOKEN_KEY);
        sessionStorage.removeItem(USER_KEY);
        setAuthState({ token: null, user: null, rememberMe: false });
        console.log("User logged out.");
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