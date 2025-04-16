// server/server.js (v1.5 Base + Whiteboard Integration)

// --- Core Node Modules ---
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

// --- Dependencies ---
import express from 'express';
import { Server } from 'socket.io';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import cors from 'cors';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import multer from 'multer';

// --- Models ---
import User from './models/User.js';
import Message from './models/Message.js';
import Task from './models/Task.js'; // Ensure Task model is imported

// --- Routes ---
// Assuming taskRoutes and attachIo were defined correctly in v1.5
import { taskRoutes, attachIo } from './routes/taskRoutes.js';

// --- Middleware ---
// Assuming authMiddleware was defined correctly in v1.5
import { protectRoute } from './middleware/authMiddleware.js';

// --- Configuration ---
dotenv.config(); // Load .env file
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = process.env.PORT || 53841;
const MONGO_URI = process.env.MONGO_URI;
const JWT_SECRET = process.env.JWT_SECRET;
if (!MONGO_URI || !JWT_SECRET) { console.error("FATAL ERROR: MONGO_URI or JWT_SECRET missing."); process.exit(1); }

// --- Express App and HTTP Server Setup ---
const app = express();
const server = http.createServer(app);

// --- Socket.IO Server Setup ---
const io = new Server(server, {
    cors: { origin: "*", methods: ["GET", "POST", "PUT", "DELETE"] },
    maxHttpBufferSize: 1e8 // ~100MB limit for uploads via socket? Check if needed.
});

// --- Express Core Middleware ---
app.use(cors());
app.use(express.json()); // Parse JSON bodies
app.use(express.static(path.join(__dirname, 'public'))); // Serve static files
console.log(`Serving static files from: ${path.join(__dirname, 'public')}`);

// --- Multer Configuration --- (Copied from your v1.5 code)
const uploadsDir = path.join(__dirname, 'public/uploads');
const avatarsDir = path.join(uploadsDir, 'avatars');
fs.mkdirSync(uploadsDir, { recursive: true });
fs.mkdirSync(avatarsDir, { recursive: true });
// Multer instances (generalStorage, generalFileFilter, uploadGeneral, avatarStorage, avatarFileFilter, uploadAvatar)
const generalStorage = multer.diskStorage({ destination: (r,f,c)=>{c(null,uploadsDir);}, filename: (r,f,c)=>{const s=Date.now()+'-'+Math.round(Math.random()*1E9);c(null,s+'-'+f.originalname);} });
const generalFileFilter = (r,f,c)=>{if(f.mimetype.startsWith('image/')||f.mimetype.startsWith('video/')||f.mimetype.startsWith('audio/')){c(null,true);}else{c(new Error('Invalid chat file type.'),false);}};
const uploadGeneral = multer({ storage: generalStorage, limits: { fileSize: 100*1024*1024 }, fileFilter: generalFileFilter });
const avatarStorage = multer.diskStorage({ destination: (r,f,c)=>{c(null,avatarsDir);}, filename: (r,f,c)=>{const s=r.user?.userId||Date.now();const e=path.extname(f.originalname);c(null,`avatar-${s}${e}`);} });
const avatarFileFilter = (r,f,c)=>{if(f.mimetype.startsWith('image/')){c(null,true);}else{c(new Error('Avatars must be image files.'),false);}};
const uploadAvatar = multer({ storage: avatarStorage, limits: { fileSize: 5*1024*1024 }, fileFilter: avatarFileFilter });

// --- Database Connection ---
mongoose.connect(MONGO_URI).then(() => console.log('MongoDB connected.')).catch(err => { console.error('MongoDB connection error:', err); process.exit(1); });

// --- API Route Definitions --- (Copied from your v1.5 code)
app.post('/api/auth/register', async (req, res) => { /* ... v1.5 register logic ... */ try { const { username, email, password } = req.body; if (!username || !email || !password) return res.status(400).json({ message: 'Missing fields' }); const existingUser = await User.findOne({ $or: [{ username }, { email }] }); if (existingUser) return res.status(400).json({ message: 'User/email exists' }); const salt = await bcrypt.genSalt(10); const passwordHash = await bcrypt.hash(password, salt); const newUser = new User({ username, email, passwordHash }); await newUser.save(); const token = jwt.sign({ userId: newUser._id, username: newUser.username }, JWT_SECRET, { expiresIn: '1h' }); res.status(201).json({ message: 'User registered', token: token, user: { id: newUser._id, username: newUser.username, email: newUser.email, profilePictureUrl: newUser.profilePictureUrl }}); } catch (error) { console.error('Register error:', error); res.status(500).json({ message: 'Server error' }); } });
app.post('/api/auth/login', async (req, res) => { /* ... v1.5 login logic ... */ try { const { username, password } = req.body; if (!username || !password) return res.status(400).json({ message: 'Missing fields' }); const user = await User.findOne({ username }); if (!user) return res.status(401).json({ message: 'Invalid credentials' }); const isMatch = await bcrypt.compare(password, user.passwordHash); if (!isMatch) return res.status(401).json({ message: 'Invalid credentials' }); const token = jwt.sign({ userId: user._id, username: user.username }, JWT_SECRET, { expiresIn: '1h' }); res.status(200).json({ message: 'Login successful', token: token, user: { id: user._id, username: user.username, email: user.email, profilePictureUrl: user.profilePictureUrl }}); } catch (error) { console.error('Login error:', error); res.status(500).json({ message: 'Server error' }); } });
app.post('/api/upload', protectRoute, uploadGeneral.single('file'), (req, res, next)=>{ /* v1.5 upload handler */ if(!req.file)return res.status(400).json({m:'No file'});const u=`/uploads/${req.file.filename}`;res.status(200).json({url:u,fileType:req.file.mimetype,originalName:req.file.originalname});}, (e,r,rs,n)=>{/* v1.5 upload error handler */if(e instanceof multer.MulterError){rs.status(400).json({m:`Upload error: ${e.message}`});}else if(e){rs.status(400).json({m:`Upload failed: ${e.message}`});}else{n();}});
app.put('/api/users/me/profile-picture', protectRoute, uploadAvatar.single('avatar'), async(req,res,n)=>{ /* v1.5 avatar handler */ if(!req.file)return res.status(400).json({m:'No avatar'});try{const uid=req.user.userId;const purl=`/uploads/avatars/${req.file.filename}`;const u=await User.findByIdAndUpdate(uid,{profilePictureUrl:purl},{new:true}).select('-passwordHash');if(!u)return res.status(404).json({m:'User not found'});res.status(200).json({m:'Pic updated',user:{id:u._id,username:u.username,email:u.email,profilePictureUrl:u.profilePictureUrl}});}catch(e){n(e);}}, (e,r,rs,n)=>{/* v1.5 avatar error handler */if(e instanceof multer.MulterError){rs.status(400).json({m:`Upload error: ${e.message}`});}else if(e&&e.message.includes('Invalid file type')){rs.status(400).json({m:`Upload failed: ${e.message}`});}else if(e){rs.status(500).json({m:'Server error updating pic'});}else{n();}});

// --- Mount Task API Routes --- (Crucial for ToDo list functionality)
app.use('/api/tasks', attachIo(io), taskRoutes);

// --- Socket.IO Connection Logic ---

// In-memory stores (Copied from v1.5 code)
const activeUsers = new Map(); // socket.id -> { userId, username }
const usersTyping = new Set(); // Set<username>
// *** ADD: Whiteboard history variable ***
let whiteboardHistory = []; // Array<draw command object>

// Helper to broadcast typing users (Copied from v1.5 code)
const broadcastTypingUsers = (originatingSocket = null) => { const usernames = Array.from(usersTyping); const target = originatingSocket ? originatingSocket.broadcast : io; target.emit('typing_users_update', usernames); };

// Socket.IO Authentication Middleware (Copied from v1.5 code)
io.use((socket, next) => { const t=socket.handshake.auth.token; if(!t)return next(new Error('Auth error: Token missing')); try{const d=jwt.verify(t,JWT_SECRET);socket.userData={userId:d.userId,username:d.username};next();}catch(e){console.error("Socket Auth Error:",e.message);next(new Error('Auth error: Invalid token'));}});

// Main Connection Handler
io.on('connection', async (socket) => {
    // Safety check: Ensure userData exists
    if (!socket.userData) {
        console.error(`Socket ${socket.id} connected without userData. Disconnecting.`);
        return socket.disconnect(true);
    }
    const { userId, username } = socket.userData;
    console.log(`User connected: ${username} (Socket ID: ${socket.id})`);

    try { // Wrap connection setup

        // --- User Presence Handling --- (Copied from v1.5 code)
        let isReconnection = false;
        for (let [id, userObj] of activeUsers.entries()) { if (userObj.userId === userId) { isReconnection = true; activeUsers.delete(id); break; } }
        activeUsers.set(socket.id, { userId, username });
        io.emit('active_users', Array.from(activeUsers.values())); // Update user list for everyone

        // --- System Join Message --- (Copied from v1.5 code, ensuring _id for client)
        const joinMessage = { _id: `system-${Date.now()}-${Math.random()}`, sender: 'System', message: `${username} has ${isReconnection ? 'reconnected' : 'joined'}.`, type: 'text', sent_time: new Date().toISOString() };
        if (!isReconnection) { socket.broadcast.emit('chat_message', joinMessage); }

        // --- Send Chat History --- (Copied from v1.5 code, ensuring _id is sent)
        try {
            const history = await Message.find().sort({ sent_time: -1 }).limit(50).sort({ sent_time: 1 }).populate('sender', 'username profilePictureUrl');
            const formattedHistory = history.map(msg => ({ _id: msg._id.toString(), sender: msg.sender?.username ?? 'Unknown', senderPic: msg.sender?.profilePictureUrl ?? null, message: msg.message, type: msg.type || 'text', language: msg.language, url: msg.url, fileType: msg.fileType, originalName: msg.originalName, sent_time: msg.sent_time }));
            socket.emit('history', formattedHistory); // Send history to connecting client
            socket.emit('chat_message', joinMessage); // Also send join message to self
        } catch (historyError) { console.error(`History Error for ${username}:`, historyError); socket.emit('error_message', 'Could not load history.'); }

        // --- *** ADD: Send Whiteboard History *** ---
        if (whiteboardHistory.length > 0) {
            socket.emit('whiteboard_history', whiteboardHistory); // Send current drawing state
            console.log(`Sent whiteboard history (${whiteboardHistory.length} commands) to ${username}`);
        }

        // --- *** Attach Event Listeners (v1.5 logic + Whiteboard) *** ---

        // --- Chat Message Listener (v1.5 logic) ---
        socket.on('chat_message', async (data) => {
            if (!data || typeof data.message !== 'string' || data.message.trim().length === 0) { console.warn(`Invalid chat msg from ${username}`); return socket.emit('error_message', 'Invalid message.'); }
            const messageContent = data.message.trim();
            // Note: Simplified from your v1.5 example to only handle 'text' here, assuming 'code' isn't used. Adjust if needed.
            const messageType = 'text';
            const language = null; // No language for text messages
            console.log(`Chat msg rcvd from ${username}: ${messageContent.substring(0,30)}...`);
            try {
                const newMessage = new Message({ sender: userId, message: messageContent, type: messageType, language: language, sent_time: new Date() });
                const savedMsg = await newMessage.save();
                const populatedMsg = await Message.findById(savedMsg._id).populate('sender', 'username profilePictureUrl');
                if (!populatedMsg || !populatedMsg.sender) throw new Error("Failed population after save");
                // Ensure _id is string for client compatibility if needed by frontend logic
                const payload = { _id: populatedMsg._id.toString(), sender: populatedMsg.sender.username, senderPic: populatedMsg.sender.profilePictureUrl, message: populatedMsg.message, type: populatedMsg.type, language: populatedMsg.language, sent_time: populatedMsg.sent_time.toISOString() };
                io.emit('chat_message', payload); // Broadcast to ALL
            } catch (error) { console.error(`Error handling chat_message from ${username}:`, error); socket.emit('error_message', 'Msg send failed.'); }
        });

        // --- File Message Listener (v1.5 logic) ---
        socket.on('file_message', async (data) => {
            if (!data || !data.url || !data.fileType || !data.originalName) { console.warn(`Invalid file msg from ${username}`); return socket.emit('error_message','Invalid file data.'); }
            console.log(`File msg rcvd from ${username}: ${data.originalName}`);
            try {
                let messageType = 'file'; if (data.fileType.startsWith('image/')) messageType = 'image'; else if (data.fileType.startsWith('video/')) messageType = 'video'; else if (data.fileType.startsWith('audio/')) messageType = 'audio';
                const newMessage = new Message({ sender: userId, type: messageType, url: data.url, fileType: data.fileType, originalName: data.originalName, sent_time: new Date(), message: null });
                const savedMsg = await newMessage.save();
                const populatedMsg = await Message.findById(savedMsg._id).populate('sender', 'username profilePictureUrl');
                if (!populatedMsg || !populatedMsg.sender) throw new Error("Failed population after save");
                // Ensure _id is string
                const payload = { _id: populatedMsg._id.toString(), sender: populatedMsg.sender.username, senderPic: populatedMsg.sender.profilePictureUrl, type: populatedMsg.type, url: populatedMsg.url, fileType: populatedMsg.fileType, originalName: populatedMsg.originalName, sent_time: populatedMsg.sent_time.toISOString() };
                io.emit('file_message', payload); // Broadcast to ALL
            } catch (error) { console.error(`Error handling file_message from ${username}:`, error); socket.emit('error_message', 'File send failed.'); }
        });

        // --- Typing Indicator Listeners (v1.5 logic) ---
        socket.on('start_typing', () => { if (!usersTyping.has(username)) { usersTyping.add(username); broadcastTypingUsers(socket); } });
        socket.on('stop_typing', () => { if (usersTyping.has(username)) { usersTyping.delete(username); broadcastTypingUsers(socket); } });

        // --- *** ADD Whiteboard Event Listeners *** ---
         socket.on('draw', (data) => {
             // Basic validation
             if (!data || typeof data.x0 !== 'number' || typeof data.y0 !== 'number' || typeof data.x1 !== 'number' || typeof data.y1 !== 'number' || typeof data.color !== 'string' || typeof data.lineWidth !== 'number') {
                 return console.warn(`Rcvd invalid draw data from ${username}`);
             }
             whiteboardHistory.push(data); // Add command to history
             if (whiteboardHistory.length > 1000) whiteboardHistory.shift(); // Limit history
             socket.broadcast.emit('draw', data); // Broadcast to OTHERS
         });
         socket.on('clear_canvas', () => {
             whiteboardHistory = []; // Clear server history
             socket.broadcast.emit('clear_canvas'); // Tell OTHERS to clear
             console.log(`Whiteboard cleared by ${username}.`);
         });
        // --- *** END Whiteboard Listeners *** ---

        // --- Disconnect Listener (v1.5 logic) ---
        socket.on('disconnect', (reason) => {
            console.log(`User disconnecting: ${username} (Socket: ${socket.id}), Reason: ${reason}`);
            const userWhoLeft = activeUsers.get(socket.id);
            activeUsers.delete(socket.id);
            if (usersTyping.has(username)) { usersTyping.delete(username); broadcastTypingUsers(); }
            if (userWhoLeft) {
                const stillConnected = Array.from(activeUsers.values()).some(u => u.userId === userWhoLeft.userId);
                if (!stillConnected) {
                    const leaveMessage = { _id: `system-${Date.now()}-${Math.random()}`, sender: 'System', message: `${userWhoLeft.username} has left.`, type: 'text', sent_time: new Date().toISOString() };
                    socket.broadcast.emit('chat_message', leaveMessage); // Broadcast leave msg
                    console.log(`${userWhoLeft.username} fully left.`);
                }
            }
            io.emit('active_users', Array.from(activeUsers.values())); // Update user list
        });

        console.log(`All event listeners attached for ${username} (Socket: ${socket.id})`);

    } catch (setupError) { // Catch errors during initial connection setup phase
        console.error(`Critical error during connection setup for ${username} (Socket: ${socket.id}):`, setupError);
        socket.disconnect(true); // Disconnect on setup failure
    }
}); // End of io.on('connection')

// --- Global Express Error Handler --- (Assuming this was okay in v1.5)
app.use((error, req, res, next) => { console.error("Unhandled Express Error:", error); res.status(error.status || 500).json({ message: error.message || "Server error." }); });

// --- Start Server ---
server.listen(PORT, () => { console.log(`Server running on http://localhost:${PORT}`); });