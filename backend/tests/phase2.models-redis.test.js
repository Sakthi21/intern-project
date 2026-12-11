const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const app = require('../server');
const User = require('../models/User');
const Order = require('../models/Order');
const SupportRequest = require('../models/SupportRequest');
const Message = require('../models/Message');
const FAQ = require('../models/FAQ');
const redisConfig = require('../config/redis');

const getValidationErrors = async (doc) => {
    try {
        await doc.validate();
        return null;
    } catch (err) {
        return err.errors;
    }
};

describe('Phase 2: Express Base Routes, Mongoose Models & Redis Fallback', () => {
    describe('Base Express Endpoints', () => {
        test('GET / returns running message', async () => {
            const res = await request(app).get('/');
            expect(res.statusCode).toBe(200);
            expect(res.text).toContain('ShopEase Backend is Running!');
        });

        test('GET /api/test returns success JSON', async () => {
            const res = await request(app).get('/api/test');
            expect(res.statusCode).toBe(200);
            expect(res.body.message).toBe('Backend API is Working Successfully');
        });

        test('GET /api/health returns database and redis status', async () => {
            const res = await request(app).get('/api/health');
            expect([200, 503]).toContain(res.statusCode);
            expect(res.body).toHaveProperty('database.state');
            expect(res.body).toHaveProperty('redis.state');
        });

        test('Unknown route returns 404 JSON', async () => {
            const res = await request(app).get('/api/does-not-exist');
            expect(res.statusCode).toBe(404);
            expect(res.body.success).toBe(false);
        });
    });

    describe('Mongoose Model Validation', () => {
        test('User model validates valid data, rejects invalid email/role, and checks matchPassword', async () => {
            const hashedPassword = await bcrypt.hash('secret123', 10);
            const validUser = new User({
                name: 'Asha',
                email: 'asha@example.com',
                password: hashedPassword,
                role: 'CUSTOMER',
            });

            await expect(validUser.validate()).resolves.toBeUndefined();
            expect(await validUser.matchPassword('secret123')).toBe(true);
            expect(await validUser.matchPassword('wrongpass')).toBe(false);

            const invalidUser = new User({
                name: 'A',
                email: 'not-an-email',
                password: '123',
                role: 'SUPERUSER',
            });
            const errors = await getValidationErrors(invalidUser);
            expect(errors.name).toBeDefined();
            expect(errors.email).toBeDefined();
            expect(errors.password).toBeDefined();
            expect(errors.role).toBeDefined();
        });

        test('Order model validates products and customerId reference', async () => {
            const validOrder = new Order({
                customerId: new mongoose.Types.ObjectId(),
                orderId: 'ORD1001',
                products: [{ name: 'Wireless Headphones', quantity: 1, price: 1499 }],
                totalAmount: 1499,
                orderStatus: 'DELIVERED',
            });
            await expect(validOrder.validate()).resolves.toBeUndefined();

            const emptyProductsOrder = new Order({
                customerId: new mongoose.Types.ObjectId(),
                orderId: 'ORD1002',
                products: [],
                totalAmount: 999,
            });
            const errors = await getValidationErrors(emptyProductsOrder);
            expect(errors.products).toBeDefined();
        });

        test('SupportRequest model validates requestType, issueCategory, and status', async () => {
            const validRequest = new SupportRequest({
                customerId: new mongoose.Types.ObjectId(),
                orderId: new mongoose.Types.ObjectId(),
                requestType: 'RETURN',
                issueCategory: 'RETURN',
                reason: 'Defective item',
                description: 'Left speaker is not producing audio.',
            });
            await expect(validRequest.validate()).resolves.toBeUndefined();
            expect(validRequest.status).toBe('PENDING');

            const invalidRequest = new SupportRequest({
                requestType: 'UNKNOWN',
                issueCategory: 'INVALID',
                reason: 'No',
                description: 'Bad',
            });
            const errors = await getValidationErrors(invalidRequest);
            expect(errors.customerId).toBeDefined();
            expect(errors.requestType).toBeDefined();
            expect(errors.issueCategory).toBeDefined();
            expect(errors.reason).toBeDefined();
            expect(errors.description).toBeDefined();
        });

        test('Message model validates supportRequestId, senderId, and message', async () => {
            const validMessage = new Message({
                supportRequestId: new mongoose.Types.ObjectId(),
                senderId: new mongoose.Types.ObjectId(),
                message: 'Hello, I need help with ORD1001.',
            });
            await expect(validMessage.validate()).resolves.toBeUndefined();

            const emptyMessage = new Message({});
            const errors = await getValidationErrors(emptyMessage);
            expect(errors.supportRequestId).toBeDefined();
            expect(errors.senderId).toBeDefined();
            expect(errors.message).toBeDefined();
        });

        test('FAQ model validates question, answer, and default category', async () => {
            const validFaq = new FAQ({
                question: 'What is the return policy?',
                answer: 'You can return eligible products within 7 days of delivery.',
            });
            await expect(validFaq.validate()).resolves.toBeUndefined();
            expect(validFaq.category).toBe('General');

            const invalidFaq = new FAQ({
                question: 'Hi',
                answer: 'Ok',
            });
            const errors = await getValidationErrors(invalidFaq);
            expect(errors.question).toBeDefined();
            expect(errors.answer).toBeDefined();
        });
    });

    describe('Redis Configuration & Graceful Fallback', () => {
        const originalRedisUrl = process.env.REDIS_URL;

        afterEach(async () => {
            await redisConfig.disconnectRedis();
            if (originalRedisUrl === undefined) {
                delete process.env.REDIS_URL;
            } else {
                process.env.REDIS_URL = originalRedisUrl;
            }
        });

        test('uses 10-minute TTL (600 seconds) for FAQ cache', () => {
            expect(redisConfig.FAQ_CACHE_TTL).toBe(600);
        });

        test('falls back cleanly without crashing when REDIS_URL is not configured', async () => {
            delete process.env.REDIS_URL;

            const client = await redisConfig.connectRedis();
            expect(client).toBeNull();
            expect(redisConfig.getRedisStatus()).toBe('not_configured');
            expect(await redisConfig.getCache('faqs:all')).toBeNull();
            expect(await redisConfig.setCache('faqs:all', [{ question: 'Q' }])).toBe(false);
            expect(await redisConfig.deleteCache('faqs:all')).toBe(false);
            expect(await redisConfig.invalidateCachePrefix('faqs:')).toBe(false);
        });

        test('handles Redis connection error gracefully without crashing', async () => {
            process.env.REDIS_URL = 'redis://127.0.0.1:6399';
            const client = await redisConfig.connectRedis();
            expect(client).toBeNull();
            expect(redisConfig.getRedisStatus()).toBe('unavailable');
            expect(await redisConfig.getCache('faqs:all')).toBeNull();
        });
    });
});
