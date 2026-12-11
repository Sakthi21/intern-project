const express = require('express');
const { body } = require('express-validator');
const {
    getAdminStats,
    getAgents,
    createAgent,
    deleteAgent,
} = require('../controllers/adminController');
const { protect, authorize } = require('../middleware/authMiddleware');
const { handleValidationErrors } = require('../middleware/validateMiddleware');

const router = express.Router();

// All admin routes require authentication and ADMIN role
router.use(protect, authorize('ADMIN'));

router.get('/stats', getAdminStats);
router.get('/agents', getAgents);

router.post(
    '/agents',
    [
        body('name')
            .trim()
            .isLength({ min: 2, max: 80 })
            .withMessage('Name must be between 2 and 80 characters'),
        body('email')
            .trim()
            .isEmail()
            .withMessage('Please provide a valid email address'),
        body('password')
            .isLength({ min: 6 })
            .withMessage('Password must be at least 6 characters'),
    ],
    handleValidationErrors,
    createAgent
);

router.delete('/agents/:id', deleteAgent);

module.exports = router;
