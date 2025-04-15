// server/middleware/authMiddleware.js
import jwt from 'jsonwebtoken';
// No longer need User model import here if only attaching basic info
// import User from '../models/User.js';

// IMPORTANT: Access process.env.JWT_SECRET *inside* the function
// This ensures dotenv has loaded it from server.js before it's needed here.

const protectRoute = async (req, res, next) => {
    let token;
    const authHeader = req.headers.authorization;

    // Retrieve the secret key directly from process.env within the function scope
    const JWT_SECRET = process.env.JWT_SECRET;
    if (!JWT_SECRET) {
        // Added safety check in case dotenv loading failed entirely
        console.error('CRITICAL: JWT_SECRET not found in environment within protectRoute!');
        return res.status(500).json({ message: 'Server configuration error.' });
    }

    if (authHeader && authHeader.startsWith('Bearer ')) {
        try {
            // Get token from header
            token = authHeader.split(' ')[1];

            // Verify token using the retrieved secret
            const decoded = jwt.verify(token, JWT_SECRET);

            // Attach user info to request
            req.user = { userId: decoded.userId, username: decoded.username };

            next(); // Proceed

        } catch (error) {
            console.error('Authentication Error in Middleware:', error.message);
            // Differentiate between expired and other errors if needed
            if (error.name === 'TokenExpiredError') {
                 return res.status(401).json({ message: 'Not authorized, token expired' });
            }
             // Other verification errors (malformed, invalid signature etc.)
            return res.status(401).json({ message: 'Not authorized, token failed' });
        }
    }

    if (!token) {
        // No token found in the header
        return res.status(401).json({ message: 'Not authorized, no token' });
    }
};

export { protectRoute };