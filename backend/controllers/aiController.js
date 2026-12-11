const SupportRequest = require('../models/SupportRequest');
const Message = require('../models/Message');
const { askAiAssistant, suggestAgentReply } = require('../services/aiService');

/**
 * POST /api/ai/ask
 * Answers a customer question using RAG (Gemini embeddings + Pinecone + Gemini).
 * Handles AI/Pinecone failures gracefully without crashing or leaking keys.
 */
const askAssistant = async (req, res) => {
    try {
        const { question } = req.body;
        const result = await askAiAssistant(question.trim());

        return res.status(200).json({
            success: true,
            ...result,
        });
    } catch (error) {
        console.error('AI Assistant error:', error.message);
        const statusCode = error.statusCode && error.statusCode >= 400 ? error.statusCode : 503;

        return res.status(statusCode).json({
            success: false,
            fallbackToHuman: true,
            message:
                'AI Assistant is temporarily unavailable. Please contact a human support agent via "Chat with Agent" or call 1800-XXX-XXXX (Monday–Saturday, 9 AM–6 PM).',
        });
    }
};

/**
 * POST /api/ai/suggest-reply
 * Generates an editable AI draft reply for an AGENT or ADMIN viewing a support request.
 */
const getReplySuggestion = async (req, res) => {
    try {
        const { supportRequestId } = req.body;

        const supportRequest = await SupportRequest.findById(supportRequestId)
            .populate('customerId', 'name email')
            .populate('orderId', 'orderId orderStatus totalAmount products');

        if (!supportRequest) {
            return res.status(404).json({
                success: false,
                message: 'Support request not found',
            });
        }

        const messages = await Message.find({ supportRequestId })
            .populate('senderId', 'name role')
            .sort({ createdAt: 1 });

        const result = await suggestAgentReply({ supportRequest, messages });

        return res.status(200).json({
            success: true,
            ...result,
        });
    } catch (error) {
        console.error('AI Reply Suggestion error:', error.message);
        const statusCode = error.statusCode && error.statusCode >= 400 ? error.statusCode : 503;

        return res.status(statusCode).json({
            success: false,
            message:
                'AI reply suggestion is temporarily unavailable. You can still write and send your reply manually.',
        });
    }
};

module.exports = {
    askAssistant,
    getReplySuggestion,
};
