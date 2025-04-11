// server/server.js
import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import cors from 'cors';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import path from 'path';
import multer from 'multer';
import { fileURLToPath } from 'url';
import fs from 'fs'; // Import fs module

// --- Models ---
import User from './models/User.js';
import Message from './models/Message.js';

// --- Load Environment Variables ---
dotenv.config();

// --- Calculate __dirname ---
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// --- Basic Configuration ---
const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST", "PUT"] // Add PUT for profile update
    },
    maxHttpBufferSize: 1e8
});

const PORT = process.env.PORT || 53841;
const MONGO_URI = process.env.MONGO_URI;
const JWT_SECRET = process.env.JWT_SECRET;

if (!MONGO_URI || !JWT_SECRET) {
    console.error("FATAL ERROR: MONGO_URI or JWT_SECRET is not defined in .env");
    process.exit(1);
}

// --- Middleware ---
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
console.log(`Serving static files from: ${path.join(__dirname, 'public')}`);

// --- Multer Configuration (General File Uploads) ---
const generalStorage = multer.diskStorage({
    destination: function (req, file, cb) {
        const dest = path.join(__dirname, 'public/uploads/');
        fs.mkdirSync(dest, { recursive: true }); // Ensure directory exists
        cb(null, dest);
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + '-' + file.originalname);
    }
});

const generalFileFilter = (req, file, cb) => {
    if (file.mimetype.startsWith('image/') || file.mimetype.startsWith('video/') || file.mimetype.startsWith('audio/')) {
        cb(null, true);
    } else {
        console.log(`General file rejected: Invalid mimetype - ${file.mimetype}`);
        cb(new Error('Invalid file type for chat. Only images, videos, and audio allowed.'), false);
    }
};

const uploadGeneral = multer({
    storage: generalStorage,
    limits: { fileSize: 100 * 1024 * 1024 }, // 100MB limit
    fileFilter: generalFileFilter
});

// --- Multer Configuration (Profile Picture Uploads) ---
const avatarStorage = multer.diskStorage({
    destination: function (req, file, cb) {
        // Save profile pictures in a specific subfolder
        const dest = path.join(__dirname, 'public/uploads/avatars/');
        fs.mkdirSync(dest, { recursive: true }); // Ensure directory exists
        cb(null, dest);
    },
    filename: function (req, file, cb) {
        // Use user ID for filename to prevent duplicates (ensure user is attached to req via middleware)
        const uniqueSuffix = req.user?.userId || Date.now(); // Fallback to timestamp if user ID missing
        const extension = path.extname(file.originalname); // Get original extension
        cb(null, `avatar-${uniqueSuffix}${extension}`);
    }
});

const avatarFileFilter = (req, file, cb) => {
    // Accept only image files for avatars
    if (file.mimetype.startsWith('image/')) {
        cb(null, true);
    } else {
        console.log(`Avatar rejected: Invalid mimetype - ${file.mimetype}`);
        cb(new Error('Invalid file type. Only images are allowed for profile pictures.'), false);
    }
};

const uploadAvatar = multer({
    storage: avatarStorage,
    limits: { fileSize: 5 * 1024 * 1024 }, // Smaller limit for avatars (e.g., 5MB)
    fileFilter: avatarFileFilter
});


// --- Database Connection ---
mongoose.connect(MONGO_URI)
    .then(() => console.log('MongoDB connected successfully.'))
    .catch(err => {
        console.error('MongoDB connection error:', err);
        process.exit(1);
    });

// --- Authentication Middleware (protectRoute) ---
const protectRoute = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        console.log('Auth failed: No token provided');
        return res.status(401).json({ message: 'Unauthorized: No token provided' });
    }
    const token = authHeader.split(' ')[1];
    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        // Attach user info (userId, username) to the request object
        req.user = { userId: decoded.userId, username: decoded.username };
        next();
    } catch (err) {
        console.log('Auth failed: Invalid token', err.message);
        return res.status(401).json({ message: 'Unauthorized: Invalid token' });
    }
};

// --- API Routes ---

// General File Upload Route (for chat)
app.post('/api/upload', protectRoute, uploadGeneral.single('file'), (req, res, next) => {
    if (!req.file) return res.status(400).json({ message: 'No file uploaded.' });
    const fileUrl = `/uploads/${req.file.filename}`;
    console.log(`General File uploaded by ${req.user.username}: ${req.file.filename}`);
    res.status(200).json({
        message: 'File uploaded successfully',
        url: fileUrl,
        fileType: req.file.mimetype,
        originalName: req.file.originalname
    });
}, (error, req, res, next) => { // Multer error handler for general uploads
    console.error("General Upload Error:", error.message);
    if (error instanceof multer.MulterError) {
        return res.status(400).json({ message: `Upload error: ${error.message}` });
    } else if (error) {
        return res.status(400).json({ message: `Upload failed: ${error.message}` });
    }
    next();
});


// --- Profile Picture Upload Route ---
// Use PUT method for updating resource. Use protectRoute middleware.
app.put('/api/users/me/profile-picture', protectRoute, uploadAvatar.single('avatar'), async (req, res, next) => {
    // 'avatar' must match the FormData key from the frontend
    if (!req.file) {
        return res.status(400).json({ message: 'No avatar file uploaded.' });
    }

    try {
        const userId = req.user.userId; // Get userId from protectRoute middleware
        // Construct the URL path for the saved avatar
        const profilePictureUrl = `/uploads/avatars/${req.file.filename}`;

        // Find the user and update their profile picture URL
        const updatedUser = await User.findByIdAndUpdate(
            userId,
            { profilePictureUrl: profilePictureUrl },
            { new: true } // Return the updated document
        ).select('-passwordHash'); // Exclude password hash from the returned user object

        if (!updatedUser) {
            // Should not happen if protectRoute worked, but handle anyway
            return res.status(404).json({ message: 'User not found.' });
        }

        console.log(`Profile picture updated for user ${updatedUser.username}: ${profilePictureUrl}`);

        // Respond with success and the updated user information
        res.status(200).json({
            message: 'Profile picture updated successfully',
            user: { // Return structure consistent with login/register
                id: updatedUser._id,
                username: updatedUser.username,
                email: updatedUser.email,
                profilePictureUrl: updatedUser.profilePictureUrl // Include the new URL
            }
        });

    } catch (error) {
        console.error('Error updating profile picture:', error);
        // Pass error to the general error handler
        next(error); // Let the multer/general error handler below catch DB errors etc.
    }

}, (error, req, res, next) => { // Multer/general error handler for avatar uploads
    console.error("Avatar Upload/Update Error:", error.message);
     if (error instanceof multer.MulterError) {
        return res.status(400).json({ message: `Upload error: ${error.message}` });
    } else if (error && error.message.includes('Invalid file type')) { // Check for specific file type error
        return res.status(400).json({ message: `Upload failed: ${error.message}` });
    } else if (error) { // Handle other errors (e.g., database errors from async block)
        return res.status(500).json({ message: 'Server error updating profile picture.' });
    }
    next();
});


// Register Route (no changes)
app.post('/api/auth/register', async (req, res) => { /* ... same as before ... */
    try {
        const { username, email, password } = req.body;
        if (!username || !email || !password) {
            return res.status(400).json({ message: 'Please provide username, email, and password.' });
        }
        const existingUser = await User.findOne({ $or: [{ username }, { email }] });
        if (existingUser) {
            return res.status(400).json({ message: 'Username or email already exists.' });
        }
        const salt = await bcrypt.genSalt(10);
        const passwordHash = await bcrypt.hash(password, salt);
        const newUser = new User({ username, email, passwordHash });
        await newUser.save();
        const token = jwt.sign(
            { userId: newUser._id, username: newUser.username },
            JWT_SECRET,
            { expiresIn: '1h' }
        );
        res.status(201).json({
            message: 'User registered successfully',
            token: token,
            // Send back user info including potentially null profilePictureUrl
            user: { id: newUser._id, username: newUser.username, email: newUser.email, profilePictureUrl: newUser.profilePictureUrl }
        });
    } catch (error) {
        console.error('Register error:', error);
        res.status(500).json({ message: 'Server error during registration.' });
    }
});

// Login Route (modified slightly to include profilePictureUrl)
app.post('/api/auth/login', async (req, res) => { /* ... same as before ... */
    try {
        const { username, password } = req.body;
        if (!username || !password) {
            return res.status(400).json({ message: 'Please provide username and password.' });
        }
        const user = await User.findOne({ username });
        if (!user) {
            return res.status(401).json({ message: 'Invalid credentials.' });
        }
        const isMatch = await bcrypt.compare(password, user.passwordHash);
        if (!isMatch) {
            return res.status(401).json({ message: 'Invalid credentials.' });
        }
        const token = jwt.sign(
            { userId: user._id, username: user.username },
            JWT_SECRET,
            { expiresIn: '1h' }
        );
        res.status(200).json({
            message: 'Login successful',
            token: token,
            // Include profilePictureUrl in the login response
            user: { id: user._id, username: user.username, email: user.email, profilePictureUrl: user.profilePictureUrl }
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ message: 'Server error during login.' });
    }
});


// --- Socket.IO Logic --- (mostly unchanged, ensure history includes necessary fields)
const activeUsers = new Map();

io.use((socket, next) => { /* ... same as before ... */
    const token = socket.handshake.auth.token;
    if (!token) {
      return next(new Error('Authentication error: Token missing'));
    }
    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        socket.userData = { userId: decoded.userId, username: decoded.username };
        next();
    } catch (err) {
        console.error("Socket Auth Error:", err.message);
        next(new Error('Authentication error: Invalid token'));
    }
});

io.on('connection', async (socket) => { /* ... same as before ... */
    const { userId, username } = socket.userData;
    console.log(`User connected: ${username} (ID: ${userId}, Socket: ${socket.id})`);
    activeUsers.set(socket.id, { userId, username });
    io.emit('active_users', Array.from(activeUsers.values()));

    // Send chat history (ensure required fields are populated/sent)
    try {
        const history = await Message.find()
            .sort({ sent_time: -1 }).limit(50).sort({ sent_time: 1 })
            .populate('sender', 'username profilePictureUrl'); // Populate necessary sender fields

        const formattedHistory = history.map(msg => ({
            sender: msg.sender ? msg.sender.username : 'Unknown',
            senderPic: msg.sender ? msg.sender.profilePictureUrl : null, // Include sender pic if needed
            message: msg.message,
            type: msg.type || 'text',
            url: msg.url,
            fileType: msg.fileType,
            originalName: msg.originalName,
            sent_time: msg.sent_time,
        }));
        socket.emit('history', formattedHistory);
    } catch (error) {
        console.error('Error fetching history:', error);
        socket.emit('error_message', 'Could not load chat history.');
    }

    // Handle text messages
    socket.on('chat_message', async (data) => { /* ... same as before ... */
        if (!data || typeof data.message !== 'string' || data.message.trim() === '') return;
        const messageContent = data.message.trim();
        const sentTime = new Date();
        console.log(`Text Message from ${username}: ${messageContent}`);
        try {
            const newMessage = new Message({
                sender: userId, message: messageContent, sent_time: sentTime, type: 'text'
            });
            await newMessage.save();
            // Populate sender info before emitting
            const populatedMsg = await newMessage.populate('sender', 'username profilePictureUrl');
             io.emit('chat_message', {
                sender: populatedMsg.sender.username,
                senderPic: populatedMsg.sender.profilePictureUrl, // Include sender pic
                message: populatedMsg.message,
                sent_time: populatedMsg.sent_time.toISOString(),
                type: 'text'
             });
        } catch (error) {
            console.error('Error saving/broadcasting text message:', error);
            socket.emit('error_message', 'Could not send message.');
        }
    });

    // Handle file messages
    socket.on('file_message', async (data) => { /* ... same as before, but populate sender ... */
        if (!data || !data.url || !data.fileType || !data.originalName) {
            console.warn(`Invalid file message data received from ${username}:`, data);
            socket.emit('error_message', 'Invalid file data provided.');
            return;
        }
        const sentTime = new Date();
        console.log(`File Message from ${username}: ${data.originalName} (${data.fileType}) at ${data.url}`);
        try {
            let messageType = 'file';
            if (data.fileType.startsWith('image/')) messageType = 'image';
            else if (data.fileType.startsWith('video/')) messageType = 'video';
            else if (data.fileType.startsWith('audio/')) messageType = 'audio';

            const newMessage = new Message({
                sender: userId, type: messageType, url: data.url, fileType: data.fileType,
                originalName: data.originalName, sent_time: sentTime, message: null
            });
            await newMessage.save();
            // Populate sender info before emitting
            const populatedMsg = await newMessage.populate('sender', 'username profilePictureUrl');
             io.emit('file_message', {
                sender: populatedMsg.sender.username,
                senderPic: populatedMsg.sender.profilePictureUrl, // Include sender pic
                type: populatedMsg.type,
                url: populatedMsg.url,
                fileType: populatedMsg.fileType,
                originalName: populatedMsg.originalName,
                sent_time: populatedMsg.sent_time.toISOString()
             });
        } catch (error) {
            console.error(`Error saving/broadcasting file message from ${username}:`, error);
            socket.emit('error_message', 'Could not send file message.');
        }
    });

    // Handle disconnection
    socket.on('disconnect', (reason) => { /* ... same as before ... */
        console.log(`User disconnected: ${username} (Socket: ${socket.id}), Reason: ${reason}`);
        activeUsers.delete(socket.id);
        io.emit('active_users', Array.from(activeUsers.values()));
    });
});


// --- Start Server ---
server.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`Socket.IO listening on port ${PORT}`);
    // Ensure the general uploads and avatars directories exist
    const uploadsDir = path.join(__dirname, 'public/uploads');
    const avatarsDir = path.join(__dirname, 'public/uploads/avatars');
    if (!fs.existsSync(uploadsDir)){ fs.mkdirSync(uploadsDir, { recursive: true }); }
    if (!fs.existsSync(avatarsDir)){ fs.mkdirSync(avatarsDir, { recursive: true }); }
    console.log(`Uploads directory: ${uploadsDir}`);
    console.log(`Avatars directory: ${avatarsDir}`);
});