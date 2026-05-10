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
import Task from './models/Task.js'; // Import Task model
import CodeDocument from './models/CodeDocument.js';

// Routes
import { taskRoutes, attachIo } from './routes/taskRoutes.js'; // Import task routes and io middleware

// Middleware
import { protectRoute } from './middleware/authMiddleware.js'; // Import protectRoute middleware

// Config
dotenv.config(); // Load .env file first
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*", methods: ["GET", "POST", "PUT", "DELETE"] }, maxHttpBufferSize: 1e8 }); // Added DELETE method
const PORT = process.env.PORT || 53841;
const MONGO_URI = process.env.MONGO_URI;
const JWT_SECRET = process.env.JWT_SECRET;
if (!MONGO_URI || !JWT_SECRET) { console.error("FATAL ERROR: Config missing"); process.exit(1); }

// Core Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
console.log(`Serving static files from: ${path.join(__dirname, 'public')}`);

// Multer Config (General & Avatars - unchanged)
const generalStorage = multer.diskStorage({ destination: (r,f,c)=>{const d=path.join(__dirname,'public/uploads/');fs.mkdirSync(d,{recursive:true});c(null,d);}, filename: (r,f,c)=>{const s=Date.now()+'-'+Math.round(Math.random()*1E9);c(null,s+'-'+f.originalname);} });
const generalFileFilter = (r,f,c)=>{if(f.mimetype.startsWith('image/')||f.mimetype.startsWith('video/')||f.mimetype.startsWith('audio/')){c(null,true);}else{c(new Error('Invalid chat file type.'),false);}};
const uploadGeneral = multer({ storage: generalStorage, limits: { fileSize: 100*1024*1024 }, fileFilter: generalFileFilter });
const avatarStorage = multer.diskStorage({ destination: (r,f,c)=>{const d=path.join(__dirname,'public/uploads/avatars/');fs.mkdirSync(d,{recursive:true});c(null,d);}, filename: (r,f,c)=>{const s=r.user?.userId||Date.now();const e=path.extname(f.originalname);c(null,`avatar-${s}${e}`);} });
const avatarFileFilter = (r,f,c)=>{if(f.mimetype.startsWith('image/')){c(null,true);}else{c(new Error('Avatars must be images.'),false);}};
const uploadAvatar = multer({ storage: avatarStorage, limits: { fileSize: 5*1024*1024 }, fileFilter: avatarFileFilter });

// DB Connect
mongoose.connect(MONGO_URI).then(()=>console.log('MongoDB connected.')).catch(err=>{console.error('DB connect error:', err);process.exit(1);});

// --- API Route Definitions ---

// Authentication Routes (Login / Register)
app.post('/api/auth/register', async (req, res) => { /* ... as before ... */ try { const { username, email, password } = req.body; if (!username || !email || !password) return res.status(400).json({ message: 'Missing fields' }); const existingUser = await User.findOne({ $or: [{ username }, { email }] }); if (existingUser) return res.status(400).json({ message: 'User/email exists' }); const salt = await bcrypt.genSalt(10); const passwordHash = await bcrypt.hash(password, salt); const newUser = new User({ username, email, passwordHash }); await newUser.save(); const token = jwt.sign({ userId: newUser._id, username: newUser.username }, JWT_SECRET, { expiresIn: '1h' }); res.status(201).json({ message: 'User registered', token: token, user: { id: newUser._id, username: newUser.username, email: newUser.email, profilePictureUrl: newUser.profilePictureUrl }}); } catch (error) { console.error('Register error:', error); res.status(500).json({ message: 'Server error' }); } });
app.post('/api/auth/login', async (req, res) => { /* ... as before ... */ try { const { username, password } = req.body; if (!username || !password) return res.status(400).json({ message: 'Missing fields' }); const user = await User.findOne({ username }); if (!user) return res.status(401).json({ message: 'Invalid credentials' }); const isMatch = await bcrypt.compare(password, user.passwordHash); if (!isMatch) return res.status(401).json({ message: 'Invalid credentials' }); const token = jwt.sign({ userId: user._id, username: user.username }, JWT_SECRET, { expiresIn: '1h' }); res.status(200).json({ message: 'Login successful', token: token, user: { id: user._id, username: user.username, email: user.email, profilePictureUrl: user.profilePictureUrl }}); } catch (error) { console.error('Login error:', error); res.status(500).json({ message: 'Server error' }); } });

// File Upload Routes
app.post('/api/upload', protectRoute, uploadGeneral.single('file'), (req, res)=>{if(!req.file)return res.status(400).json({m:'No file'});const u=`/uploads/${req.file.filename}`;res.status(200).json({url:u,fileType:req.file.mimetype,originalName:req.file.originalname});}, (e,r,rs,n)=>{if(e instanceof multer.MulterError){rs.status(400).json({m:`Upload error: ${e.message}`});}else if(e){rs.status(400).json({m:`Upload failed: ${e.message}`});}else{n();}});
app.put('/api/users/me/profile-picture', protectRoute, uploadAvatar.single('avatar'), async(req,res,n)=>{if(!req.file)return res.status(400).json({m:'No avatar'});try{const uid=req.user.userId;const purl=`/uploads/avatars/${req.file.filename}`;const u=await User.findByIdAndUpdate(uid,{profilePictureUrl:purl},{new:true}).select('-passwordHash');if(!u)return res.status(404).json({m:'User not found'});res.status(200).json({m:'Pic updated',user:{id:u._id,username:u.username,email:u.email,profilePictureUrl:u.profilePictureUrl}});}catch(e){n(e);}}, (e,r,rs,n)=>{if(e instanceof multer.MulterError){rs.status(400).json({m:`Upload error: ${e.message}`});}else if(e&&e.message.includes('Invalid file type')){rs.status(400).json({m:`Upload failed: ${e.message}`});}else if(e){rs.status(500).json({m:'Server error updating pic'});}else{n();}});

app.get('/api/docs', protectRoute, async (req, res) => {
	try {
		const docs = await CodeDocument.find({}, { _id: 0, docId: 1, createdAt: 1, lastModified: 1 })
			.sort({ lastModified: -1 })
			.limit(100);
		res.status(200).json(docs);
	} catch (error) {
		console.error('Docs list error:', error);
		res.status(500).json({ message: 'Could not load documents.' });
	}
});

app.delete('/api/docs/:docId', protectRoute, async (req, res) => {
	try {
		const rawDocId = typeof req.params.docId === 'string' ? req.params.docId : '';
		const docId = rawDocId.trim();
		if (!docId) {
			return res.status(400).json({ message: 'Document ID is required.' });
		}

		const deleted = await CodeDocument.findOneAndDelete({ docId });
		if (!deleted) {
			return res.status(404).json({ message: 'Document not found.' });
		}

		io.to(`doc:${docId}`).emit('doc_deleted', {
			docId,
			deletedBy: req.user?.username || 'Unknown',
		});

		return res.status(200).json({ message: 'Document deleted.' });
	} catch (error) {
		console.error('Docs delete error:', error);
		return res.status(500).json({ message: 'Could not delete document.' });
	}
});

// --- Mount Task Routes ---
// Apply the middleware to attach io to requests going to these routes
app.use('/api/tasks', attachIo(io), taskRoutes);
// --- End Task Routes ---


// --- Socket.IO Logic --- (Unchanged from previous version with typing indicators)
const activeUsers = new Map();
const usersTyping = new Set();
const broadcastTypingUsers = (originatingSocket = null) => { const usernames = Array.from(usersTyping); const target = originatingSocket ? originatingSocket.broadcast : io; target.emit('typing_users_update', usernames); };
io.use((socket, next) => { /* ... Auth middleware ... */ const t=socket.handshake.auth.token; if(!t)return next(new Error('Auth error: Token missing')); try{const d=jwt.verify(t,JWT_SECRET);socket.userData={userId:d.userId,username:d.username};next();}catch(e){console.error("Socket Auth Error:",e.message);next(new Error('Auth error: Invalid token'));}});
io.on('connection', async (socket) => { try { const { userId, username } = socket.userData; console.log(`User connecting: ${username} (Socket: ${socket.id})`); let isReconnection=false; let oldSocketId=null; for(let [id,userObj] of activeUsers.entries()){if(userObj.userId===userId){isReconnection=true; oldSocketId=id; break;}} if(oldSocketId){activeUsers.delete(oldSocketId);} activeUsers.set(socket.id,{userId,username}); console.log(`User added/updated: ${username}`); const joinMessage = { sender:'System',message:`${username} has joined.`,type:'text',sent_time:new Date().toISOString() }; if(!isReconnection){socket.broadcast.emit('chat_message',joinMessage);} io.emit('active_users', Array.from(activeUsers.values())); try { const history = await Message.find().sort({sent_time:-1}).limit(50).sort({sent_time:1}).populate('sender','username profilePictureUrl'); const formattedHistory=history.map(msg=>({sender:msg.sender?.username??'Unknown',senderPic:msg.sender?.profilePictureUrl??null,message:msg.message,type:msg.type||'text',language:msg.language,url:msg.url,fileType:msg.fileType,originalName:msg.originalName,sent_time:msg.sent_time})); socket.emit('history', formattedHistory); if(!isReconnection){socket.emit('chat_message',joinMessage);} else {socket.emit('chat_message',{sender:'System',message:'Reconnected.',type:'text',sent_time:new Date().toISOString()});}} catch(error){console.error(`History Error for ${username}:`,error);socket.emit('error_message','Could not load history.');} console.log(`Attaching listeners for ${username}`); socket.on('chat_message',async(data)=>{ /* ... text/code handler ... */ if(!data||typeof data.message!=='string'||data.message.length===0)return;const messageType=data.type==='code'?'code':'text';const messageContent=data.message;const language=messageType==='code'?data.language?.toLowerCase()||'plaintext':null;const sentTime=new Date();try{const newMessage=new Message({sender:userId,message:messageContent,type:messageType,language:language,sent_time:sentTime});await newMessage.save();const populatedMsg=await newMessage.populate('sender','username profilePictureUrl');io.emit('chat_message',{sender:populatedMsg.sender.username,senderPic:populatedMsg.sender.profilePictureUrl,message:populatedMsg.message,type:populatedMsg.type,language:populatedMsg.language,sent_time:populatedMsg.sent_time.toISOString()});}catch(e){console.error(`Chat Msg Error ${username}:`,e);socket.emit('error_message',`Could not send msg.`);}}); socket.on('file_message',async(data)=>{ /* ... file handler ... */ if(!data||!data.url||!data.fileType||!data.originalName){socket.emit('error_message','Invalid file data.');return;} const sentTime=new Date();let messageType='file';if(data.fileType.startsWith('image/'))messageType='image';else if(data.fileType.startsWith('video/'))messageType='video';else if(data.fileType.startsWith('audio/'))messageType='audio';try{const newMessage=new Message({sender:userId,type:messageType,url:data.url,fileType:data.fileType,originalName:data.originalName,sent_time:sentTime,message:null});await newMessage.save();const populatedMsg=await newMessage.populate('sender','username profilePictureUrl');io.emit('file_message',{sender:populatedMsg.sender.username,senderPic:populatedMsg.sender.profilePictureUrl,type:populatedMsg.type,url:populatedMsg.url,fileType:populatedMsg.fileType,originalName:populatedMsg.originalName,sent_time:populatedMsg.sent_time.toISOString()});}catch(e){console.error(`File Msg Error ${username}:`,e);socket.emit('error_message','Could not send file.');}}); socket.on('start_typing',()=>{if(!usersTyping.has(username)){usersTyping.add(username);broadcastTypingUsers(socket);}}); socket.on('stop_typing',()=>{if(usersTyping.has(username)){usersTyping.delete(username);broadcastTypingUsers(socket);}}); socket.on('disconnect',(reason)=>{console.log(`Disconnecting: ${username}, Reason: ${reason}`);const userWhoLeft=activeUsers.get(socket.id);activeUsers.delete(socket.id);if(usersTyping.has(username)){usersTyping.delete(username);broadcastTypingUsers();} const stillConnected=Array.from(activeUsers.values()).some(u=>u.userId===userWhoLeft?.userId);if(userWhoLeft&&!stillConnected){socket.broadcast.emit('chat_message',{sender:'System',message:`${userWhoLeft.username} has left.`,type:'text',sent_time:new Date().toISOString()});console.log(`${userWhoLeft.username} fully left.`);}else if(userWhoLeft){console.log(`${userWhoLeft.username} disconnected other client.`);} io.emit('active_users',Array.from(activeUsers.values()));}); console.log(`Setup complete for ${username}`); } catch(e){console.error(`Connection setup error for ${socket.id}:`,e);socket.disconnect(true);} });

// Document collaboration socket handlers
io.on('connection', (socket) => {
	const { userId, username } = socket.userData || {};
	socket.data.docRooms = socket.data.docRooms || new Set();

	const emitDocPresence = (roomName) => {
		const roomSockets = io.sockets.adapter.rooms.get(roomName) || new Set();
		const usernames = Array.from(roomSockets)
			.map((socketId) => io.sockets.sockets.get(socketId)?.userData?.username)
			.filter(Boolean);
		io.to(roomName).emit('doc_presence_update', { participants: usernames });
	};

	socket.on('join_text_doc', async (payload = {}) => {
		const rawDocId = typeof payload.docId === 'string' ? payload.docId : '';
		const docId = rawDocId.trim();
		if (!docId) {
			socket.emit('error_message', 'Document ID is required.');
			return;
		}

		const roomName = `doc:${docId}`;
		socket.join(roomName);
		socket.data.docRooms.add(roomName);

		try {
			let doc = await CodeDocument.findOne({ docId });
			if (!doc) {
				doc = await CodeDocument.create({
					docId,
					content: '',
					language: 'plaintext',
					participants: userId ? [userId] : [],
				});
			}

			if (userId && !doc.participants.some((id) => String(id) === String(userId))) {
				doc.participants.push(userId);
				await doc.save();
			}

			socket.emit('doc_loaded', {
				docId,
				content: doc.content || '',
				updatedBy: username || 'System',
				participants: Array.from(new Set(
					Array.from(io.sockets.adapter.rooms.get(roomName) || [])
						.map((socketId) => io.sockets.sockets.get(socketId)?.userData?.username)
						.filter(Boolean)
				)),
			});
			emitDocPresence(roomName);
		} catch (error) {
			console.error('join_text_doc error:', error);
			socket.emit('error_message', 'Could not load collaborative document.');
		}
	});

	socket.on('doc_content_change', async (payload = {}) => {
		const rawDocId = typeof payload.docId === 'string' ? payload.docId : '';
		const docId = rawDocId.trim();
		if (!docId) return;

		const nextContent = typeof payload.content === 'string' ? payload.content : '';
		const roomName = `doc:${docId}`;

		try {
			await CodeDocument.findOneAndUpdate(
				{ docId },
				{
					$set: { content: nextContent, lastModified: new Date() },
					...(userId
						? { $addToSet: { participants: userId } }
						: {}),
				},
				{ upsert: true, new: true }
			);

			socket.to(roomName).emit('doc_updated', {
				docId,
				content: nextContent,
				updatedBy: username || 'Unknown',
			});
		} catch (error) {
			console.error('doc_content_change error:', error);
			socket.emit('error_message', 'Could not sync collaborative document.');
		}
	});

	socket.on('disconnect', () => {
		for (const roomName of socket.data.docRooms || []) {
			emitDocPresence(roomName);
		}
	});
});


// Start Server
server.listen(PORT, () => { /* ... Start logging ... */ console.log(`Server running on http://localhost:${PORT}`); console.log(`Socket.IO listening on port ${PORT}`); const uploadsDir = path.join(__dirname, 'public/uploads'); const avatarsDir = path.join(__dirname, 'public/uploads/avatars'); if (!fs.existsSync(uploadsDir)){ fs.mkdirSync(uploadsDir, { recursive: true }); } if (!fs.existsSync(avatarsDir)){ fs.mkdirSync(avatarsDir, { recursive: true }); } console.log(`Uploads directory: ${uploadsDir}`); console.log(`Avatars directory: ${avatarsDir}`); });