const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { createSampleOrdersForCustomer } = require('../utils/seedOrders');

const generateToken = (user) => {
    if (!process.env.JWT_SECRET) {
        throw new Error('JWT_SECRET is not configured');
    }

    return jwt.sign(
        { id: user._id, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: '7d' }
    );
};

const formatUserResponse = (user) => ({
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
});

/**
 * POST /api/auth/register
 * Registers a new CUSTOMER account and assigns simulated sample orders.
 */
const register = async (req, res, next) => {
    try {
        const { name, email, password } = req.body;
        const normalizedEmail = email.trim().toLowerCase();

        const existingUser = await User.findOne({ email: normalizedEmail });
        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: 'Email is already registered',
            });
        }

        const user = await User.create({
            name: name.trim(),
            email: normalizedEmail,
            password,
            role: 'CUSTOMER',
        });

        await createSampleOrdersForCustomer(user._id);

        const token = generateToken(user);

        return res.status(201).json({
            success: true,
            message: 'Registration successful',
            token,
            user: formatUserResponse(user),
        });
    } catch (error) {
        next(error);
    }
};

/**
 * POST /api/auth/login
 * Authenticates a user (CUSTOMER, AGENT, or ADMIN) and returns a JWT token.
 */
const login = async (req, res, next) => {
    try {
        const { email, password } = req.body;
        const normalizedEmail = email.trim().toLowerCase();

        const user = await User.findOne({ email: normalizedEmail }).select('+password');
        if (!user) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password',
            });
        }

        const isMatch = await user.matchPassword(password);
        if (!isMatch) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password',
            });
        }

        const token = generateToken(user);

        return res.status(200).json({
            success: true,
            message: 'Login successful',
            token,
            user: formatUserResponse(user),
        });
    } catch (error) {
        next(error);
    }
};

/**
 * GET /api/auth/profile
 * Returns the currently authenticated user's profile.
 */
const getProfile = async (req, res) => {
    return res.status(200).json({
        success: true,
        user: formatUserResponse(req.user),
    });
};

/**
 * PUT /api/auth/profile
 * Allows an authenticated user to update their name or password.
 */
const updateProfile = async (req, res, next) => {
    try {
        const { name, password } = req.body;
        const user = await User.findById(req.user._id).select('+password');

        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found',
            });
        }

        if (name && name.trim()) {
            user.name = name.trim();
        }

        if (password) {
            user.password = password;
        }

        await user.save();

        return res.status(200).json({
            success: true,
            message: 'Profile updated successfully',
            user: formatUserResponse(user),
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    register,
    login,
    getProfile,
    updateProfile,
};
