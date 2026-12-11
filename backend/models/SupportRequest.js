const mongoose = require('mongoose');

const supportRequestSchema = new mongoose.Schema(
    {
        customerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: [true, 'Customer ID is required'],
            index: true,
        },
        orderId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Order',
            default: null,
        },
        requestType: {
            type: String,
            enum: {
                values: ['RETURN', 'ISSUE'],
                message: 'Request type must be RETURN or ISSUE',
            },
            required: [true, 'Request type is required'],
        },
        issueCategory: {
            type: String,
            enum: {
                values: ['DELIVERY', 'PAYMENT', 'PRODUCT', 'RETURN', 'OTHER'],
                message: 'Invalid issue category',
            },
            required: [true, 'Issue category is required'],
        },
        reason: {
            type: String,
            required: [true, 'Reason is required'],
            trim: true,
            minlength: [3, 'Reason must be at least 3 characters'],
            maxlength: [200, 'Reason cannot exceed 200 characters'],
        },
        description: {
            type: String,
            required: [true, 'Description is required'],
            trim: true,
            minlength: [5, 'Description must be at least 5 characters'],
            maxlength: [2000, 'Description cannot exceed 2000 characters'],
        },
        status: {
            type: String,
            enum: {
                values: ['PENDING', 'IN_PROGRESS', 'APPROVED', 'REJECTED', 'RESOLVED'],
                message: 'Invalid support request status',
            },
            default: 'PENDING',
            index: true,
        },
        assignedAgent: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null,
        },
    },
    {
        timestamps: true,
    }
);

module.exports = mongoose.model('SupportRequest', supportRequestSchema);
