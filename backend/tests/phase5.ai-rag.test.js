const request = require('supertest');
const jwt = require('jsonwebtoken');

const mockEmbedContent = jest.fn();
const mockGenerateContent = jest.fn();
const mockPineconeUpsert = jest.fn();
const mockPineconeQuery = jest.fn();
const mockPineconeDeleteOne = jest.fn();

jest.mock('@google/genai', () => ({
    GoogleGenAI: jest.fn().mockImplementation(() => ({
        models: {
            embedContent: mockEmbedContent,
            generateContent: mockGenerateContent,
        },
    })),
}));

jest.mock('@pinecone-database/pinecone', () => ({
    Pinecone: jest.fn().mockImplementation(() => ({
        index: jest.fn().mockReturnValue({
            upsert: mockPineconeUpsert,
            query: mockPineconeQuery,
            deleteOne: mockPineconeDeleteOne,
        }),
    })),
}));

jest.mock('../models/User');
jest.mock('../models/SupportRequest');
jest.mock('../models/Message');
jest.mock('../models/FAQ');
jest.mock('../config/redis', () => ({
    FAQ_CACHE_TTL: 600,
    FAQ_CACHE_PREFIX: 'faqs:',
    connectRedis: jest.fn().mockResolvedValue(null),
    disconnectRedis: jest.fn().mockResolvedValue(undefined),
    getRedisStatus: jest.fn().mockReturnValue('not_configured'),
    getCache: jest.fn().mockResolvedValue(null),
    setCache: jest.fn().mockResolvedValue(false),
    deleteCache: jest.fn().mockResolvedValue(false),
    invalidateCachePrefix: jest.fn().mockResolvedValue(false),
}));

const User = require('../models/User');
const SupportRequest = require('../models/SupportRequest');
const Message = require('../models/Message');
const FAQ = require('../models/FAQ');
const app = require('../server');

const makeToken = (id, role) =>
    jwt.sign({ id, role }, process.env.JWT_SECRET);

const mockAuthenticatedUser = (id, role) => {
    User.findById.mockReturnValue({
        select: jest.fn().mockResolvedValue({
            _id: id,
            name: `${role} User`,
            email: `${role.toLowerCase()}@shopease.com`,
            role,
        }),
    });
};

describe('Phase 5: Gemini + Pinecone RAG AI Assistant & Agent Reply Suggestions', () => {
    const origEnv = { ...process.env };

    beforeEach(() => {
        jest.clearAllMocks();
        process.env.JWT_SECRET = 'test_jwt_secret_key';
        process.env.GEMINI_API_KEY = 'fake-gemini-key';
        process.env.PINECONE_API_KEY = 'fake-pinecone-key';
        process.env.PINECONE_INDEX = 'shopease-faqs';
    });

    afterAll(() => {
        process.env = origEnv;
    });

    test('POST /api/ai/ask executes full RAG pipeline when relevant FAQ is found', async () => {
        mockAuthenticatedUser('cust-1', 'CUSTOMER');
        mockEmbedContent.mockResolvedValue({
            embeddings: [{ values: [0.11, 0.22, 0.33] }],
        });
        mockPineconeQuery.mockResolvedValue({
            matches: [
                {
                    id: 'faq-1',
                    score: 0.89,
                    metadata: {
                        question: 'What is the return policy?',
                        answer: 'Eligible products can be returned within 7 days of delivery.',
                        category: 'Returns',
                    },
                },
            ],
        });
        mockGenerateContent.mockResolvedValue({
            text: 'You can return eligible products within 7 days of delivery using the Return Product page.',
        });

        const res = await request(app)
            .post('/api/ai/ask')
            .set('Authorization', `Bearer ${makeToken('cust-1', 'CUSTOMER')}`)
            .send({ question: 'How many days do I have to return a product?' });

        expect(res.statusCode).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.grounded).toBe(true);
        expect(res.body.fallbackToHuman).toBe(false);
        expect(res.body.matchedFaqs).toHaveLength(1);
        expect(res.body.answer).toContain('7 days');
        expect(mockEmbedContent).toHaveBeenCalledTimes(1);
        expect(mockPineconeQuery).toHaveBeenCalledWith(
            expect.objectContaining({
                vector: [0.11, 0.22, 0.33],
                includeMetadata: true,
            })
        );
        expect(mockGenerateContent).toHaveBeenCalledTimes(1);
    });

    test('POST /api/ai/ask recommends human agent without hallucinating when no relevant FAQ exists', async () => {
        mockAuthenticatedUser('cust-1', 'CUSTOMER');
        mockEmbedContent.mockResolvedValue({
            embeddings: [{ values: [0.1, 0.2, 0.3] }],
        });
        mockPineconeQuery.mockResolvedValue({
            matches: [
                {
                    id: 'faq-low',
                    score: 0.2, // Below similarity threshold
                    metadata: { question: 'Unrelated', answer: 'Unrelated' },
                },
            ],
        });

        const res = await request(app)
            .post('/api/ai/ask')
            .set('Authorization', `Bearer ${makeToken('cust-1', 'CUSTOMER')}`)
            .send({ question: 'Do you offer international drone shipping to Mars?' });

        expect(res.statusCode).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.grounded).toBe(false);
        expect(res.body.fallbackToHuman).toBe(true);
        expect(res.body.answer).toMatch(/human support agent/i);
        expect(mockGenerateContent).not.toHaveBeenCalled();
    });

    test('POST /api/ai/ask handles Gemini/Pinecone service failure gracefully (503)', async () => {
        mockAuthenticatedUser('cust-1', 'CUSTOMER');
        mockEmbedContent.mockRejectedValue(new Error('Gemini API quota exceeded'));

        const res = await request(app)
            .post('/api/ai/ask')
            .set('Authorization', `Bearer ${makeToken('cust-1', 'CUSTOMER')}`)
            .send({ question: 'What is the refund timeline?' });

        expect(res.statusCode).toBe(503);
        expect(res.body.success).toBe(false);
        expect(res.body.fallbackToHuman).toBe(true);
        expect(res.body.message).toMatch(/temporarily unavailable/i);
    });

    test('POST /api/ai/suggest-reply requires AGENT/ADMIN and generates editable draft', async () => {
        mockAuthenticatedUser('cust-1', 'CUSTOMER');
        const forbidden = await request(app)
            .post('/api/ai/suggest-reply')
            .set('Authorization', `Bearer ${makeToken('cust-1', 'CUSTOMER')}`)
            .send({ supportRequestId: '507f1f77bcf86cd799439011' });
        expect(forbidden.statusCode).toBe(403);

        mockAuthenticatedUser('agent-1', 'AGENT');
        SupportRequest.findById.mockReturnValue({
            populate: jest.fn().mockReturnValue({
                populate: jest.fn().mockResolvedValue({
                    _id: '507f1f77bcf86cd799439011',
                    requestType: 'RETURN',
                    issueCategory: 'RETURN',
                    status: 'PENDING',
                    reason: 'Defective headphones',
                    description: 'Right earcup stopped working.',
                    orderId: { orderId: 'ORD1001', orderStatus: 'RETURN_REQUESTED', totalAmount: 1499 },
                }),
            }),
        });
        Message.find.mockReturnValue({
            populate: jest.fn().mockReturnValue({
                sort: jest.fn().mockResolvedValue([]),
            }),
        });
        mockEmbedContent.mockResolvedValue({
            embeddings: [{ values: [0.5, 0.6] }],
        });
        mockPineconeQuery.mockResolvedValue({ matches: [] });
        mockGenerateContent.mockResolvedValue({
            text: 'Hello, we have received your return request for ORD1001 and are reviewing it shortly.',
        });

        const res = await request(app)
            .post('/api/ai/suggest-reply')
            .set('Authorization', `Bearer ${makeToken('agent-1', 'AGENT')}`)
            .send({ supportRequestId: '507f1f77bcf86cd799439011' });

        expect(res.statusCode).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.suggestion).toContain('ORD1001');
    });

    test('POST /api/faqs generates embedding and upserts FAQ vector into Pinecone', async () => {
        mockAuthenticatedUser('admin-1', 'ADMIN');
        FAQ.create.mockResolvedValue({
            _id: 'faq-99',
            question: 'How do I track my order?',
            answer: 'Visit My Orders to see your latest shipment status.',
            category: 'Delivery',
        });
        mockEmbedContent.mockResolvedValue({
            embeddings: [{ values: [0.4, 0.5, 0.6] }],
        });
        mockPineconeUpsert.mockResolvedValue({});

        const res = await request(app)
            .post('/api/faqs')
            .set('Authorization', `Bearer ${makeToken('admin-1', 'ADMIN')}`)
            .send({
                question: 'How do I track my order?',
                answer: 'Visit My Orders to see your latest shipment status.',
                category: 'Delivery',
            });

        expect(res.statusCode).toBe(201);
        expect(res.body.vectorSynced).toBe(true);
        expect(mockPineconeUpsert).toHaveBeenCalledWith({
            records: [
                expect.objectContaining({
                    id: 'faq-99',
                    values: [0.4, 0.5, 0.6],
                }),
            ],
        });
    });
});
