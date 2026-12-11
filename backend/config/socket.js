const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Message = require('../models/Message');
const { verifyChatAccess } = require('../controllers/messageController');

/**
 * Initializes Socket.IO with JWT authentication and support-request room messaging.
 */
const initSocket = (httpServer) => {
    const io = new Server(httpServer, {
        cors: {
            origin: process.env.CLIENT_URL || 'http://localhost:5173',
            methods: ['GET', 'POST'],
            credentials: true,
        },
    });

    // Authenticate every Socket.IO connection using JWT
    io.use(async (socket, next) => {
        try {
            const authToken =
                socket.handshake.auth?.token ||
                (socket.handshake.headers?.authorization?.startsWith('Bearer ')
                    ? socket.handshake.headers.authorization.split(' ')[1]
                    : null);

            if (!authToken) {
                return next(new Error('Authentication error: token required'));
            }

            if (!process.env.JWT_SECRET) {
                return next(new Error('Server JWT_SECRET not configured'));
            }

            const decoded = jwt.verify(authToken, process.env.JWT_SECRET);
            const user = await User.findById(decoded.id).select('-password');

            if (!user) {
                return next(new Error('Authentication error: user not found'));
            }

            socket.user = user;
            next();
        } catch (error) {
            next(new Error('Authentication error: invalid or expired token'));
        }
    });

    io.on('connection', (socket) => {
        socket.on('join_request', async (supportRequestId, callback) => {
            try {
                const access = await verifyChatAccess(supportRequestId, socket.user);
                if (!access.allowed) {
                    if (typeof callback === 'function') {
                        callback({ success: false, message: access.message });
                    }
                    return;
                }

                const room = `request:${supportRequestId}`;
                await socket.join(room);
                socket.emit('joined_request', { supportRequestId });

                if (typeof callback === 'function') {
                    callback({ success: true, supportRequestId });
                }
            } catch (error) {
                if (typeof callback === 'function') {
                    callback({ success: false, message: 'Failed to join chat room' });
                }
            }
        });

        socket.on('leave_request', async (supportRequestId) => {
            if (supportRequestId) {
                await socket.leave(`request:${supportRequestId}`);
            }
        });

        socket.on('send_message', async ({ supportRequestId, message }, callback) => {
            try {
                if (!supportRequestId || !message || !message.trim()) {
                    if (typeof callback === 'function') {
                        callback({ success: false, message: 'Support request ID and message are required' });
                    }
                    return;
                }

                const access = await verifyChatAccess(supportRequestId, socket.user);
                if (!access.allowed) {
                    if (typeof callback === 'function') {
                        callback({ success: false, message: access.message });
                    }
                    return;
                }

                const created = await Message.create({
                    supportRequestId,
                    senderId: socket.user._id,
                    message: message.trim(),
                });

                const populated = await Message.findById(created._id).populate(
                    'senderId',
                    'name email role'
                );

                const payload = populated || created;
                io.to(`request:${supportRequestId}`).emit('receive_message', payload);

                if (typeof callback === 'function') {
                    callback({ success: true, messageData: payload });
                }
            } catch (error) {
                if (typeof callback === 'function') {
                    callback({ success: false, message: 'Failed to send message' });
                }
            }
        });
    });

    return io;
};

module.exports = { initSocket };
