// src/pages/WhiteboardPage.jsx
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { io } from "socket.io-client";
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import '../styles/WhiteboardPage.css'; // Ensure this CSS file exists and is imported

// Access backend URL from Vite environment variables with a fallback
const SOCKET_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:53841';

// --- Constants ---
const DEFAULT_COLORS = [ '#000000', '#FF0000', '#00FF00', '#0000FF', '#FFFF00', '#FF00FF', '#00FFFF', '#FFA500', '#800080', '#FFFFFF', '#808080' ];
const LINE_WIDTHS = [2, 4, 6, 8, 12, 16];

// --- Component Definition ---
function WhiteboardPage() {
    const { authState, logout } = useAuth();
    const { user, token } = authState;
    const navigate = useNavigate();

    // --- Component State ---
    const [isConnected, setIsConnected] = useState(false);
    const [isDrawing, setIsDrawing] = useState(false);
    const [currentColor, setCurrentColor] = useState(DEFAULT_COLORS[0]);
    const [currentWidth, setCurrentWidth] = useState(LINE_WIDTHS[0]);

    // --- Refs ---
    const canvasRef = useRef(null);
    const contextRef = useRef(null); // Stores the 2D context
    const lastPosRef = useRef({ x: 0, y: 0 }); // Stores last drawing position
    const socketRef = useRef(null); // Stores the socket instance
    const historyBufferRef = useRef(null); // Temporarily stores history if context isn't ready

    // --- Utility and Core Logic Functions ---

    // Helper to get coordinates relative to the canvas
    const getCoords = (event) => {
        const canvas = canvasRef.current;
        if (!canvas) return { offsetX: 0, offsetY: 0 };
        const rect = canvas.getBoundingClientRect();
        let clientX, clientY;
        if (event.touches && event.touches.length > 0) { clientX = event.touches[0].clientX; clientY = event.touches[0].clientY; }
        else if (event.clientX !== undefined) { clientX = event.clientX; clientY = event.clientY; }
        else { return { offsetX: 0, offsetY: 0 }; }
        return { offsetX: clientX - rect.left, offsetY: clientY - rect.top };
    };

    // Function to clear the local canvas (memoized)
    const clearLocalCanvas = useCallback(() => {
        const canvas = canvasRef.current;
        const context = contextRef.current;
        if (!canvas || !context) return;
        context.clearRect(0, 0, canvas.width, canvas.height); // Use internal buffer size
        console.log("Local canvas cleared.");
    }, []); // No dependencies needed

    // Function to draw a single line segment (memoized)
    const drawSegment = useCallback((data) => {
        const canvas = canvasRef.current;
        const context = contextRef.current;
        if (!canvas || !context || !data) return;
        const { offsetWidth, offsetHeight } = canvas; // Use display dimensions for coordinate scaling
        if (offsetWidth === 0 || offsetHeight === 0) return;

        const originalState = { // Store current context settings
            strokeStyle: context.strokeStyle,
            lineWidth: context.lineWidth,
            lineCap: context.lineCap,
            lineJoin: context.lineJoin,
        };

        // Apply styles from the segment data
        context.strokeStyle = data.color;
        context.lineWidth = data.lineWidth;
        context.lineCap = "round";
        context.lineJoin = "round";

        // Draw the segment using de-normalized coordinates
        context.beginPath();
        context.moveTo(data.x0 * offsetWidth, data.y0 * offsetHeight);
        context.lineTo(data.x1 * offsetWidth, data.y1 * offsetHeight);
        context.stroke();
        context.closePath();

        // Restore context state to the locally selected tool settings
        context.strokeStyle = originalState.strokeStyle;
        context.lineWidth = originalState.lineWidth;
        context.lineCap = originalState.lineCap;
        context.lineJoin = originalState.lineJoin;
    }, []); // No dependencies

    // --- WebSocket Connection Logic (memoized) ---
    const connectWebSocket = useCallback(() => {
        // Ensure user/token exist, prevent multiple connections
        if (!user?.username || !token) { logout(); navigate('/login', { replace: true }); return; }
        if (socketRef.current?.connected) return;

        console.log(`Whiteboard: Attempting Socket.IO connection to ${SOCKET_URL} for ${user.username}`);
        socketRef.current = io(SOCKET_URL, { auth: { token }, reconnectionAttempts: 5, reconnectionDelay: 3000 });
        const socket = socketRef.current;

        // Setup socket event listeners
        socket.on('connect', () => { console.log("Whiteboard Socket.IO Connected:", socket.id); setIsConnected(true); });
        socket.on('disconnect', (reason) => { console.log("Whiteboard Socket.IO Disconnected:", reason); setIsConnected(false); });
        socket.on('connect_error', (error) => { console.error("Whiteboard Socket.IO Connect Error:", error); setIsConnected(false); if (error.message.includes('Auth error') || error.message.includes('Invalid token')) { logout(); navigate('/login', { replace: true }); } });
        socket.on('draw', drawSegment); // Listener for real-time drawing
        socket.on('clear_canvas', clearLocalCanvas); // Listener for clear command

        // Listener for whiteboard history
        socket.on('whiteboard_history', (history) => {
            console.log(`Received whiteboard history with ${history?.length ?? 0} commands.`);
            const context = contextRef.current;
            if (context && history && Array.isArray(history)) {
                // Context is ready, replay history now
                console.log("Replaying whiteboard history...");
                history.forEach(command => { drawSegment(command); });
                console.log("History replay complete.");
                historyBufferRef.current = null; // Clear buffer
            } else {
                 // Context not ready, buffer history
                 console.warn("Received whiteboard history, but canvas context not ready. Buffering...");
                 historyBufferRef.current = history;
            }
        });

    // Dependencies for the connectWebSocket function
    }, [user, token, logout, navigate, drawSegment, clearLocalCanvas]);

    // --- Effects ---

    // Effect for WebSocket connection management
    useEffect(() => {
        connectWebSocket(); // Connect on mount
        return () => { // Disconnect on unmount
            if (socketRef.current) {
                console.log("Whiteboard: Disconnecting Socket.IO...");
                socketRef.current.off();
                socketRef.current.disconnect();
                socketRef.current = null;
                setIsConnected(false);
            }
        };
    }, [connectWebSocket]); // Re-run if connectWebSocket reference changes

    // Effect for canvas initialization and resizing (runs once on mount)
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        // Get 2D context, hint for performance if using getImageData frequently
        const context = canvas.getContext("2d", { willReadFrequently: true });
        contextRef.current = context;

        // Resize function to adjust canvas size to its container
        const resizeCanvas = () => {
            const parent = canvas.parentElement;
            if (!parent) return; // Need parent element for dimensions
            const { width, height } = parent.getBoundingClientRect();
            const scale = window.devicePixelRatio || 1; // For High-DPI screens

            if (width > 0 && height > 0) {
                // --- Optional: Attempt to preserve drawing on resize ---
                let imageData = null;
                try {
                    if (canvas.width > 0 && canvas.height > 0) { // Check if canvas has size
                        imageData = context.getImageData(0, 0, canvas.width, canvas.height);
                    }
                } catch (e) { console.warn("Could not get image data before resize:", e.message); }
                // --- End preservation attempt ---

                // Set canvas internal buffer size & CSS display size
                canvas.width = Math.floor(width * scale);
                canvas.height = Math.floor(height * scale);
                canvas.style.width = `${width}px`;
                canvas.style.height = `${height}px`;
                // Scale context for drawing commands
                context.scale(scale, scale);
                // Reset static context properties
                context.lineCap = "round";
                context.lineJoin = "round";

                // --- Optional: Restore drawing ---
                if (imageData) {
                   try { // Draw saved image data back onto the resized/scaled canvas
                        context.putImageData(imageData, 0, 0); // Simple restore (may distort if aspect ratio changed)
                        // For more complex restoration, might need temp canvas + drawImage
                        console.log("Attempted to restore canvas content after resize.");
                   } catch(e) { console.error("Error restoring canvas content:", e); }
                }
                // --- End restore attempt ---
            }
        };

        resizeCanvas(); // Initial setup

        // Check if history was buffered and draw it now that context is ready
        if (historyBufferRef.current && context) {
            console.log("Context ready, replaying buffered history...");
            historyBufferRef.current.forEach(command => { drawSegment(command); });
            console.log("Buffered history replay complete.");
            historyBufferRef.current = null; // Clear buffer
        }

        window.addEventListener('resize', resizeCanvas); // Add resize listener
        return () => window.removeEventListener('resize', resizeCanvas); // Cleanup listener

    }, [drawSegment]); // Add drawSegment as dependency because it's used in history replay check

    // Effect to update drawing context style when tool changes
    useEffect(() => {
        const context = contextRef.current;
        if (context) {
            context.strokeStyle = currentColor;
            context.lineWidth = currentWidth;
        }
    }, [currentColor, currentWidth]); // Run when selected color/width changes


    // --- Drawing Event Handlers ---

    const startDrawing = useCallback((event) => {
        const context = contextRef.current;
        if (!context || !isConnected) return; // Only draw if context ready and connected
        const { offsetX, offsetY } = getCoords(event);
        context.beginPath(); // Begin a new path segment
        context.moveTo(offsetX, offsetY); // Move to the starting point
        setIsDrawing(true); // Set drawing flag
        lastPosRef.current = { x: offsetX, y: offsetY }; // Record start position
        event.preventDefault();
    }, [isConnected, currentColor, currentWidth]); // Include dependencies

    const stopDrawing = useCallback(() => {
        if (!isDrawing || !contextRef.current) return;
        // contextRef.current.closePath(); // Optional: close path explicitly if needed
        setIsDrawing(false); // Clear drawing flag
    }, [isDrawing]); // Depend on drawing state

    const draw = useCallback((event) => {
        if (!isDrawing || !contextRef.current || !socketRef.current?.connected) return;
        const canvas = canvasRef.current;
        const context = contextRef.current;
        const { offsetX, offsetY } = getCoords(event);

        // Apply current tool settings to context for local drawing
        context.strokeStyle = currentColor;
        context.lineWidth = currentWidth;

        // Draw line segment locally
        context.lineTo(offsetX, offsetY);
        context.stroke(); // Render the segment immediately

        // Prepare normalized data for broadcasting
        const { offsetWidth, offsetHeight } = canvas;
        if (offsetWidth > 0 && offsetHeight > 0) { // Avoid division by zero
            const segmentData = {
                x0: lastPosRef.current.x / offsetWidth, // Normalize start X
                y0: lastPosRef.current.y / offsetHeight, // Normalize start Y
                x1: offsetX / offsetWidth, // Normalize end X
                y1: offsetY / offsetHeight, // Normalize end Y
                color: currentColor, // Include current tool settings
                lineWidth: currentWidth,
            };
            // Emit the drawing command via WebSocket
            socketRef.current.emit('draw', segmentData);
        }

        // Update the last position for the next segment calculation
        lastPosRef.current = { x: offsetX, y: offsetY };

        // Begin a new path segment immediately after stroking
        // Improves perceived smoothness, especially with lower broadcast frequency
        context.beginPath();
        context.moveTo(offsetX, offsetY);

        event.preventDefault();
    }, [isDrawing, currentColor, currentWidth]); // Include dependencies


    // --- Toolbar Action Handlers ---
    const handleColorChange = (color) => { setCurrentColor(color); };
    const handleWidthChange = (width) => { setCurrentWidth(width); };
    const handleClearCanvas = () => { if (socketRef.current?.connected) { clearLocalCanvas(); socketRef.current.emit('clear_canvas'); } else { console.warn("Cannot broadcast clear: Socket disconnected."); clearLocalCanvas(); } };
    const handleExportCanvas = async (format = 'png') => { const canvas = canvasRef.current; const context = contextRef.current; if (!canvas || !context) return; try { const offscreenCanvas = document.createElement('canvas'); offscreenCanvas.width = canvas.width; offscreenCanvas.height = canvas.height; const offscreenContext = offscreenCanvas.getContext('2d'); offscreenContext.fillStyle = '#ffffff'; offscreenContext.fillRect(0, 0, offscreenCanvas.width, offscreenCanvas.height); offscreenContext.drawImage(canvas, 0, 0); const mimeType = format === 'jpeg' ? 'image/jpeg' : 'image/png'; const dataUrl = offscreenCanvas.toDataURL(mimeType, format === 'jpeg' ? 0.9 : 1.0); const link = document.createElement('a'); link.href = dataUrl; link.download = `whiteboard_export_${Date.now()}.${format}`; document.body.appendChild(link); link.click(); document.body.removeChild(link); } catch (error) { console.error(`Export failed (${format}):`, error); } };


    // --- Render Component JSX ---
    return (
        <div className="whiteboard-page-container">
            {/* Toolbar */}
            <div className="whiteboard-toolbar">
                {/* Color Palette */}
                <div className="toolbar-section colors">
                    <label htmlFor="color-picker-input-id">Color:</label>
                    {DEFAULT_COLORS.map(color => ( <button key={color} className={`color-swatch ${currentColor === color ? 'active' : ''}`} style={{ backgroundColor: color }} onClick={() => handleColorChange(color)} aria-label={`Select color ${color}`} title={color} /> ))}
                    <input id="color-picker-input-id" type="color" value={currentColor} onChange={(e) => handleColorChange(e.target.value)} className="color-picker-input" title="Custom Color" />
                </div>
                {/* Line Width */}
                <div className="toolbar-section line-widths">
                    <label>Width:</label>
                    {LINE_WIDTHS.map(width => ( <button key={width} className={`width-button ${currentWidth === width ? 'active' : ''}`} onClick={() => handleWidthChange(width)} aria-label={`Set line width to ${width}px`} title={`Width: ${width}px`} > <span className="width-indicator" style={{ height: `${Math.min(width, 16)}px` }}></span> </button> ))}
                 </div>
                 {/* Actions & Status */}
                 <div className="toolbar-section actions">
                      <button onClick={handleClearCanvas} className="action-button clear" disabled={!isConnected} title="Clear canvas for everyone">Clear All</button>
                      <button onClick={() => handleExportCanvas('png')} className="action-button export-png" title="Save as PNG">Export PNG</button>
                      <button onClick={() => handleExportCanvas('jpeg')} className="action-button export-jpg" title="Save as JPG">Export JPG</button>
                      <span className={`connection-status ${isConnected ? 'connected' : 'disconnected'}`} title={isConnected ? 'Connected' : 'Disconnected'}> {isConnected ? '● Connected' : '○ Disconnected'} </span>
                 </div>
            </div>

            {/* Canvas Area */}
            <div className="whiteboard-canvas-area">
                 <canvas
                    ref={canvasRef}
                    className="whiteboard-canvas"
                    // Attach drawing event handlers
                    onMouseDown={startDrawing}
                    onMouseMove={draw}
                    onMouseUp={stopDrawing}
                    onMouseLeave={stopDrawing} // Stop if mouse leaves canvas
                    onTouchStart={startDrawing}
                    onTouchMove={draw}
                    onTouchEnd={stopDrawing}
                    onTouchCancel={stopDrawing} // Stop if touch is interrupted
                 />
            </div>
        </div>
    );
}

export default WhiteboardPage; // Ensure default export