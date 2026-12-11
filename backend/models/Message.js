const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema(
    {
        supportRequestId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'SupportRequest',
            required: [true, 'Support request ID is required'],
            index: true,
        },
        senderId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: [true, 'Sender ID is required'],
        },
        message: {
            type: String,
            required: [true, 'Message text is required'],
            trim: true,
            minlength: [1, 'Message cannot be empty'],
            maxlength: [2000, 'Message cannot exceed 2000 characters'],
        },
        createdAt: {
            type: Date,
            default: Date.now,
        },
    },
    {
        timestamps: { createdAt: true, updatedAt: false },
    }
);

module.exports = mongoose.model('Message', messageSchema);
