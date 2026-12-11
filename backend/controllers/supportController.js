const mongoose = require('mongoose');
const Order = require('../models/Order');
const SupportRequest = require('../models/SupportRequest');

/**
 * Helper to resolve an order by MongoDB _id or orderId code (e.g. ORD1001).
 */
const findOrderByIdentifier = async (identifier) => {
    if (!identifier) return null;
    const str = String(identifier).trim();
    if (mongoose.Types.ObjectId.isValid(str)) {
        return Order.findById(str);
    }
    return Order.findOne({ orderId: str.toUpperCase() });
};

/**
 * POST /api/support
 * Creates a RETURN or ISSUE support request for a customer.
 * Strictly verifies order ownership whenever an orderId is supplied or required.
 */
const createSupportRequest = async (req, res, next) => {
    try {
        const { orderId, requestType, issueCategory, reason, description } = req.body;

        if (requestType === 'RETURN' && !orderId) {
            return res.status(400).json({
                success: false,
                message: 'Order ID is required for a product return request',
            });
        }

        let linkedOrder = null;
        if (orderId) {
            linkedOrder = await findOrderByIdentifier(orderId);
            if (!linkedOrder) {
                return res.status(404).json({
                    success: false,
                    message: 'Referenced order not found',
                });
            }

            if (linkedOrder.customerId.toString() !== req.user._id.toString()) {
                return res.status(403).json({
                    success: false,
                    message: 'Forbidden: you can only submit requests for your own orders',
                });
            }
        }

        const supportRequest = await SupportRequest.create({
            customerId: req.user._id,
            orderId: linkedOrder ? linkedOrder._id : null,
            requestType,
            issueCategory: requestType === 'RETURN' ? 'RETURN' : issueCategory,
            reason: reason.trim(),
            description: description.trim(),
            status: 'PENDING',
        });

        if (requestType === 'RETURN' && linkedOrder && linkedOrder.orderStatus !== 'RETURNED') {
            linkedOrder.orderStatus = 'RETURN_REQUESTED';
            await linkedOrder.save();
        }

        const populated = await SupportRequest.findById(supportRequest._id)
            .populate('orderId', 'orderId products totalAmount orderStatus')
            .populate('customerId', 'name email');

        return res.status(201).json({
            success: true,
            message: 'Support request submitted successfully',
            supportRequest: populated || supportRequest,
        });
    } catch (error) {
        next(error);
    }
};

/**
 * GET /api/support/my
 * Lists all support requests created by the logged-in customer.
 */
const getMySupportRequests = async (req, res, next) => {
    try {
        const requests = await SupportRequest.find({ customerId: req.user._id })
            .populate('orderId', 'orderId products totalAmount orderStatus')
            .populate('assignedAgent', 'name email')
            .sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            count: requests.length,
            requests,
        });
    } catch (error) {
        next(error);
    }
};

/**
 * GET /api/support/:id
 * Returns a single support request. Customers can only view their own requests.
 */
const getSupportRequestById = async (req, res, next) => {
    try {
        const request = await SupportRequest.findById(req.params.id)
            .populate('customerId', 'name email')
            .populate('orderId', 'orderId products totalAmount orderStatus purchaseDate')
            .populate('assignedAgent', 'name email');

        if (!request) {
            return res.status(404).json({
                success: false,
                message: 'Support request not found',
            });
        }

        const ownerId = request.customerId?._id
            ? request.customerId._id.toString()
            : request.customerId.toString();

        if (req.user.role === 'CUSTOMER' && ownerId !== req.user._id.toString()) {
            return res.status(403).json({
                success: false,
                message: 'Forbidden: you do not have access to this support request',
            });
        }

        return res.status(200).json({
            success: true,
            request,
        });
    } catch (error) {
        next(error);
    }
};

/**
 * GET /api/support/agent/dashboard
 * Returns agent dashboard summary counts.
 */
const getAgentDashboardStats = async (req, res, next) => {
    try {
        const [
            totalRequests,
            pendingRequests,
            inProgressRequests,
            approvedRequests,
            rejectedRequests,
            resolvedRequests,
        ] = await Promise.all([
            SupportRequest.countDocuments(),
            SupportRequest.countDocuments({ status: 'PENDING' }),
            SupportRequest.countDocuments({ status: 'IN_PROGRESS' }),
            SupportRequest.countDocuments({ status: 'APPROVED' }),
            SupportRequest.countDocuments({ status: 'REJECTED' }),
            SupportRequest.countDocuments({ status: 'RESOLVED' }),
        ]);

        return res.status(200).json({
            success: true,
            stats: {
                totalRequests,
                pendingRequests,
                inProgressRequests,
                approvedRequests,
                rejectedRequests,
                resolvedRequests,
            },
        });
    } catch (error) {
        next(error);
    }
};

/**
 * GET /api/support
 * Lists all support requests for AGENT / ADMIN with optional status or requestType filter.
 */
const getAllSupportRequests = async (req, res, next) => {
    try {
        const filter = {};
        if (req.query.status) {
            filter.status = req.query.status.toUpperCase();
        }
        if (req.query.requestType) {
            filter.requestType = req.query.requestType.toUpperCase();
        }

        const requests = await SupportRequest.find(filter)
            .populate('customerId', 'name email')
            .populate('orderId', 'orderId products totalAmount orderStatus')
            .populate('assignedAgent', 'name email')
            .sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            count: requests.length,
            requests,
        });
    } catch (error) {
        next(error);
    }
};

/**
 * PATCH /api/support/:id/status
 * Allows an AGENT or ADMIN to accept, reject, or update a support request status.
 */
const updateSupportRequestStatus = async (req, res, next) => {
    try {
        const { status } = req.body;
        const request = await SupportRequest.findById(req.params.id);

        if (!request) {
            return res.status(404).json({
                success: false,
                message: 'Support request not found',
            });
        }

        request.status = status;
        if (!request.assignedAgent) {
            request.assignedAgent = req.user._id;
        }
        await request.save();

        // Sync linked order status for return requests
        if (request.requestType === 'RETURN' && request.orderId) {
            const linkedOrder = await Order.findById(request.orderId);
            if (linkedOrder) {
                if (status === 'APPROVED' || status === 'RESOLVED') {
                    linkedOrder.orderStatus = 'RETURNED';
                } else if (status === 'REJECTED' && linkedOrder.orderStatus === 'RETURN_REQUESTED') {
                    linkedOrder.orderStatus = 'DELIVERED';
                }
                await linkedOrder.save();
            }
        }

        const updated = await SupportRequest.findById(request._id)
            .populate('customerId', 'name email')
            .populate('orderId', 'orderId products totalAmount orderStatus')
            .populate('assignedAgent', 'name email');

        return res.status(200).json({
            success: true,
            message: `Support request updated to ${status}`,
            request: updated || request,
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    createSupportRequest,
    getMySupportRequests,
    getSupportRequestById,
    getAgentDashboardStats,
    getAllSupportRequests,
    updateSupportRequestStatus,
};
