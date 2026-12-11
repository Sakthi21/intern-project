const FAQ = require('../models/FAQ');
const {
    FAQ_CACHE_TTL,
    FAQ_CACHE_PREFIX,
    getCache,
    setCache,
    invalidateCachePrefix,
} = require('../config/redis');
const { upsertFaqVector, deleteFaqVector } = require('../services/aiService');

/**
 * GET /api/faqs
 * Returns FAQs with Redis 10-minute caching and transparent MongoDB fallback.
 */
const getFaqs = async (req, res, next) => {
    try {
        const category = req.query.category ? req.query.category.trim() : '';
        const cacheKey = category
            ? `${FAQ_CACHE_PREFIX}category:${category.toLowerCase()}`
            : `${FAQ_CACHE_PREFIX}all`;

        const cachedFaqs = await getCache(cacheKey);
        if (cachedFaqs) {
            return res.status(200).json({
                success: true,
                source: 'cache',
                count: cachedFaqs.length,
                faqs: cachedFaqs,
            });
        }

        const filter = category ? { category: new RegExp(`^${category}$`, 'i') } : {};
        const faqs = await FAQ.find(filter).sort({ createdAt: -1 });

        // Cache in Redis for 10 minutes (non-blocking if Redis is unavailable)
        await setCache(cacheKey, faqs, FAQ_CACHE_TTL);

        return res.status(200).json({
            success: true,
            source: 'database',
            count: faqs.length,
            faqs,
        });
    } catch (error) {
        next(error);
    }
};

/**
 * POST /api/faqs
 * Creates a new FAQ (ADMIN only) and invalidates the Redis FAQ cache.
 */
const createFaq = async (req, res, next) => {
    try {
        const { question, answer, category } = req.body;

        const faq = await FAQ.create({
            question: question.trim(),
            answer: answer.trim(),
            category: category ? category.trim() : 'General',
        });

        await invalidateCachePrefix(FAQ_CACHE_PREFIX);
        const vectorSync = await upsertFaqVector(faq);

        return res.status(201).json({
            success: true,
            message: 'FAQ created successfully',
            vectorSynced: vectorSync.synced,
            faq,
        });
    } catch (error) {
        next(error);
    }
};

/**
 * PUT /api/faqs/:id
 * Updates an existing FAQ (ADMIN only) and invalidates the Redis FAQ cache.
 */
const updateFaq = async (req, res, next) => {
    try {
        const { question, answer, category } = req.body;
        const faq = await FAQ.findById(req.params.id);

        if (!faq) {
            return res.status(404).json({
                success: false,
                message: 'FAQ not found',
            });
        }

        if (question !== undefined) faq.question = question.trim();
        if (answer !== undefined) faq.answer = answer.trim();
        if (category !== undefined) faq.category = category.trim();

        await faq.save();
        await invalidateCachePrefix(FAQ_CACHE_PREFIX);
        const vectorSync = await upsertFaqVector(faq);

        return res.status(200).json({
            success: true,
            message: 'FAQ updated successfully',
            vectorSynced: vectorSync.synced,
            faq,
        });
    } catch (error) {
        next(error);
    }
};

/**
 * DELETE /api/faqs/:id
 * Deletes an FAQ (ADMIN only) and invalidates the Redis FAQ cache.
 */
const deleteFaq = async (req, res, next) => {
    try {
        const faq = await FAQ.findById(req.params.id);
        if (!faq) {
            return res.status(404).json({
                success: false,
                message: 'FAQ not found',
            });
        }

        await faq.deleteOne();
        await invalidateCachePrefix(FAQ_CACHE_PREFIX);
        const vectorSync = await deleteFaqVector(faq._id);

        return res.status(200).json({
            success: true,
            message: 'FAQ deleted successfully',
            vectorSynced: vectorSync.synced,
        });
    } catch (error) {
        next(error);
    }
};

/**
 * POST /api/faqs/sync-vectors
 * Re-indexes all existing FAQs from MongoDB into Pinecone (ADMIN only).
 */
const syncAllFaqVectors = async (req, res, next) => {
    try {
        const faqs = await FAQ.find();
        let syncedCount = 0;

        for (const faq of faqs) {
            const result = await upsertFaqVector(faq);
            if (result.synced) {
                syncedCount += 1;
            }
        }

        return res.status(200).json({
            success: true,
            totalFaqs: faqs.length,
            syncedCount,
            message:
                syncedCount === faqs.length
                    ? 'All FAQs synced to Pinecone successfully'
                    : `Synced ${syncedCount} of ${faqs.length} FAQs (verify GEMINI_API_KEY and PINECONE settings if incomplete)`,
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getFaqs,
    createFaq,
    updateFaq,
    deleteFaq,
    syncAllFaqVectors,
};
