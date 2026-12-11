const SupportRequest = require('../models/SupportRequest');
const Message = require('../models/Message');

/**
 * Helper to check if a user is allowed to access a support request's chat.
 * Customers may access only their own support requests; AGENT and ADMIN may access all.
 */
const verifyChatAccess = async (supportRequestId, user) => {
    const supportRequest = await SupportRequest.findById(supportRequestId);
    if (!supportRequest) {
        return { allowed: false, status: 404, message: 'Support request not found' };
    }

    if (
        user.role === 'CUSTOMER' &&
        supportRequest.customerId.toString() !== user._id.toString()
    ) {
        return {
            allowed: false,
            status: 403,
            message: 'Forbidden: you do not have access to this conversation',
        };
    }

    return { allowed: true, supportRequest };
};

/**
 * GET /api/messages/:supportRequestId
 * Loads chat history for a support request.
 */
const getMessagesByRequest = async (req, res, next) => {
    try {
        const { supportRequestId } = req.params;
        const access = await verifyChatAccess(supportRequestId, req.user);

        if (!access.allowed) {
            return res.status(access.status).json({
                success: false,
                message: access.message,
            });
        }

        const messages = await Message.find({ supportRequestId })
            .populate('senderId', 'name email role')
            .sort({ createdAt: 1 });

        return res.status(200).json({
            success: true,
            count: messages.length,
            messages,
        });
    } catch (error) {
        next(error);
    }
};

/**
 * POST /api/messages/:supportRequestId
 * Saves a chat message to MongoDB and broadcasts it over Socket.IO if connected.
 */
const sendMessage = async (req, res, next) => {
    try {
        const { supportRequestId } = req.params;
        const { message } = req.body;

        const access = await verifyChatAccess(supportRequestId, req.user);
        if (!access.allowed) {
            return res.status(access.status).json({
                success: false,
                message: access.message,
            });
        }

        const created = await Message.create({
            supportRequestId,
            senderId: req.user._id,
            message: message.trim(),
        });

        const populated = await Message.findById(created._id).populate(
            'senderId',
            'name email role'
        );

        const payload = populated || created;
        const io = req.app.get('io');
        if (io) {
            io.to(`request:${supportRequestId}`).emit('receive_message', payload);
        }

        return res.status(201).json({
            success: true,
            messageData: payload,
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    verifyChatAccess,
    getMessagesByRequest,
    sendMessage,
};
