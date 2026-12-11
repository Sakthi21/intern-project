const dotenv = require('dotenv');
dotenv.config();

const http = require('http');
const connectDB = require('./config/db');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoose = require('mongoose');
const { connectRedis, getRedisStatus } = require('./config/redis');
const { initSocket } = require('./config/socket');
const { apiLimiter } = require('./middleware/rateLimitMiddleware');
const authRoutes = require('./routes/authRoutes');
const orderRoutes = require('./routes/orderRoutes');
const supportRoutes = require('./routes/supportRoutes');
const adminRoutes = require('./routes/adminRoutes');
const faqRoutes = require('./routes/faqRoutes');
const aiRoutes = require('./routes/aiRoutes');
const messageRoutes = require('./routes/messageRoutes');

const app = express();

// Security and parsing middleware
app.use(helmet());
app.use(
    cors({
        origin: process.env.CLIENT_URL || 'http://localhost:5173',
        credentials: true,
    })
);
app.use(express.json());
app.use('/api', apiLimiter);

// Basic root route
app.get('/', (req, res) => {
    res.send('ShopEase Backend is Running!');
});

// Test endpoint
app.get('/api/test', (req, res) => {
    res.json({
        message: 'Backend API is Working Successfully',
    });
});

// Health check endpoint (includes MongoDB and Redis connection state)
app.get('/api/health', (req, res) => {
    const dbStates = {
        0: 'disconnected',
        1: 'connected',
        2: 'connecting',
        3: 'disconnecting',
    };

    const readyState = mongoose.connection.readyState;

    res.status(readyState === 1 ? 200 : 503).json({
        status: readyState === 1 ? 'ok' : 'degraded',
        database: {
            state: dbStates[readyState] || 'unknown',
            name: mongoose.connection.name || 'shopease_db',
        },
        redis: {
            state: getRedisStatus(),
        },
        timestamp: new Date().toISOString(),
    });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/support', supportRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/faqs', faqRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/messages', messageRoutes);

// 404 handler for unknown routes
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: `Route not found: ${req.method} ${req.originalUrl}`,
    });
});

// Global error handler
app.use((err, req, res, next) => {
    let statusCode = err.statusCode || 500;
    let message = err.message || 'Internal Server Error';

    if (err.name === 'ValidationError') {
        statusCode = 400;
        message = Object.values(err.errors)
            .map((item) => item.message)
            .join(', ');
    } else if (err.code === 11000) {
        statusCode = 409;
        const field = Object.keys(err.keyValue || {})[0] || 'field';
        message = `Duplicate value for ${field}`;
    } else if (err.name === 'CastError') {
        statusCode = 400;
        message = `Invalid ${err.path}: ${err.value}`;
    }

    if (statusCode >= 500) {
        console.error('Unhandled Error:', err.message);
    }

    res.status(statusCode).json({
        success: false,
        message,
    });
});

const PORT = process.env.PORT || 5000;

const startServer = async () => {
    await connectDB();
    await connectRedis();

    const httpServer = http.createServer(app);
    const io = initSocket(httpServer);
    app.set('io', io);

    httpServer.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
    });
};

// Start the server only when executed directly (keeps app importable for Jest/Supertest)
if (require.main === module) {
    startServer();
}

module.exports = app;
