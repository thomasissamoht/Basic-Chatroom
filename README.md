# Basic Chatroom

A full-stack real-time chat and collaboration app built with React and Node.js. Users can chat, share files, and work together in live collaborative documents.

![Chat and collaboration interface](docs/screenshots/collaboration-board-and-chat.png)

## What it does

- Register and sign in with JWT-based authentication
- Send real-time messages and code snippets, with chat history and online-user presence
- Share image, video, and audio files in chat
- Create collaborative documents with live content updates and participant presence
- Manage a profile and avatar

## Why I built it

The project explores how to bring real-time messaging, user sessions, and shared editing together in one full-stack application.

## Tech stack

- **Frontend:** React, Vite, React Router, Socket.IO client
- **Backend:** Node.js, Express, Socket.IO
- **Data and authentication:** MongoDB, Mongoose, JWT, bcrypt
- **Uploads:** Multer

## Run locally

You’ll need Node.js and a MongoDB instance reachable from your machine.

1. Start the backend from the repository root:

   ```bash
   cd server
   npm install
   ```

   Create `server/.env` with your MongoDB connection string and a private JWT secret:

   ```dotenv
   MONGO_URI=mongodb://127.0.0.1:27017/basic-chatroom
   JWT_SECRET=replace-with-a-long-random-secret
   PORT=53841
   ```

   Then start the server:

   ```bash
   node server.js
   ```

2. In a second terminal, start the frontend from the repository root:

   ```bash
   cd frontend
   npm install
   npm run dev
   ```

3. Open the local URL printed by Vite (usually `http://localhost:5173`). The frontend expects the backend at `http://localhost:53841` by default.

## Notes

This setup is for local development and demos. Review the app’s deployment configuration, CORS policy, and file-storage approach before exposing it to the internet. Keep `.env` values private.