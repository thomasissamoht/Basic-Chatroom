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
import fs from 'fs';

// Models
import User from './models/User.js';
import Message from './models/Message.js';

// Config
dotenv.config();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*", methods: ["GET", "POST", "PUT"] }, maxHttpBufferSize: 1e8 });
const PORT = process.env.PORT || 53841;
const MONGO_URI = process.env.MONGO_URI;
const JWT_SECRET = process.env.JWT_SECRET;
if (!MONGO_URI || !JWT_SECRET) { console.error("FATAL ERROR: Config missing"); process.exit(1); }

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
console.log(`Serving static files from: ${path.join(__dirname, 'public')}`);

// Multer Config (General)
const generalStorage = multer.diskStorage({ destination: (req, file, cb)=>{const d=path.join(__dirname,'public/uploads/');fs.mkdirSync(d,{recursive:true});cb(null,d);}, filename: (req, file, cb)=>{const s=Date.now()+'-'+Math.round(Math.random()*1E9);cb(null,s+'-'+file.originalname);} });
const generalFileFilter = (req, file, cb) => { if (file.mimetype.startsWith('image/')||file.mimetype.startsWith('video/')||file.mimetype.startsWith('audio/')) { cb(null, true); } else { cb(new Error('Invalid chat file type.'), false); }};
const uploadGeneral = multer({ storage: generalStorage, limits: { fileSize: 100*1024*1024 }, fileFilter: generalFileFilter });
// Multer Config (Avatars)
const avatarStorage = multer.diskStorage({ destination: (req, file, cb)=>{const d=path.join(__dirname,'public/uploads/avatars/');fs.mkdirSync(d,{recursive:true});cb(null,d);}, filename: (req, file, cb)=>{const s=req.user?.userId||Date.now();const e=path.extname(file.originalname);cb(null,`avatar-${s}${e}`);} });
const avatarFileFilter = (req, file, cb) => { if (file.mimetype.startsWith('image/')) { cb(null, true); } else { cb(new Error('Avatars must be images.'), false); }};
const uploadAvatar = multer({ storage: avatarStorage, limits: { fileSize: 5*1024*1024 }, fileFilter: avatarFileFilter });

// DB Connect
mongoose.connect(MONGO_URI).then(()=>console.log('MongoDB connected.')).catch(err=>{console.error('DB connect error:', err);process.exit(1);});

// Auth Middleware
const protectRoute = (req, res, next) => { const h=req.headers.authorization; if(!h||!h.startsWith('Bearer ')){return res.status(401).json({m:'No token'});} const t=h.split(' ')[1]; try{const d=jwt.verify(t,JWT_SECRET); req.user={userId:d.userId,username:d.username}; next();}catch(err){return res.status(401).json({m:'Invalid token'});}};

// API Routes
app.post('/api/upload', protectRoute, uploadGeneral.single('file'), (req, res)=>{if(!req.file)return res.status(400).json({m:'No file'});const u=`/uploads/${req.file.filename}`;res.status(200).json({url:u,fileType:req.file.mimetype,originalName:req.file.originalname});}, (e,r,rs,n)=>{if(e instanceof multer.MulterError){rs.status(400).json({m:`Upload error: ${e.message}`});}else if(e){rs.status(400).json({m:`Upload failed: ${e.message}`});}else{n();}});
app.put('/api/users/me/profile-picture', protectRoute, uploadAvatar.single('avatar'), async(req,res,n)=>{if(!req.file)return res.status(400).json({m:'No avatar'});try{const uid=req.user.userId;const purl=`/uploads/avatars/${req.file.filename}`;const u=await User.findByIdAndUpdate(uid,{profilePictureUrl:purl},{new:true}).select('-passwordHash');if(!u)return res.status(404).json({m:'User not found'});res.status(200).json({m:'Pic updated',user:{id:u._id,username:u.username,email:u.email,profilePictureUrl:u.profilePictureUrl}});}catch(e){n(e);}}, (e,r,rs,n)=>{if(e instanceof multer.MulterError){rs.status(400).json({m:`Upload error: ${e.message}`});}else if(e&&e.message.includes('Invalid file type')){rs.status(400).json({m:`Upload failed: ${e.message}`});}else if(e){rs.status(500).json({m:'Server error updating pic'});}else{n();}});
app.post('/api/auth/register', async (req, res) => { try { const { username, email, password } = req.body; if (!username || !email || !password) return res.status(400).json({ message: 'Missing fields' }); const existingUser = await User.findOne({ $or: [{ username }, { email }] }); if (existingUser) return res.status(400).json({ message: 'User/email exists' }); const salt = await bcrypt.genSalt(10); const passwordHash = await bcrypt.hash(password, salt); const newUser = new User({ username, email, passwordHash }); await newUser.save(); const token = jwt.sign({ userId: newUser._id, username: newUser.username }, JWT_SECRET, { expiresIn: '1h' }); res.status(201).json({ message: 'User registered', token: token, user: { id: newUser._id, username: newUser.username, email: newUser.email, profilePictureUrl: newUser.profilePictureUrl }}); } catch (error) { console.error('Register error:', error); res.status(500).json({ message: 'Server error' }); } });
app.post('/api/auth/login', async (req, res) => { try { const { username, password } = req.body; if (!username || !password) return res.status(400).json({ message: 'Missing fields' }); const user = await User.findOne({ username }); if (!user) return res.status(401).json({ message: 'Invalid credentials' }); const isMatch = await bcrypt.compare(password, user.passwordHash); if (!isMatch) return res.status(401).json({ message: 'Invalid credentials' }); const token = jwt.sign({ userId: user._id, username: user.username }, JWT_SECRET, { expiresIn: '1h' }); res.status(200).json({ message: 'Login successful', token: token, user: { id: user._id, username: user.username, email: user.email, profilePictureUrl: user.profilePictureUrl }}); } catch (error) { console.error('Login error:', error); res.status(500).json({ message: 'Server error' }); } });


// --- Socket.IO Logic ---
const activeUsers = new Map();
io.use((socket, next) => { const t=socket.handshake.auth.token; if(!t)return next(new Error('Auth error: Token missing')); try{const d=jwt.verify(t,JWT_SECRET);socket.userData={userId:d.userId,username:d.username};next();}catch(e){console.error("Socket Auth Error:",e.message);next(new Error('Auth error: Invalid token'));}});

// --- Start of io.on('connection', ...) ---
io.on('connection', async (socket) => {
    // --- Error Handling Wrapper ---
    // Wrap the entire connection handler in a try...catch
    // to catch any synchronous errors during setup.
    try {
        const { userId, username } = socket.userData; // Get user data from middleware
        console.log(`User connecting: ${username} (Socket: ${socket.id})`);

        // --- Check for Reconnection ---
        let isReconnection = false;
        let oldSocketId = null;
        for (let [id, userObj] of activeUsers.entries()) {
            if (userObj.userId === userId) {
                console.log(`${username} already has an active session. Updating socket ID.`);
                isReconnection = true;
                oldSocketId = id;
                break;
            }
        }
        // Remove old entry before adding new one
        if (oldSocketId) {
            activeUsers.delete(oldSocketId);
        }
        // --- End Reconnection Check ---

        // Add/update user in active list
        activeUsers.set(socket.id, { userId, username });
        console.log(`User added/updated in active list: ${username}`);

        // --- Emit Join Message Logic ---
        const joinMessage = {
            sender: 'System', message: `${username} has joined the chat.`,
            type: 'text', sent_time: new Date().toISOString()
        };
        // Broadcast to OTHERS if it's not a reconnection
        if (!isReconnection) {
            socket.broadcast.emit('chat_message', joinMessage);
            console.log(`Broadcasted join message for ${username} to others.`);
        }
        // --- End Join Message Logic ---

        // Broadcast updated active user list
        io.emit('active_users', Array.from(activeUsers.values()));
        console.log("Emitted updated active user list.");

        // --- Send history AND join/reconnect message to connecting client ---
        try {
            const history = await Message.find()
                .sort({ sent_time: -1 }).limit(50).sort({ sent_time: 1 })
                .populate('sender', 'username profilePictureUrl');
            const formattedHistory = history.map(msg => ({ /* ... formatting ... */
                sender: msg.sender?.username ?? 'Unknown', senderPic: msg.sender?.profilePictureUrl ?? null,
                message: msg.message, type: msg.type || 'text', language: msg.language,
                url: msg.url, fileType: msg.fileType, originalName: msg.originalName,
                sent_time: msg.sent_time,
            }));

            socket.emit('history', formattedHistory); // Send history first
            console.log(`Sent history to ${username}`);

            // Send appropriate system message directly to this client
            if (!isReconnection) {
                socket.emit('chat_message', joinMessage);
                console.log(`Sent join message directly to ${username}.`);
            } else {
                socket.emit('chat_message', { sender: 'System', message: 'Reconnected successfully.', type: 'text', sent_time: new Date().toISOString() });
                console.log(`Sent reconnected message directly to ${username}.`);
            }
        } catch (error) {
            console.error(`Error fetching/sending history for ${username}:`, error);
            socket.emit('error_message', 'Could not load chat history.');
        }

        // --- ATTACH MESSAGE LISTENERS ---
        console.log(`Attaching message listeners for ${username} (Socket: ${socket.id})`);

        // Handle incoming text OR code messages
        socket.on('chat_message', async (data) => {
             // Add a log inside the handler
            console.log(`Received 'chat_message' from ${username} (Socket: ${socket.id}):`, data);
            if (!data || typeof data.message !== 'string' || data.message.length === 0) {
                 console.warn(`Invalid chat_message payload from ${username}`);
                 return;
            }
            const messageType = data.type === 'code' ? 'code' : 'text';
            const messageContent = data.message; // Keep whitespace for code
            const language = messageType === 'code' ? data.language?.toLowerCase() || 'plaintext' : null;
            const sentTime = new Date();
            try {
                const newMessage = new Message({ sender: userId, message: messageContent, type: messageType, language: language, sent_time: sentTime });
                await newMessage.save();
                const populatedMsg = await newMessage.populate('sender', 'username profilePictureUrl');
                // Emit back to ALL clients including sender
                io.emit('chat_message', {
                    sender: populatedMsg.sender.username, senderPic: populatedMsg.sender.profilePictureUrl,
                    message: populatedMsg.message, type: populatedMsg.type, language: populatedMsg.language,
                    sent_time: populatedMsg.sent_time.toISOString()
                });
                 console.log(`Broadcasted ${messageType} message from ${username}`);
            } catch (error) {
                console.error(`Error handling chat_message from ${username}:`, error);
                socket.emit('error_message', `Could not send ${messageType} message.`); // Inform sender of error
            }
        });

        // Handle incoming file messages
        socket.on('file_message', async (data) => {
            // Add a log inside the handler
            console.log(`Received 'file_message' from ${username} (Socket: ${socket.id}):`, data?.originalName);
            if (!data || !data.url || !data.fileType || !data.originalName) {
                 console.warn(`Invalid file_message payload from ${username}`);
                 socket.emit('error_message', 'Invalid file data provided.');
                 return;
            }
            const sentTime = new Date(); let messageType = 'file';
            if (data.fileType.startsWith('image/')) messageType = 'image';
            else if (data.fileType.startsWith('video/')) messageType = 'video';
            else if (data.fileType.startsWith('audio/')) messageType = 'audio';
            try {
                const newMessage = new Message({ sender: userId, type: messageType, url: data.url, fileType: data.fileType, originalName: data.originalName, sent_time: sentTime, message: null });
                await newMessage.save();
                const populatedMsg = await newMessage.populate('sender', 'username profilePictureUrl');
                // Emit back to ALL clients including sender
                io.emit('file_message', {
                    sender: populatedMsg.sender.username, senderPic: populatedMsg.sender.profilePictureUrl,
                    type: populatedMsg.type, url: populatedMsg.url, fileType: populatedMsg.fileType,
                    originalName: populatedMsg.originalName, sent_time: populatedMsg.sent_time.toISOString()
                });
                 console.log(`Broadcasted ${messageType} message from ${username}`);
            } catch (error) {
                console.error(`Error handling file_message from ${username}:`, error);
                socket.emit('error_message', 'Could not send file message.'); // Inform sender of error
            }
        });

        // Handle disconnection
        socket.on('disconnect', (reason) => {
            console.log(`User disconnecting: ${username} (Socket: ${socket.id}), Reason: ${reason}`);
            const userWhoLeft = activeUsers.get(socket.id);
            activeUsers.delete(socket.id);

            const stillConnected = Array.from(activeUsers.values()).some(user => user.userId === userWhoLeft?.userId);

            if (userWhoLeft && !stillConnected) {
                socket.broadcast.emit('chat_message', {
                    sender: 'System', message: `${userWhoLeft.username} has left the chat.`, type: 'text',
                    sent_time: new Date().toISOString()
                });
                console.log(`${userWhoLeft.username} fully left.`);
            } else if (userWhoLeft) {
                 console.log(`${userWhoLeft.username} disconnected, but remains connected via another client.`);
            }
            io.emit('active_users', Array.from(activeUsers.values())); // Update user list for everyone
        });

        console.log(`Connection setup complete for ${username} (Socket: ${socket.id})`);

    } catch (error) {
        // Catch errors during the initial connection setup phase
        console.error(`Error during connection setup for socket ${socket.id}:`, error);
        // Optionally emit an error back to the client if possible
        // socket.emit('error_message', 'Server error during connection setup.');
        // Disconnect the socket if setup fails critically
        socket.disconnect(true);
    }
});
// --- End of io.on('connection', ...) ---


// Start Server
server.listen(PORT, () => { /* ... as before ... */
    console.log(`Server running on http://localhost:${PORT}`); console.log(`Socket.IO listening on port ${PORT}`); const uploadsDir = path.join(__dirname, 'public/uploads'); const avatarsDir = path.join(__dirname, 'public/uploads/avatars'); if (!fs.existsSync(uploadsDir)){ fs.mkdirSync(uploadsDir, { recursive: true }); } if (!fs.existsSync(avatarsDir)){ fs.mkdirSync(avatarsDir, { recursive: true }); } console.log(`Uploads directory: ${uploadsDir}`); console.log(`Avatars directory: ${avatarsDir}`);
});