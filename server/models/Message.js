// server/models/Message.js
import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema({
    sender: {
        // Reference to the User model
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    message: { // Text content, not required if it's a file message
        type: String,
        required: function() { return this.type === 'text'; }, // Required only for text type
        trim: true
    },
    type: { // Type of message
        type: String,
        enum: ['text', 'image', 'video', 'audio', 'file'], // Allowed types
        default: 'text',
        required: true
    },
    url: { // URL for multimedia content
       type: String,
       required: function() { return this.type !== 'text'; } // Required if not text
    },
    fileType: { // MIME type (e.g., 'image/jpeg', 'video/mp4')
        type: String,
        required: function() { return this.type !== 'text'; } // Required if not text
    },
    originalName: { // Original filename from upload
        type: String,
        required: function() { return this.type !== 'text'; } // Required if not text
    },
    sent_time: {
        type: Date,
        default: Date.now
    },
    // room: { // Add later for multi-room support
    //     type: String,
    //     default: 'general',
    //     required: true
    // },
});

// Index for faster history retrieval
messageSchema.index({ sent_time: 1 });
// messageSchema.index({ room: 1, sent_time: 1 }); // If using rooms

const Message = mongoose.model('Message', messageSchema);

export default Message;