const User = require('../models/User');
const Order = require('../models/Order');
const SupportRequest = require('../models/SupportRequest');
const FAQ = require('../models/FAQ');
const { getRedisStatus } = require('../config/redis');
const { hasGeminiConfig, hasPineconeConfig } = require('../services/aiService');

/**
 * GET /api/admin/stats
 * Returns overall platform statistics for the Admin Dashboard.
 */
const getAdminStats = async (req, res, next) => {
    try {
        const [
            totalCustomers,
            totalAgents,
            totalSupportRequests,
            totalOrders,
            totalFaqs,
            pendingRequests,
            inProgressRequests,
            approvedRequests,
            rejectedRequests,
            resolvedRequests,
        ] = await Promise.all([
            User.countDocuments({ role: 'CUSTOMER' }),
            User.countDocuments({ role: 'AGENT' }),
            SupportRequest.countDocuments(),
            Order.countDocuments(),
            FAQ.countDocuments(),
            SupportRequest.countDocuments({ status: 'PENDING' }),
            SupportRequest.countDocuments({ status: 'IN_PROGRESS' }),
            SupportRequest.countDocuments({ status: 'APPROVED' }),
            SupportRequest.countDocuments({ status: 'REJECTED' }),
            SupportRequest.countDocuments({ status: 'RESOLVED' }),
        ]);

        return res.status(200).json({
            success: true,
            stats: {
                totalCustomers,
                totalAgents,
                totalSupportRequests,
                totalOrders,
                totalFaqs,
                breakdown: {
                    pending: pendingRequests,
                    inProgress: inProgressRequests,
                    approved: approvedRequests,
                    rejected: rejectedRequests,
                    resolved: resolvedRequests,
                },
                integrations: {
                    redis: getRedisStatus(),
                    geminiConfigured: hasGeminiConfig(),
                    pineconeConfigured: hasPineconeConfig(),
                },
            },
        });
    } catch (error) {
        next(error);
    }
};

/**
 * GET /api/admin/agents
 * Lists all support agents.
 */
const getAgents = async (req, res, next) => {
    try {
        const agents = await User.find({ role: 'AGENT' })
            .select('-password')
            .sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            count: agents.length,
            agents,
        });
    } catch (error) {
        next(error);
    }
};

/**
 * POST /api/admin/agents
 * Creates a new AGENT account.
 */
const createAgent = async (req, res, next) => {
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

        const agent = await User.create({
            name: name.trim(),
            email: normalizedEmail,
            password,
            role: 'AGENT',
        });

        return res.status(201).json({
            success: true,
            message: 'Support agent created successfully',
            agent: {
                id: agent._id,
                name: agent.name,
                email: agent.email,
                role: agent.role,
                createdAt: agent.createdAt,
            },
        });
    } catch (error) {
        next(error);
    }
};

/**
 * DELETE /api/admin/agents/:id
 * Deletes an AGENT account by ID.
 */
const deleteAgent = async (req, res, next) => {
    try {
        const agent = await User.findOne({ _id: req.params.id, role: 'AGENT' });
        if (!agent) {
            return res.status(404).json({
                success: false,
                message: 'Agent not found',
            });
        }

        await agent.deleteOne();

        return res.status(200).json({
            success: true,
            message: 'Support agent removed successfully',
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getAdminStats,
    getAgents,
    createAgent,
    deleteAgent,
};
