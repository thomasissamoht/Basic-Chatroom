// src/components/AddTaskForm.jsx
import React, { useState } from 'react';
import '../styles/TodoList.css'; // Shared CSS file

function AddTaskForm({ onAddTask, isLoading }) {
    const [taskText, setTaskText] = useState('');

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!taskText.trim()) return; // Prevent empty tasks
        onAddTask(taskText); // Call parent handler
        setTaskText(''); // Clear input
    };

    return (
        <form onSubmit={handleSubmit} className="add-task-form">
            <input
                type="text"
                value={taskText}
                onChange={(e) => setTaskText(e.target.value)}
                placeholder="Add a new task..."
                className="add-task-input"
                disabled={isLoading} // Disable while parent is loading/submitting
                maxLength={150} // Optional: limit task length
            />
            <button
                type="submit"
                className="add-task-button"
                disabled={isLoading || !taskText.trim()} // Disable if loading or empty
            >
                Add
            </button>
        </form>
    );
}

export default AddTaskForm;