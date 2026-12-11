const mongoose = require('mongoose');
const Order = require('../models/Order');

/**
 * GET /api/orders/my
 * Returns all orders belonging to the logged-in customer.
 */
const getMyOrders = async (req, res, next) => {
    try {
        const orders = await Order.find({ customerId: req.user._id }).sort({
            purchaseDate: -1,
        });

        return res.status(200).json({
            success: true,
            count: orders.length,
            orders,
        });
    } catch (error) {
        next(error);
    }
};

/**
 * GET /api/orders/:id
 * Fetches a single order by MongoDB _id or orderId code (e.g. ORD1001).
 * Enforces ownership when requested by a CUSTOMER.
 */
const getOrderById = async (req, res, next) => {
    try {
        const { id } = req.params;
        const query = mongoose.Types.ObjectId.isValid(id)
            ? { _id: id }
            : { orderId: id.toUpperCase() };

        const order = await Order.findOne(query);
        if (!order) {
            return res.status(404).json({
                success: false,
                message: 'Order not found',
            });
        }

        if (
            req.user.role === 'CUSTOMER' &&
            order.customerId.toString() !== req.user._id.toString()
        ) {
            return res.status(403).json({
                success: false,
                message: 'Forbidden: you do not own this order',
            });
        }

        return res.status(200).json({
            success: true,
            order,
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getMyOrders,
    getOrderById,
};
