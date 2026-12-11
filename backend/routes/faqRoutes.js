const express = require('express');
const { body } = require('express-validator');
const {
    getFaqs,
    createFaq,
    updateFaq,
    deleteFaq,
    syncAllFaqVectors,
} = require('../controllers/faqController');
const { protect, authorize } = require('../middleware/authMiddleware');
const { handleValidationErrors } = require('../middleware/validateMiddleware');

const router = express.Router();

router.get('/', getFaqs);
router.post('/sync-vectors', protect, authorize('ADMIN'), syncAllFaqVectors);

router.post(
    '/',
    protect,
    authorize('ADMIN'),
    [
        body('question')
            .trim()
            .isLength({ min: 5, max: 500 })
            .withMessage('Question must be between 5 and 500 characters'),
        body('answer')
            .trim()
            .isLength({ min: 5, max: 3000 })
            .withMessage('Answer must be between 5 and 3000 characters'),
        body('category')
            .optional()
            .trim()
            .isLength({ min: 2, max: 80 })
            .withMessage('Category must be between 2 and 80 characters'),
    ],
    handleValidationErrors,
    createFaq
);

router.put(
    '/:id',
    protect,
    authorize('ADMIN'),
    [
        body('question')
            .optional()
            .trim()
            .isLength({ min: 5, max: 500 })
            .withMessage('Question must be between 5 and 500 characters'),
        body('answer')
            .optional()
            .trim()
            .isLength({ min: 5, max: 3000 })
            .withMessage('Answer must be between 5 and 3000 characters'),
        body('category')
            .optional()
            .trim()
            .isLength({ min: 2, max: 80 })
            .withMessage('Category must be between 2 and 80 characters'),
    ],
    handleValidationErrors,
    updateFaq
);

router.delete('/:id', protect, authorize('ADMIN'), deleteFaq);

module.exports = router;
