const { rateLimit } = require('express-rate-limit');

const isTestEnv = () => process.env.NODE_ENV === 'test';

// General API rate limiter: 200 requests per 15 minutes per IP
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 200,
    standardHeaders: true,
    legacyHeaders: false,
    skip: isTestEnv,
    message: {
        success: false,
        message: 'Too many requests from this IP, please try again later.',
    },
});

// Stricter rate limiter for login and registration endpoints
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    skip: isTestEnv,
    message: {
        success: false,
        message: 'Too many authentication attempts, please try again later.',
    },
});

module.exports = { apiLimiter, authLimiter };
