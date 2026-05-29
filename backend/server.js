require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const db = require('./config/db'); // Loads and seeds database automatically

const app = express();
const PORT = process.env.PORT || 5000;

// Enable CORS with full credentials support
app.use(cors({
  origin: '*',
  credentials: true
}));

// Body parsers
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Request logging middleware
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} request to ${req.url}`);
  next();
});

// Mock notification list cleaner / dismisser endpoint
app.put('/api/notifications/read-all', require('./middleware/auth').authenticateJWT, (req, res) => {
  db.update('notifications', n => n.userId === req.user.userId, { read: true });
  res.json({ success: true, message: 'All notifications marked as read.' });
});

// Import route modules
const authRoutes = require('./routes/auth');
const leadRoutes = require('./routes/leads');
const callRoutes = require('./routes/calls');
const analyticsRoutes = require('./routes/analytics');

// Mount routes
app.use('/api/auth', authRoutes);
app.use('/api/leads', leadRoutes);
app.use('/api/calls', callRoutes);
app.use('/api/analytics', analyticsRoutes);

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    dbMode: process.env.DATABASE_MODE || 'local',
    version: '1.0.0'
  });
});

// Centralized error handling middleware
app.use((err, req, res, next) => {
  console.error('Unhandled Server Error:', err.stack);
  res.status(500).json({
    success: false,
    message: 'An internal server error occurred.',
    error: process.env.NODE_ENV === 'development' ? err.message : {}
  });
});

// Start the Express server
app.listen(PORT, () => {
  console.log(`===================================================`);
  console.log(`   CALLFLOW CRM BACKEND RUNNING ON PORT ${PORT}`);
  console.log(`   DATABASE MODE: ${process.env.DATABASE_MODE || 'local'}`);
  console.log(`   HEALTH CHECK: http://localhost:${PORT}/health`);
  console.log(`===================================================`);
});
