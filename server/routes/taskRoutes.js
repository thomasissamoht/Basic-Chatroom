// server/routes/taskRoutes.js
import express from 'express';
import Task from '../models/Task.js'; // Import the Task model
import { protectRoute } from '../middleware/authMiddleware.js'; // Import the auth middleware (we'll create this next)

const router = express.Router();

// --- Middleware to attach io instance to request ---
// This allows route handlers to access io for emitting events
// It will be added in server.js before mounting the routes
const attachIo = (io) => (req, res, next) => {
    req.io = io; // Attach io instance to the request object
    next();
};


// --- GET /api/tasks - Fetch all tasks ---
router.get('/', protectRoute, async (req, res) => {
    try {
        const tasks = await Task.find()
            .populate('createdBy', 'username') // Populate username from the User model
            .sort({ createdAt: 'asc' }); // Sort by creation date (oldest first)

        res.status(200).json(tasks);
    } catch (error) {
        console.error('Error fetching tasks:', error);
        res.status(500).json({ message: 'Server error fetching tasks.' });
    }
});

// --- POST /api/tasks - Create a new task ---
router.post('/', protectRoute, async (req, res) => {
    const { text } = req.body;
    const userId = req.user.userId; // Get user ID from protectRoute middleware

    if (!text || text.trim() === '') {
        return res.status(400).json({ message: 'Task text cannot be empty.' });
    }

    try {
        const newTask = new Task({
            text: text.trim(),
            createdBy: userId,
            isCompleted: false,
        });
        await newTask.save();

        // Populate createdBy field for the response and broadcast
        const populatedTask = await Task.findById(newTask._id).populate('createdBy', 'username');

        // Emit event to all connected clients
        req.io.emit('task_created', populatedTask);
        console.log('Emitted task_created:', populatedTask._id);

        res.status(201).json(populatedTask);
    } catch (error) {
        console.error('Error creating task:', error);
        // Handle potential validation errors from Mongoose
        if (error.name === 'ValidationError') {
             return res.status(400).json({ message: error.message });
        }
        res.status(500).json({ message: 'Server error creating task.' });
    }
});

// --- PUT /api/tasks/:taskId/toggle - Toggle task completion ---
// Using a specific /toggle endpoint is often clearer than overloading PUT
router.put('/:taskId/toggle', protectRoute, async (req, res) => {
    const { taskId } = req.params;

    try {
        const task = await Task.findById(taskId);

        if (!task) {
            return res.status(404).json({ message: 'Task not found.' });
        }

        // Optional: Add authorization check here if needed (e.g., only creator can toggle)
        // if (task.createdBy.toString() !== req.user.userId) {
        //     return res.status(403).json({ message: 'Not authorized to update this task.' });
        // }

        task.isCompleted = !task.isCompleted; // Toggle the status
        await task.save();

        // Populate createdBy field for the response and broadcast
        const populatedTask = await Task.findById(task._id).populate('createdBy', 'username');

        // Emit event to all connected clients
        req.io.emit('task_updated', populatedTask);
        console.log('Emitted task_updated:', populatedTask._id);


        res.status(200).json(populatedTask);
    } catch (error) {
        console.error('Error toggling task:', error);
        res.status(500).json({ message: 'Server error toggling task status.' });
    }
});

// --- DELETE /api/tasks/:taskId - Delete a task ---
router.delete('/:taskId', protectRoute, async (req, res) => {
    const { taskId } = req.params;

    try {
        const task = await Task.findById(taskId);

        if (!task) {
            return res.status(404).json({ message: 'Task not found.' });
        }

        // Optional: Add authorization check here if needed
        // if (task.createdBy.toString() !== req.user.userId) {
        //     return res.status(403).json({ message: 'Not authorized to delete this task.' });
        // }

        const deletedTask = await Task.findByIdAndDelete(taskId);

        if (!deletedTask) { // Should not happen if found above, but double-check
             return res.status(404).json({ message: 'Task not found during deletion.' });
        }

        // Emit event to all connected clients with the ID of the deleted task
        req.io.emit('task_deleted', { taskId: deletedTask._id });
        console.log('Emitted task_deleted:', deletedTask._id);


        res.status(200).json({ message: 'Task deleted successfully.' }); // Send success message
        // Or use status 204 (No Content) which doesn't require a body:
        // res.status(204).send();

    } catch (error) {
        console.error('Error deleting task:', error);
        res.status(500).json({ message: 'Server error deleting task.' });
    }
});


// Export the router and the middleware function factory
export { router as taskRoutes, attachIo };