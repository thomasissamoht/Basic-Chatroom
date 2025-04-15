// server/models/Task.js
import mongoose from 'mongoose';

const taskSchema = new mongoose.Schema(
    {
        text: {
            type: String,
            required: [true, 'Task text cannot be empty.'], // Add validation message
            trim: true,
        },
        isCompleted: {
            type: Boolean,
            default: false, // Tasks start as incomplete
        },
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User', // Reference to the User who created the task
            required: true,
        },
        // Add timestamps managed by Mongoose
    },
    {
        timestamps: true, // Adds createdAt and updatedAt fields automatically
    }
);

// Optional: Index for faster querying if needed later
// taskSchema.index({ createdAt: 1 });

const Task = mongoose.model('Task', taskSchema);

export default Task;