const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Serve static files from public folder
app.use(express.static(path.join(__dirname, 'public')));

// Store connected peers
let streamer = null;
let viewer = null;

io.on('connection', (socket) => {
  console.log(`[+] Client connected: ${socket.id}`);

  // Handle role registration
  socket.on('register', (role) => {
    if (role === 'streamer') {
      // If there was an old streamer, notify them
      if (streamer && streamer.id !== socket.id) {
        streamer.emit('replaced', 'Another streamer connected');
        streamer.disconnect();
      }
      streamer = socket;
      socket.role = 'streamer';
      console.log(`[STREAMER] Registered: ${socket.id}`);
      
      // If viewer is waiting, notify streamer to start
      if (viewer) {
        console.log('[SIGNAL] Viewer is waiting, notifying streamer');
        socket.emit('viewer-ready');
      }
    } else if (role === 'viewer') {
      // If there was an old viewer, notify them
      if (viewer && viewer.id !== socket.id) {
        viewer.emit('replaced', 'Another viewer connected');
        viewer.disconnect();
      }
      viewer = socket;
      socket.role = 'viewer';
      console.log(`[VIEWER] Registered: ${socket.id}`);
      
      // If streamer is ready, notify them
      if (streamer) {
        console.log('[SIGNAL] Streamer is ready, notifying them about viewer');
        streamer.emit('viewer-ready');
      }
    }
  });

  // Handle WebRTC signaling: Offer
  socket.on('offer', (offer) => {
    console.log(`[OFFER] From ${socket.id}`);
    if (viewer) {
      viewer.emit('offer', offer);
    }
  });

  // Handle WebRTC signaling: Answer
  socket.on('answer', (answer) => {
    console.log(`[ANSWER] From ${socket.id}`);
    if (streamer) {
      streamer.emit('answer', answer);
    }
  });

  // Handle WebRTC signaling: ICE Candidate
  socket.on('ice-candidate', (candidate) => {
    console.log(`[ICE] From ${socket.id}`);
    if (socket.role === 'streamer' && viewer) {
      viewer.emit('ice-candidate', candidate);
    } else if (socket.role === 'viewer' && streamer) {
      streamer.emit('ice-candidate', candidate);
    }
  });

  // Handle disconnection
  socket.on('disconnect', () => {
    console.log(`[-] Client disconnected: ${socket.id}`);
    
    if (streamer && streamer.id === socket.id) {
      streamer = null;
      console.log('[STREAMER] Disconnected');
      if (viewer) {
        viewer.emit('streamer-disconnected');
      }
    }
    
    if (viewer && viewer.id === socket.id) {
      viewer = null;
      console.log('[VIEWER] Disconnected');
      if (streamer) {
        streamer.emit('viewer-disconnected');
      }
    }
  });

  // Handle restart request
  socket.on('restart', () => {
    console.log(`[RESTART] Requested by ${socket.id}`);
    if (socket.role === 'streamer' && viewer) {
      socket.emit('viewer-ready');
    } else if (socket.role === 'viewer' && streamer) {
      streamer.emit('viewer-ready');
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📺 P2P Streaming Service Ready`);
});
