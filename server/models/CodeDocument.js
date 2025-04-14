// server/models/CodeDocument.js
import mongoose from 'mongoose';

const codeDocumentSchema = new mongoose.Schema({
    // Identifier for the collaboration session/document.
    // Could be linked to a chat room ID or a unique ID generated for the session.
    // For simplicity, let's use a unique identifier field for now.
    docId: {
        type: String,
        required: true,
        unique: true,
        index: true // Index for faster lookups
    },
    // The actual code content
    content: {
        type: String,
        default: '' // Start with empty content
    },
    // Language of the code (for syntax highlighting hint on frontend)
    language: {
        type: String,
        default: 'plaintext',
        trim: true,
        lowercase: true
    },
    // Track participants (optional, but useful) - Store user IDs
    participants: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }],
    // Timestamps
    createdAt: {
        type: Date,
        default: Date.now
    },
    lastModified: {
        type: Date,
        default: Date.now
    }
});

// Update lastModified timestamp automatically before saving
codeDocumentSchema.pre('save', function(next) {
  this.lastModified = Date.now();
  next();
});


const CodeDocument = mongoose.model('CodeDocument', codeDocumentSchema);

export default CodeDocument;