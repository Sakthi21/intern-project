const express = require('express');
const { body } = require('express-validator');
const {
    register,
    login,
    getProfile,
    updateProfile,
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const { handleValidationErrors } = require('../middleware/validateMiddleware');
const { authLimiter } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

router.post(
    '/register',
    authLimiter,
    [
        body('name')
            .trim()
            .notEmpty()
            .withMessage('Name is required')
            .isLength({ min: 2, max: 80 })
            .withMessage('Name must be between 2 and 80 characters'),
        body('email')
            .trim()
            .notEmpty()
            .withMessage('Email is required')
            .isEmail()
            .withMessage('Please provide a valid email address'),
        body('password')
            .notEmpty()
            .withMessage('Password is required')
            .isLength({ min: 6 })
            .withMessage('Password must be at least 6 characters'),
    ],
    handleValidationErrors,
    register
);

router.post(
    '/login',
    authLimiter,
    [
        body('email')
            .trim()
            .notEmpty()
            .withMessage('Email is required')
            .isEmail()
            .withMessage('Please provide a valid email address'),
        body('password')
            .notEmpty()
            .withMessage('Password is required'),
    ],
    handleValidationErrors,
    login
);

router.get('/profile', protect, getProfile);

router.put(
    '/profile',
    protect,
    [
        body('name')
            .optional()
            .trim()
            .isLength({ min: 2, max: 80 })
            .withMessage('Name must be between 2 and 80 characters'),
        body('password')
            .optional()
            .isLength({ min: 6 })
            .withMessage('Password must be at least 6 characters'),
    ],
    handleValidationErrors,
    updateProfile
);

module.exports = router;
