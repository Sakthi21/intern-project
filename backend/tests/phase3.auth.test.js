const request = require('supertest');
const express = require('express');
const jwt = require('jsonwebtoken');

jest.mock('../models/User');
jest.mock('../utils/seedOrders', () => ({
    createSampleOrdersForCustomer: jest.fn().mockResolvedValue([]),
}));

const User = require('../models/User');
const { createSampleOrdersForCustomer } = require('../utils/seedOrders');
const app = require('../server');
const { protect, authorize } = require('../middleware/authMiddleware');

// Lightweight test route to verify role-based authorization middleware
const rbacTestApp = express();
rbacTestApp.use(express.json());
rbacTestApp.get('/admin-only', protect, authorize('ADMIN'), (req, res) => {
    res.json({ success: true, role: req.user.role });
});
rbacTestApp.get('/agent-or-admin', protect, authorize('AGENT', 'ADMIN'), (req, res) => {
    res.json({ success: true, role: req.user.role });
});

describe('Phase 3: Authentication, Validation & Role-Based Authorization', () => {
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

    describe('POST /api/auth/register', () => {
        test('registers a new customer, creates sample orders, and returns JWT', async () => {
            User.findOne.mockResolvedValue(null);
            User.create.mockResolvedValue({
                _id: 'user-123',
                name: 'Priya Sharma',
                email: 'priya@example.com',
                role: 'CUSTOMER',
                createdAt: new Date().toISOString(),
            });

            const res = await request(app).post('/api/auth/register').send({
                name: 'Priya Sharma',
                email: 'Priya@Example.com',
                password: 'password123',
                role: 'ADMIN', // Should be ignored; public registration always creates CUSTOMER
            });

            expect(res.statusCode).toBe(201);
            expect(res.body.success).toBe(true);
            expect(res.body.token).toBeTruthy();
            expect(res.body.user.role).toBe('CUSTOMER');
            expect(User.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    email: 'priya@example.com',
                    role: 'CUSTOMER',
                })
            );
            expect(createSampleOrdersForCustomer).toHaveBeenCalledWith('user-123');
        });

        test('rejects duplicate email registration with 409', async () => {
            User.findOne.mockResolvedValue({ _id: 'existing-id', email: 'priya@example.com' });

            const res = await request(app).post('/api/auth/register').send({
                name: 'Priya Sharma',
                email: 'priya@example.com',
                password: 'password123',
            });

            expect(res.statusCode).toBe(409);
            expect(res.body.success).toBe(false);
            expect(res.body.message).toMatch(/already registered/i);
        });

        test('rejects invalid input with 400', async () => {
            const res = await request(app).post('/api/auth/register').send({
                name: 'P',
                email: 'invalid-email',
                password: '123',
            });

            expect(res.statusCode).toBe(400);
            expect(res.body.success).toBe(false);
            expect(Array.isArray(res.body.errors)).toBe(true);
            expect(res.body.errors.length).toBeGreaterThanOrEqual(2);
        });
    });

    describe('POST /api/auth/login', () => {
        test('logs in a user with valid credentials and returns JWT', async () => {
            const mockUser = {
                _id: 'user-123',
                name: 'Priya Sharma',
                email: 'priya@example.com',
                role: 'CUSTOMER',
                matchPassword: jest.fn().mockResolvedValue(true),
            };
            User.findOne.mockReturnValue({
                select: jest.fn().mockResolvedValue(mockUser),
            });

            const res = await request(app).post('/api/auth/login').send({
                email: 'priya@example.com',
                password: 'password123',
            });

            expect(res.statusCode).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.token).toBeTruthy();
            expect(res.body.user.email).toBe('priya@example.com');
        });

        test('rejects invalid password with 401', async () => {
            const mockUser = {
                _id: 'user-123',
                email: 'priya@example.com',
                matchPassword: jest.fn().mockResolvedValue(false),
            };
            User.findOne.mockReturnValue({
                select: jest.fn().mockResolvedValue(mockUser),
            });

            const res = await request(app).post('/api/auth/login').send({
                email: 'priya@example.com',
                password: 'wrongpassword',
            });

            expect(res.statusCode).toBe(401);
            expect(res.body.success).toBe(false);
        });

        test('rejects invalid login input with 400', async () => {
            const res = await request(app).post('/api/auth/login').send({
                email: 'not-an-email',
                password: '',
            });

            expect(res.statusCode).toBe(400);
            expect(res.body.success).toBe(false);
        });
    });

    describe('Protected Routes & Role Authorization', () => {
        test('blocks /api/auth/profile without token (401)', async () => {
            const res = await request(app).get('/api/auth/profile');
            expect(res.statusCode).toBe(401);
            expect(res.body.success).toBe(false);
        });

        test('blocks /api/auth/profile with tampered token (401)', async () => {
            const res = await request(app)
                .get('/api/auth/profile')
                .set('Authorization', 'Bearer invalid.jwt.token');

            expect(res.statusCode).toBe(401);
            expect(res.body.success).toBe(false);
        });

        test('returns user profile when valid JWT is provided', async () => {
            const token = jwt.sign({ id: 'user-123', role: 'CUSTOMER' }, process.env.JWT_SECRET);
            User.findById.mockReturnValue({
                select: jest.fn().mockResolvedValue({
                    _id: 'user-123',
                    name: 'Priya Sharma',
                    email: 'priya@example.com',
                    role: 'CUSTOMER',
                }),
            });

            const res = await request(app)
                .get('/api/auth/profile')
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.user.email).toBe('priya@example.com');
        });

        test('enforces role-based authorization (403 for CUSTOMER on ADMIN route, 200 for ADMIN)', async () => {
            const customerToken = jwt.sign({ id: 'c1', role: 'CUSTOMER' }, process.env.JWT_SECRET);
            User.findById.mockReturnValue({
                select: jest.fn().mockResolvedValue({
                    _id: 'c1',
                    name: 'Customer',
                    email: 'c@example.com',
                    role: 'CUSTOMER',
                }),
            });

            const forbiddenRes = await request(rbacTestApp)
                .get('/admin-only')
                .set('Authorization', `Bearer ${customerToken}`);
            expect(forbiddenRes.statusCode).toBe(403);

            const adminToken = jwt.sign({ id: 'a1', role: 'ADMIN' }, process.env.JWT_SECRET);
            User.findById.mockReturnValue({
                select: jest.fn().mockResolvedValue({
                    _id: 'a1',
                    name: 'Admin',
                    email: 'a@example.com',
                    role: 'ADMIN',
                }),
            });

            const adminRes = await request(rbacTestApp)
                .get('/admin-only')
                .set('Authorization', `Bearer ${adminToken}`);
            expect(adminRes.statusCode).toBe(200);
            expect(adminRes.body.role).toBe('ADMIN');
        });
    });
});
