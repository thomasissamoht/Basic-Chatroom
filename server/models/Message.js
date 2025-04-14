// server/models/Message.js
import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema({
    sender: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    // Stores text content ONLY (or null for file types)
    message: {
        type: String,
        // Required only if type is 'text'
        required: function() { return this.type === 'text'; },
        trim: true // Trim whitespace for regular text messages
    },
    // Type of message: text or file types
    type: {
        type: String,
        enum: ['text', 'image', 'video', 'audio', 'file'], // REMOVED 'code'
        default: 'text',
        required: true
    },
    // REMOVED language field
    // language: { ... }

    // Fields for multimedia (unchanged)
    url: {
       type: String,
       required: function() { return this.type !== 'text'; }
    },
    fileType: {
        type: String,
        required: function() { return this.type !== 'text'; }
    },
    originalName: {
        type: String,
        required: function() { return this.type !== 'text'; }
    },
    // Timestamp
    sent_time: {
        type: Date,
        default: Date.now
    },
});

messageSchema.index({ sent_time: 1 });
const Message = mongoose.model('Message', messageSchema);
export default Message;