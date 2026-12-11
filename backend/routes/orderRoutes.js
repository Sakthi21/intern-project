const express = require('express');
const { getMyOrders, getOrderById } = require('../controllers/orderController');
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/my', protect, authorize('CUSTOMER'), getMyOrders);
router.get('/:id', protect, authorize('CUSTOMER', 'AGENT', 'ADMIN'), getOrderById);

module.exports = router;
