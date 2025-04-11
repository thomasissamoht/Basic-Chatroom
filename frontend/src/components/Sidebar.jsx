import React from 'react';
import '../styles/Sidebar.css'; // Assuming styles are in src/styles

function Sidebar({ users }) { // Receive users as a prop
  return (
    <div className="sidebar">
      <h3>Active Users</h3>
      <ul>
        {/* Map over the users array to display each username */}
        {users.length > 0 ? (
          users.map((user, index) => (
            <li key={index}>{user}</li> // Use index as key for simplicity here
          ))
        ) : (
          <li>No users online</li> // Placeholder if no users
        )}
      </ul>
    </div>
  );
}

export default Sidebar;