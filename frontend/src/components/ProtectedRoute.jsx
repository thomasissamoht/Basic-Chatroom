// src/components/ProtectedRoute.jsx
import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const ProtectedRoute = () => {
  const { authState } = useAuth();
  const location = useLocation(); // Get current location

  console.log("ProtectedRoute check, authState:", authState); // Debugging log

  // Check if user is authenticated (has token and user info)
  if (!authState.token || !authState.user) {
    // User not logged in, redirect to login page
    // Pass the current location state so user can be redirected back after login
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Optional: Add token expiry check here using a library like jwt-decode
  // Example:
  // try {
  //   const decoded = jwtDecode(authState.token);
  //   if (decoded.exp * 1000 < Date.now()) {
  //      console.log("Token expired");
  //      // logout(); // Optionally clear auth state
  //      return <Navigate to="/login" state={{ from: location }} replace />;
  //   }
  // } catch (error) {
  //    console.error("Error decoding token:", error);
  //    // logout(); // Optionally clear auth state
  //    return <Navigate to="/login" state={{ from: location }} replace />;
  // }


  // User is authenticated, render the intended child component (e.g., ChatPage)
  return <Outlet />;
};

export default ProtectedRoute;