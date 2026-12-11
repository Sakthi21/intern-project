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
jest.mock('../models/Order');
jest.mock('../models/SupportRequest');
jest.mock('../models/Message');
jest.mock('../models/FAQ');
jest.mock('../utils/seedOrders', () => ({
    createSampleOrdersForCustomer: jest.fn().mockResolvedValue([
        { orderId: 'ORD1001', totalAmount: 1499 },
        { orderId: 'ORD1002', totalAmount: 999 },
        { orderId: 'ORD1003', totalAmount: 799 },
    ]),
}));
jest.mock('../config/redis', () => ({
    FAQ_CACHE_TTL: 600,
    FAQ_CACHE_PREFIX: 'faqs:',
    connectRedis: jest.fn().mockResolvedValue(null),
    disconnectRedis: jest.fn().mockResolvedValue(undefined),
    getRedisStatus: jest.fn().mockReturnValue('connected'),
    getCache: jest.fn().mockResolvedValue(null),
    setCache: jest.fn().mockResolvedValue(true),
    deleteCache: jest.fn().mockResolvedValue(true),
    invalidateCachePrefix: jest.fn().mockResolvedValue(true),
}));

const User = require('../models/User');
const Order = require('../models/Order');
const SupportRequest = require('../models/SupportRequest');
const Message = require('../models/Message');
const FAQ = require('../models/FAQ');
const redisConfig = require('../config/redis');
const app = require('../server');

const makeToken = (id, role) =>
    jwt.sign({ id, role }, process.env.JWT_SECRET);

const mockCurrentUser = (id, role, name = 'Demo User') => {
    User.findById.mockReturnValue({
        select: jest.fn().mockResolvedValue({
            _id: id,
            name,
            email: `${role.toLowerCase()}@shopease.com`,
            role,
        }),
    });
};

describe('End-to-End Workflows to Test Cases', () => {
    const origEnv = { ...process.env };
    const reqId = '507f1f77bcf86cd799439022';

    beforeEach(() => {
        jest.clearAllMocks();
        process.env.JWT_SECRET = 'workflow_test_secret';
        process.env.GEMINI_API_KEY = 'fake-gemini';
        process.env.PINECONE_API_KEY = 'fake-pinecone';
        process.env.PINECONE_INDEX = 'shopease-faqs';
    });

    afterAll(() => {
        process.env = origEnv;
    });

    test('WF-01 Customer Onboarding & Issue Reporting Workflow', async () => {
        // Step 1: Register new customer
        User.findOne.mockResolvedValue(null);
        User.create.mockResolvedValue({
            _id: 'cust-wf-1',
            name: 'Ananya',
            email: 'ananya@example.com',
            role: 'CUSTOMER',
            createdAt: new Date().toISOString(),
        });

        const regRes = await request(app).post('/api/auth/register').send({
            name: 'Ananya',
            email: 'ananya@example.com',
            password: 'password123',
        });
        expect(regRes.statusCode).toBe(201);
        const token = regRes.body.token;

        // Step 2: View assigned orders
        mockCurrentUser('cust-wf-1', 'CUSTOMER', 'Ananya');
        Order.find.mockReturnValue({
            sort: jest.fn().mockResolvedValue([
                { _id: 'ord-1', orderId: 'ORD1001', totalAmount: 1499, orderStatus: 'DELIVERED' },
            ]),
        });
        const ordersRes = await request(app)
            .get('/api/orders/my')
            .set('Authorization', `Bearer ${token}`);
        expect(ordersRes.statusCode).toBe(200);
        expect(ordersRes.body.orders[0].orderId).toBe('ORD1001');

        // Step 3: Submit DELIVERY issue for owned order
        Order.findOne.mockResolvedValue({
            _id: 'ord-1',
            orderId: 'ORD1001',
            customerId: 'cust-wf-1',
            orderStatus: 'DELIVERED',
        });
        const createdIssue = {
            _id: reqId,
            customerId: 'cust-wf-1',
            orderId: 'ord-1',
            requestType: 'ISSUE',
            issueCategory: 'DELIVERY',
            reason: 'Delayed delivery',
            description: 'Package did not arrive on time.',
            status: 'PENDING',
        };
        SupportRequest.create.mockResolvedValue(createdIssue);
        SupportRequest.findById.mockReturnValue({
            populate: jest.fn().mockReturnValue({
                populate: jest.fn().mockResolvedValue(createdIssue),
            }),
        });

        const issueRes = await request(app)
            .post('/api/support')
            .set('Authorization', `Bearer ${token}`)
            .send({
                orderId: 'ORD1001',
                requestType: 'ISSUE',
                issueCategory: 'DELIVERY',
                reason: 'Delayed delivery',
                description: 'Package did not arrive on time.',
            });
        expect(issueRes.statusCode).toBe(201);
        expect(issueRes.body.supportRequest.status).toBe('PENDING');
    });

    test('WF-02 Agent Triage, AI Reply Suggestion & Customer Chat Workflow', async () => {
        const agentToken = makeToken('agent-wf-1', 'AGENT');
        mockCurrentUser('agent-wf-1', 'AGENT', 'Support Agent');

        const ticket = {
            _id: reqId,
            customerId: 'cust-wf-1',
            orderId: { orderId: 'ORD1001', orderStatus: 'RETURN_REQUESTED', totalAmount: 1499 },
            requestType: 'RETURN',
            issueCategory: 'RETURN',
            reason: 'Audio defect',
            description: 'Left speaker has static noise.',
            status: 'PENDING',
            assignedAgent: null,
            save: jest.fn().mockResolvedValue(true),
        };

        // Step 1: Agent generates editable AI reply suggestion
        SupportRequest.findById.mockReturnValueOnce({
            populate: jest.fn().mockReturnValue({
                populate: jest.fn().mockResolvedValue(ticket),
            }),
        });
        Message.find.mockReturnValue({
            populate: jest.fn().mockReturnValue({
                sort: jest.fn().mockResolvedValue([]),
            }),
        });
        mockEmbedContent.mockResolvedValue({ embeddings: [{ values: [0.1, 0.2] }] });
        mockPineconeQuery.mockResolvedValue({ matches: [] });
        mockGenerateContent.mockResolvedValue({
            text: 'Hi, we are reviewing your return for ORD1001 and will update you shortly.',
        });

        const suggestRes = await request(app)
            .post('/api/ai/suggest-reply')
            .set('Authorization', `Bearer ${agentToken}`)
            .send({ supportRequestId: reqId });
        expect(suggestRes.statusCode).toBe(200);
        expect(suggestRes.body.suggestion).toContain('ORD1001');

        // Step 2: Agent sends edited reply via chat endpoint
        SupportRequest.findById.mockResolvedValueOnce(ticket);
        const savedMsg = {
            _id: 'msg-wf-1',
            supportRequestId: reqId,
            senderId: { _id: 'agent-wf-1', name: 'Support Agent', role: 'AGENT' },
            message: 'Hi Ananya, we approved your return for ORD1001.',
        };
        Message.create.mockResolvedValue(savedMsg);
        Message.findById.mockReturnValue({
            populate: jest.fn().mockResolvedValue(savedMsg),
        });

        const chatRes = await request(app)
            .post(`/api/messages/${reqId}`)
            .set('Authorization', `Bearer ${agentToken}`)
            .send({ message: 'Hi Ananya, we approved your return for ORD1001.' });
        expect(chatRes.statusCode).toBe(201);

        // Step 3: Agent approves return request and syncs order status to RETURNED
        const orderDoc = { _id: 'ord-1', orderStatus: 'RETURN_REQUESTED', save: jest.fn().mockResolvedValue(true) };
        SupportRequest.findById
            .mockResolvedValueOnce(ticket)
            .mockReturnValueOnce({
                populate: jest.fn().mockReturnValue({
                    populate: jest.fn().mockReturnValue({
                        populate: jest.fn().mockResolvedValue({ ...ticket, status: 'APPROVED' }),
                    }),
                }),
            });
        Order.findById.mockResolvedValue(orderDoc);

        const statusRes = await request(app)
            .patch(`/api/support/${reqId}/status`)
            .set('Authorization', `Bearer ${agentToken}`)
            .send({ status: 'APPROVED' });
        expect(statusRes.statusCode).toBe(200);
        expect(orderDoc.orderStatus).toBe('RETURNED');
    });

    test('WF-03 Admin FAQ Management -> Redis Invalidation -> Pinecone RAG Query Workflow', async () => {
        const adminToken = makeToken('admin-wf-1', 'ADMIN');
        const customerToken = makeToken('cust-wf-1', 'CUSTOMER');

        // Step 1: Admin adds FAQ -> invalidates Redis cache & upserts Pinecone
        mockCurrentUser('admin-wf-1', 'ADMIN', 'Admin');
        FAQ.create.mockResolvedValue({
            _id: 'faq-wf-1',
            question: 'What is the warranty period?',
            answer: 'Electronics include a 1-year manufacturer warranty.',
            category: 'Warranty',
        });
        mockEmbedContent.mockResolvedValue({ embeddings: [{ values: [0.3, 0.4, 0.5] }] });
        mockPineconeUpsert.mockResolvedValue({});

        const faqCreateRes = await request(app)
            .post('/api/faqs')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                question: 'What is the warranty period?',
                answer: 'Electronics include a 1-year manufacturer warranty.',
                category: 'Warranty',
            });
        expect(faqCreateRes.statusCode).toBe(201);
        expect(faqCreateRes.body.vectorSynced).toBe(true);
        expect(redisConfig.invalidateCachePrefix).toHaveBeenCalledWith('faqs:');

        // Step 2: Customer asks AI Assistant -> RAG retrieves FAQ & responds
        mockCurrentUser('cust-wf-1', 'CUSTOMER', 'Ananya');
        mockPineconeQuery.mockResolvedValue({
            matches: [
                {
                    id: 'faq-wf-1',
                    score: 0.91,
                    metadata: {
                        question: 'What is the warranty period?',
                        answer: 'Electronics include a 1-year manufacturer warranty.',
                        category: 'Warranty',
                    },
                },
            ],
        });
        mockGenerateContent.mockResolvedValue({
            text: 'Electronics include a 1-year manufacturer warranty.',
        });

        const aiRes = await request(app)
            .post('/api/ai/ask')
            .set('Authorization', `Bearer ${customerToken}`)
            .send({ question: 'How long is the warranty on electronics?' });
        expect(aiRes.statusCode).toBe(200);
        expect(aiRes.body.grounded).toBe(true);
        expect(aiRes.body.answer).toContain('1-year');
    });
});
