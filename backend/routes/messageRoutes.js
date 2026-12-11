const express = require('express');
const { body, param } = require('express-validator');
const { getMessagesByRequest, sendMessage } = require('../controllers/messageController');
const { protect, authorize } = require('../middleware/authMiddleware');
const { handleValidationErrors } = require('../middleware/validateMiddleware');

const router = express.Router();

router.get(
    '/:supportRequestId',
    protect,
    authorize('CUSTOMER', 'AGENT', 'ADMIN'),
    [
        param('supportRequestId')
            .isMongoId()
            .withMessage('Invalid supportRequestId'),
    ],
    handleValidationErrors,
    getMessagesByRequest
);

router.post(
    '/:supportRequestId',
    protect,
    authorize('CUSTOMER', 'AGENT', 'ADMIN'),
    [
        param('supportRequestId')
            .isMongoId()
            .withMessage('Invalid supportRequestId'),
        body('message')
            .trim()
            .isLength({ min: 1, max: 2000 })
            .withMessage('Message must be between 1 and 2000 characters'),
    ],
    handleValidationErrors,
    sendMessage
);

module.exports = router;
