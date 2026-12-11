const mongoose = require('mongoose');

const orderProductSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: [true, 'Product name is required'],
            trim: true,
        },
        quantity: {
            type: Number,
            required: [true, 'Product quantity is required'],
            min: [1, 'Quantity must be at least 1'],
            default: 1,
        },
        price: {
            type: Number,
            required: [true, 'Product price is required'],
            min: [0, 'Price cannot be negative'],
        },
    },
    { _id: false }
);

const orderSchema = new mongoose.Schema(
    {
        customerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: [true, 'Customer ID is required'],
            index: true,
        },
        orderId: {
            type: String,
            required: [true, 'Order ID is required'],
            unique: true,
            trim: true,
            uppercase: true,
        },
        products: {
            type: [orderProductSchema],
            validate: {
                validator: (items) => Array.isArray(items) && items.length > 0,
                message: 'Order must contain at least one product',
            },
        },
        totalAmount: {
            type: Number,
            required: [true, 'Total amount is required'],
            min: [0, 'Total amount cannot be negative'],
        },
        orderStatus: {
            type: String,
            enum: {
                values: [
                    'PLACED',
                    'PROCESSING',
                    'SHIPPED',
                    'DELIVERED',
                    'CANCELLED',
                    'RETURN_REQUESTED',
                    'RETURNED',
                ],
                message: 'Invalid order status',
            },
            default: 'DELIVERED',
        },
        purchaseDate: {
            type: Date,
            default: Date.now,
        },
    },
    {
        timestamps: true,
    }
);

module.exports = mongoose.model('Order', orderSchema);
