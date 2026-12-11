const request = require('supertest');
const jwt = require('jsonwebtoken');

jest.mock('../models/User');
jest.mock('../models/Order');
jest.mock('../models/SupportRequest');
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
const Order = require('../models/Order');
const SupportRequest = require('../models/SupportRequest');
const FAQ = require('../models/FAQ');
const redisConfig = require('../config/redis');
const app = require('../server');

const makeToken = (id, role) =>
    jwt.sign({ id, role }, process.env.JWT_SECRET);

const mockAuthenticatedUser = (id, role, name = 'Test User') => {
    User.findById.mockReturnValue({
        select: jest.fn().mockResolvedValue({
            _id: id,
            name,
            email: `${role.toLowerCase()}@shopease.com`,
            role,
        }),
    });
};

describe('Phase 4: Orders, Support Requests, Ownership, Agent, Admin & FAQ Cache', () => {
    const originalJwtSecret = process.env.JWT_SECRET;

    beforeEach(() => {
        jest.clearAllMocks();
        process.env.JWT_SECRET = 'test_jwt_secret_key';
    });

    afterAll(() => {
        if (originalJwtSecret === undefined) {
            delete process.env.JWT_SECRET;
        } else {
            process.env.JWT_SECRET = originalJwtSecret;
        }
    });

    describe('Customer Order Ownership', () => {
        test('GET /api/orders/my returns orders for authenticated customer', async () => {
            mockAuthenticatedUser('cust-1', 'CUSTOMER');
            Order.find.mockReturnValue({
                sort: jest.fn().mockResolvedValue([
                    { _id: 'ord-1', orderId: 'ORD1001', totalAmount: 1499 },
                ]),
            });

            const res = await request(app)
                .get('/api/orders/my')
                .set('Authorization', `Bearer ${makeToken('cust-1', 'CUSTOMER')}`);

            expect(res.statusCode).toBe(200);
            expect(res.body.count).toBe(1);
            expect(Order.find).toHaveBeenCalledWith({ customerId: 'cust-1' });
        });

        test('GET /api/orders/:id rejects a customer viewing another customer order (403)', async () => {
            mockAuthenticatedUser('cust-2', 'CUSTOMER');
            Order.findOne.mockResolvedValue({
                _id: '507f1f77bcf86cd799439011',
                orderId: 'ORD1001',
                customerId: 'cust-1',
            });

            const res = await request(app)
                .get('/api/orders/ORD1001')
                .set('Authorization', `Bearer ${makeToken('cust-2', 'CUSTOMER')}`);

            expect(res.statusCode).toBe(403);
            expect(res.body.message).toMatch(/do not own/i);
        });
    });

    describe('Support Request Creation & Ownership', () => {
        test('rejects RETURN request without orderId (400)', async () => {
            mockAuthenticatedUser('cust-1', 'CUSTOMER');

            const res = await request(app)
                .post('/api/support')
                .set('Authorization', `Bearer ${makeToken('cust-1', 'CUSTOMER')}`)
                .send({
                    requestType: 'RETURN',
                    reason: 'Defective item',
                    description: 'Audio drops out intermittently.',
                });

            expect(res.statusCode).toBe(400);
            expect(res.body.message).toMatch(/Order ID is required/i);
        });

        test('rejects RETURN request for an order owned by another customer (403)', async () => {
            mockAuthenticatedUser('cust-2', 'CUSTOMER');
            Order.findOne.mockResolvedValue({
                _id: 'order-obj-1',
                orderId: 'ORD1001',
                customerId: 'cust-1',
            });

            const res = await request(app)
                .post('/api/support')
                .set('Authorization', `Bearer ${makeToken('cust-2', 'CUSTOMER')}`)
                .send({
                    orderId: 'ORD1001',
                    requestType: 'RETURN',
                    reason: 'Defective item',
                    description: 'Left earcup does not work.',
                });

            expect(res.statusCode).toBe(403);
            expect(SupportRequest.create).not.toHaveBeenCalled();
        });

        test('creates RETURN request when customer owns the order and marks order RETURN_REQUESTED', async () => {
            mockAuthenticatedUser('cust-1', 'CUSTOMER');
            const mockOrder = {
                _id: 'order-obj-1',
                orderId: 'ORD1001',
                customerId: 'cust-1',
                orderStatus: 'DELIVERED',
                save: jest.fn().mockResolvedValue(true),
            };
            Order.findOne.mockResolvedValue(mockOrder);

            const createdDoc = {
                _id: 'req-1',
                customerId: 'cust-1',
                orderId: 'order-obj-1',
                requestType: 'RETURN',
                issueCategory: 'RETURN',
                status: 'PENDING',
            };
            SupportRequest.create.mockResolvedValue(createdDoc);
            SupportRequest.findById.mockReturnValue({
                populate: jest.fn().mockReturnValue({
                    populate: jest.fn().mockResolvedValue(createdDoc),
                }),
            });

            const res = await request(app)
                .post('/api/support')
                .set('Authorization', `Bearer ${makeToken('cust-1', 'CUSTOMER')}`)
                .send({
                    orderId: 'ORD1001',
                    requestType: 'RETURN',
                    reason: 'Defective speaker',
                    description: 'Distorted sound at medium volume.',
                });

            expect(res.statusCode).toBe(201);
            expect(res.body.success).toBe(true);
            expect(mockOrder.orderStatus).toBe('RETURN_REQUESTED');
            expect(mockOrder.save).toHaveBeenCalled();
        });

        test('rejects ISSUE request when issueCategory is missing (400)', async () => {
            mockAuthenticatedUser('cust-1', 'CUSTOMER');

            const res = await request(app)
                .post('/api/support')
                .set('Authorization', `Bearer ${makeToken('cust-1', 'CUSTOMER')}`)
                .send({
                    requestType: 'ISSUE',
                    reason: 'Late shipment',
                    description: 'My order is delayed by 4 days.',
                });

            expect(res.statusCode).toBe(400);
        });
    });

    describe('Agent Dashboard & Status Management', () => {
        test('blocks CUSTOMER from agent dashboard (403) and allows AGENT (200)', async () => {
            mockAuthenticatedUser('cust-1', 'CUSTOMER');
            const customerRes = await request(app)
                .get('/api/support/agent/dashboard')
                .set('Authorization', `Bearer ${makeToken('cust-1', 'CUSTOMER')}`);
            expect(customerRes.statusCode).toBe(403);

            mockAuthenticatedUser('agent-1', 'AGENT');
            SupportRequest.countDocuments
                .mockResolvedValueOnce(10)
                .mockResolvedValueOnce(3)
                .mockResolvedValueOnce(2)
                .mockResolvedValueOnce(2)
                .mockResolvedValueOnce(1)
                .mockResolvedValueOnce(2);

            const agentRes = await request(app)
                .get('/api/support/agent/dashboard')
                .set('Authorization', `Bearer ${makeToken('agent-1', 'AGENT')}`);
            expect(agentRes.statusCode).toBe(200);
            expect(agentRes.body.stats.totalRequests).toBe(10);
            expect(agentRes.body.stats.pendingRequests).toBe(3);
            expect(agentRes.body.stats.resolvedRequests).toBe(2);
        });

        test('PATCH /api/support/:id/status updates request and syncs RETURN order status', async () => {
            mockAuthenticatedUser('agent-1', 'AGENT');
            const mockReq = {
                _id: 'req-1',
                requestType: 'RETURN',
                orderId: 'order-obj-1',
                status: 'PENDING',
                assignedAgent: null,
                save: jest.fn().mockResolvedValue(true),
            };
            const mockOrder = {
                _id: 'order-obj-1',
                orderStatus: 'RETURN_REQUESTED',
                save: jest.fn().mockResolvedValue(true),
            };
            SupportRequest.findById
                .mockResolvedValueOnce(mockReq)
                .mockReturnValueOnce({
                    populate: jest.fn().mockReturnValue({
                        populate: jest.fn().mockReturnValue({
                            populate: jest.fn().mockResolvedValue({ ...mockReq, status: 'APPROVED' }),
                        }),
                    }),
                });
            Order.findById.mockResolvedValue(mockOrder);

            const res = await request(app)
                .patch('/api/support/req-1/status')
                .set('Authorization', `Bearer ${makeToken('agent-1', 'AGENT')}`)
                .send({ status: 'APPROVED' });

            expect(res.statusCode).toBe(200);
            expect(mockReq.status).toBe('APPROVED');
            expect(mockReq.assignedAgent).toBe('agent-1');
            expect(mockOrder.orderStatus).toBe('RETURNED');
            expect(mockOrder.save).toHaveBeenCalled();
        });
    });

    describe('Admin Stats, Agents & FAQ Caching', () => {
        test('GET /api/admin/stats requires ADMIN role', async () => {
            mockAuthenticatedUser('agent-1', 'AGENT');
            const forbidden = await request(app)
                .get('/api/admin/stats')
                .set('Authorization', `Bearer ${makeToken('agent-1', 'AGENT')}`);
            expect(forbidden.statusCode).toBe(403);

            mockAuthenticatedUser('admin-1', 'ADMIN');
            User.countDocuments.mockResolvedValueOnce(15).mockResolvedValueOnce(3);
            SupportRequest.countDocuments
                .mockResolvedValueOnce(8)
                .mockResolvedValueOnce(2)
                .mockResolvedValueOnce(2)
                .mockResolvedValueOnce(1)
                .mockResolvedValueOnce(1)
                .mockResolvedValueOnce(2);
            Order.countDocuments.mockResolvedValue(45);
            FAQ.countDocuments.mockResolvedValue(6);

            const ok = await request(app)
                .get('/api/admin/stats')
                .set('Authorization', `Bearer ${makeToken('admin-1', 'ADMIN')}`);
            expect(ok.statusCode).toBe(200);
            expect(ok.body.stats.totalCustomers).toBe(15);
            expect(ok.body.stats.totalAgents).toBe(3);
            expect(ok.body.stats.totalSupportRequests).toBe(8);
        });

        test('GET /api/faqs uses Redis cache when available and falls back to DB on miss', async () => {
            redisConfig.getCache.mockResolvedValueOnce([{ question: 'Cached Q', answer: 'Cached A' }]);
            const cachedRes = await request(app).get('/api/faqs');
            expect(cachedRes.statusCode).toBe(200);
            expect(cachedRes.body.source).toBe('cache');
            expect(FAQ.find).not.toHaveBeenCalled();

            redisConfig.getCache.mockResolvedValueOnce(null);
            FAQ.find.mockReturnValue({
                sort: jest.fn().mockResolvedValue([{ question: 'DB Q', answer: 'DB A' }]),
            });
            const dbRes = await request(app).get('/api/faqs');
            expect(dbRes.statusCode).toBe(200);
            expect(dbRes.body.source).toBe('database');
            expect(redisConfig.setCache).toHaveBeenCalledWith(
                'faqs:all',
                expect.any(Array),
                600
            );
        });

        test('POST /api/faqs creates FAQ and invalidates Redis cache', async () => {
            mockAuthenticatedUser('admin-1', 'ADMIN');
            FAQ.create.mockResolvedValue({
                _id: 'faq-1',
                question: 'How do I return an item?',
                answer: 'Use the Return Product page within 7 days.',
                category: 'Returns',
            });

            const res = await request(app)
                .post('/api/faqs')
                .set('Authorization', `Bearer ${makeToken('admin-1', 'ADMIN')}`)
                .send({
                    question: 'How do I return an item?',
                    answer: 'Use the Return Product page within 7 days.',
                    category: 'Returns',
                });

            expect(res.statusCode).toBe(201);
            expect(redisConfig.invalidateCachePrefix).toHaveBeenCalledWith('faqs:');
        });
    });
});
