const express = require('express');
const { body } = require('express-validator');
const { askAssistant, getReplySuggestion } = require('../controllers/aiController');
const { protect, authorize } = require('../middleware/authMiddleware');
const { handleValidationErrors } = require('../middleware/validateMiddleware');

const router = express.Router();

router.post(
    '/ask',
    protect,
    authorize('CUSTOMER', 'AGENT', 'ADMIN'),
    [
        body('question')
            .trim()
            .isLength({ min: 3, max: 1000 })
            .withMessage('Question must be between 3 and 1000 characters'),
    ],
    handleValidationErrors,
    askAssistant
);

router.post(
    '/suggest-reply',
    protect,
    authorize('AGENT', 'ADMIN'),
    [
        body('supportRequestId')
            .notEmpty()
            .withMessage('supportRequestId is required')
            .isMongoId()
            .withMessage('Invalid supportRequestId'),
    ],
    handleValidationErrors,
    getReplySuggestion
);

module.exports = router;
