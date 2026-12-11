const express = require('express');
const { body } = require('express-validator');
const {
    createSupportRequest,
    getMySupportRequests,
    getSupportRequestById,
    getAgentDashboardStats,
    getAllSupportRequests,
    updateSupportRequestStatus,
} = require('../controllers/supportController');
const { protect, authorize } = require('../middleware/authMiddleware');
const { handleValidationErrors } = require('../middleware/validateMiddleware');

const router = express.Router();

router.post(
    '/',
    protect,
    authorize('CUSTOMER'),
    [
        body('requestType')
            .isIn(['RETURN', 'ISSUE'])
            .withMessage('Request type must be RETURN or ISSUE'),
        body('issueCategory')
            .if(body('requestType').equals('ISSUE'))
            .notEmpty()
            .withMessage('Issue category is required for issue reports')
            .isIn(['DELIVERY', 'PAYMENT', 'PRODUCT', 'RETURN', 'OTHER'])
            .withMessage('Invalid issue category'),
        body('reason')
            .trim()
            .isLength({ min: 3, max: 200 })
            .withMessage('Reason must be between 3 and 200 characters'),
        body('description')
            .trim()
            .isLength({ min: 5, max: 2000 })
            .withMessage('Description must be between 5 and 2000 characters'),
    ],
    handleValidationErrors,
    createSupportRequest
);

router.get('/my', protect, authorize('CUSTOMER'), getMySupportRequests);
router.get('/agent/dashboard', protect, authorize('AGENT', 'ADMIN'), getAgentDashboardStats);
router.get('/', protect, authorize('AGENT', 'ADMIN'), getAllSupportRequests);
router.get('/:id', protect, authorize('CUSTOMER', 'AGENT', 'ADMIN'), getSupportRequestById);

router.patch(
    '/:id/status',
    protect,
    authorize('AGENT', 'ADMIN'),
    [
        body('status')
            .isIn(['PENDING', 'IN_PROGRESS', 'APPROVED', 'REJECTED', 'RESOLVED'])
            .withMessage('Invalid support request status'),
    ],
    handleValidationErrors,
    updateSupportRequestStatus
);

module.exports = router;
