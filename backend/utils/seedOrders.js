const Order = require('../models/Order');

const SAMPLE_CATALOG = [
    {
        defaultOrderId: 'ORD1001',
        product: { name: 'Wireless Headphones', quantity: 1, price: 1499 },
        totalAmount: 1499,
        orderStatus: 'DELIVERED',
        daysAgo: 5,
    },
    {
        defaultOrderId: 'ORD1002',
        product: { name: 'Bluetooth Speaker', quantity: 1, price: 999 },
        totalAmount: 999,
        orderStatus: 'DELIVERED',
        daysAgo: 3,
    },
    {
        defaultOrderId: 'ORD1003',
        product: { name: 'Keyboard', quantity: 1, price: 799 },
        totalAmount: 799,
        orderStatus: 'SHIPPED',
        daysAgo: 1,
    },
];

/**
 * Generates simulated e-commerce orders for a customer so they can
 * immediately test order viewing, returns, and issue reporting.
 */
const createSampleOrdersForCustomer = async (customerId) => {
    const existingCount = await Order.countDocuments({ customerId });
    if (existingCount > 0) {
        return Order.find({ customerId }).sort({ purchaseDate: -1 });
    }

    const totalOrders = await Order.countDocuments();
    const baseNumber = 1001 + totalOrders;

    const ordersToInsert = [];
    for (let index = 0; index < SAMPLE_CATALOG.length; index++) {
        const item = SAMPLE_CATALOG[index];
        // Use ORD1001-ORD1003 when available, otherwise assign sequential ORD numbers
        const defaultTaken = await Order.exists({ orderId: item.defaultOrderId });
        const orderId = defaultTaken ? `ORD${baseNumber + index}` : item.defaultOrderId;

        ordersToInsert.push({
            customerId,
            orderId,
            products: [item.product],
            totalAmount: item.totalAmount,
            orderStatus: item.orderStatus,
            purchaseDate: new Date(Date.now() - item.daysAgo * 24 * 60 * 60 * 1000),
        });
    }

    return Order.insertMany(ordersToInsert);
};

module.exports = { SAMPLE_CATALOG, createSampleOrdersForCustomer };
