// src/pages/ProfilePage.jsx
import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import '../styles/ProfilePage.css'; // Create this CSS file
import defaultAvatar from '../assets/default-avatar.png'; // Import default avatar

// Define backend base URL for resolving image paths and API calls
const BACKEND_URL_BASE = 'http://localhost:53841'; // Ensure port matches backend

// Helper to resolve profile picture URL (same as in App.jsx)
const resolveProfilePicUrl = (url) => {
    if (!url) return defaultAvatar;
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('//')) {
        return url; // Already absolute
    }
    const cleanedBase = BACKEND_URL_BASE.endsWith('/') ? BACKEND_URL_BASE.slice(0, -1) : BACKEND_URL_BASE;
    const cleanedRelative = url.startsWith('/') ? url : `/${url}`;
    return `${cleanedBase}${cleanedRelative}`;
}

function ProfilePage() {
    const { authState, updateUser } = useAuth(); // Get auth state and updateUser function
    const { user, token } = authState; // Get user details and token

    // State for handling file selection and preview
    const [selectedFile, setSelectedFile] = useState(null);
    const [previewUrl, setPreviewUrl] = useState(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [successMessage, setSuccessMessage] = useState('');

    const fileInputRef = useRef(null); // Ref for the hidden file input

    // Set initial preview to the current user's picture when component loads
    useEffect(() => {
        if (user?.profilePictureUrl) {
            setPreviewUrl(resolveProfilePicUrl(user.profilePictureUrl));
        } else {
            setPreviewUrl(defaultAvatar);
        }
    }, [user]); // Re-run if user object changes

    // Handle file selection from the input
    const handleFileChange = (event) => {
        const file = event.target.files?.[0];
        if (file) {
            // Basic file type check (client-side)
            if (!file.type.startsWith('image/')) {
                setError('Please select an image file (e.g., JPG, PNG, GIF).');
                setSelectedFile(null);
                setPreviewUrl(resolveProfilePicUrl(user?.profilePictureUrl)); // Revert preview
                return;
            }
            // Basic file size check (client-side) - e.g., 5MB
            if (file.size > 5 * 1024 * 1024) {
                 setError('File is too large. Maximum size is 5MB.');
                 setSelectedFile(null);
                 setPreviewUrl(resolveProfilePicUrl(user?.profilePictureUrl)); // Revert preview
                 return;
            }

            setSelectedFile(file);
            setError(''); // Clear previous errors
            setSuccessMessage(''); // Clear previous success messages

            // Create a temporary URL for previewing the selected image
            const reader = new FileReader();
            reader.onloadend = () => {
                setPreviewUrl(reader.result);
            };
            reader.readAsDataURL(file);
        }
    };

    // Trigger the hidden file input when the image/button is clicked
    const handleImageClick = () => {
        fileInputRef.current?.click();
    };

    // Handle form submission (uploading the selected file)
    const handleSubmit = async (event) => {
        event.preventDefault();
        if (!selectedFile || !token) {
            setError('Please select an image file first.');
            return;
        }

        setIsLoading(true);
        setError('');
        setSuccessMessage('');

        const formData = new FormData();
        formData.append('avatar', selectedFile); // 'avatar' must match backend field name

        try {
            const response = await fetch(`${BACKEND_URL_BASE}/api/users/me/profile-picture`, {
                method: 'PUT', // Use PUT for updating the resource
                headers: {
                    'Authorization': `Bearer ${token}`,
                    // Content-Type is set automatically for FormData
                },
                body: formData,
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || `Update failed (${response.status})`);
            }

            // --- Update Success ---
            console.log('Profile picture updated:', data);
            // Update the user state in the AuthContext
            updateUser(data.user);
            setSuccessMessage('Profile picture updated successfully!');
            setSelectedFile(null); // Clear selection after successful upload

        } catch (err) {
            console.error('Profile picture update failed:', err);
            setError(err.message || 'Failed to update profile picture. Please try again.');
            // Revert preview if upload fails
            setPreviewUrl(resolveProfilePicUrl(user?.profilePictureUrl));
            setSelectedFile(null);
        } finally {
            setIsLoading(false);
        }
    };

    // Display loading state if user data is not yet available
    if (!user) {
        return <div className="profile-container loading">Loading profile...</div>;
    }

    return (
        <div className="profile-container">
            <h2>Profile Settings</h2>
            <form onSubmit={handleSubmit} className="profile-form">
                <div className="avatar-section">
                    <img
                        src={previewUrl || defaultAvatar} // Show preview or current/default
                        alt="Profile Avatar Preview"
                        className="profile-avatar-preview"
                        onClick={handleImageClick} // Make image clickable
                        title="Click to change profile picture"
                    />
                    {/* Hidden file input */}
                    <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleFileChange}
                        accept="image/*" // Accept only image files
                        style={{ display: 'none' }}
                        disabled={isLoading}
                    />
                    <button
                        type="button" // Prevents form submission
                        onClick={handleImageClick}
                        className="change-picture-button"
                        disabled={isLoading}
                    >
                        {isLoading ? 'Uploading...' : 'Choose Picture'}
                    </button>
                </div>

                 {/* Display username and email (read-only for now) */}
                 <div className="profile-info">
                    <p><strong>Username:</strong> {user.username}</p>
                    <p><strong>Email:</strong> {user.email}</p>
                 </div>


                {/* Display messages */}
                {error && <p className="profile-error">{error}</p>}
                {successMessage && <p className="profile-success">{successMessage}</p>}

                {/* Show Save button only if a new file has been selected */}
                {selectedFile && (
                    <button type="submit" className="save-profile-button" disabled={isLoading}>
                        {isLoading ? 'Saving...' : 'Save Profile Picture'}
                    </button>
                )}
            </form>
        </div>
    );
}

export default ProfilePage;