// src/components/TodoList.jsx
import React from 'react';
import { useAuth } from '../context/AuthContext'; // To check if user created the task
import '../styles/TodoList.css'; // Shared CSS file

function TodoList({ tasks, onToggleTask, onDeleteTask, isLoading }) {
    const { authState } = useAuth();
    const currentUsername = authState.user?.username; // Get current logged-in username

    if (isLoading) {
        return <div className="todo-list loading">Loading tasks...</div>;
    }

    return (
        <div className="todo-list">
            <h3>Shared To-Do List</h3>
            {tasks.length === 0 ? (
                <p className="no-tasks-message">No tasks yet. Add one below!</p>
            ) : (
                <ul className="task-items">
                    {tasks.map(task => (
                        <li key={task._id} className={`task-item ${task.isCompleted ? 'completed' : ''}`}>
                            <input
                                type="checkbox"
                                checked={task.isCompleted}
                                onChange={() => onToggleTask(task._id)} // Pass ID to handler
                                className="task-checkbox"
                                id={`task-${task._id}`} // Unique ID for label association
                            />
                            <label htmlFor={`task-${task._id}`} className="task-text">
                                {task.text}
                            </label>
                            <span className="task-creator">
                                (by {task.createdBy?.username || 'Unknown'})
                            </span>
                            {/* Show delete button only if task was created by current user */}
                            {currentUsername === task.createdBy?.username && (
                                <button
                                    onClick={() => onDeleteTask(task._id)} // Pass ID to handler
                                    className="delete-task-button"
                                    title="Delete task"
                                >
                                    × {/* Simple 'X' delete symbol */}
                                </button>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

export default TodoList;