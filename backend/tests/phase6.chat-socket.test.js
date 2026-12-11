const request = require('supertest');
const jwt = require('jsonwebtoken');
const http = require('http');

jest.mock('../models/User');
jest.mock('../models/SupportRequest');
jest.mock('../models/Message');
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
const app = require('../server');
const { initSocket } = require('../config/socket');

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

describe('Phase 6: Real-Time Chat Messages & Socket.IO Authorization', () => {
    const origEnv = { ...process.env };
    const validRequestId = '507f1f77bcf86cd799439011';

    beforeEach(() => {
        jest.clearAllMocks();
        process.env.JWT_SECRET = 'test_jwt_secret_key';
    });

    afterAll(() => {
        process.env = origEnv;
    });

    test('GET /api/messages/:supportRequestId allows owner CUSTOMER and blocks other CUSTOMER (403)', async () => {
        SupportRequest.findById.mockResolvedValue({
            _id: validRequestId,
            customerId: 'cust-1',
        });
        Message.find.mockReturnValue({
            populate: jest.fn().mockReturnValue({
                sort: jest.fn().mockResolvedValue([
                    { _id: 'msg-1', message: 'Hello support!', senderId: { name: 'Customer', role: 'CUSTOMER' } },
                ]),
            }),
        });

        mockAuthenticatedUser('cust-1', 'CUSTOMER');
        const okRes = await request(app)
            .get(`/api/messages/${validRequestId}`)
            .set('Authorization', `Bearer ${makeToken('cust-1', 'CUSTOMER')}`);
        expect(okRes.statusCode).toBe(200);
        expect(okRes.body.messages).toHaveLength(1);

        mockAuthenticatedUser('cust-2', 'CUSTOMER');
        const forbiddenRes = await request(app)
            .get(`/api/messages/${validRequestId}`)
            .set('Authorization', `Bearer ${makeToken('cust-2', 'CUSTOMER')}`);
        expect(forbiddenRes.statusCode).toBe(403);
    });

    test('POST /api/messages/:supportRequestId saves message for AGENT and emits via io', async () => {
        mockAuthenticatedUser('agent-1', 'AGENT');
        SupportRequest.findById.mockResolvedValue({
            _id: validRequestId,
            customerId: 'cust-1',
        });
        const savedMsg = {
            _id: 'msg-99',
            supportRequestId: validRequestId,
            senderId: { _id: 'agent-1', name: 'Agent User', role: 'AGENT' },
            message: 'We have approved your return.',
        };
        Message.create.mockResolvedValue(savedMsg);
        Message.findById.mockReturnValue({
            populate: jest.fn().mockResolvedValue(savedMsg),
        });

        const mockEmit = jest.fn();
        const mockTo = jest.fn().mockReturnValue({ emit: mockEmit });
        app.set('io', { to: mockTo });

        const res = await request(app)
            .post(`/api/messages/${validRequestId}`)
            .set('Authorization', `Bearer ${makeToken('agent-1', 'AGENT')}`)
            .send({ message: 'We have approved your return.' });

        expect(res.statusCode).toBe(201);
        expect(res.body.messageData.message).toBe('We have approved your return.');
        expect(mockTo).toHaveBeenCalledWith(`request:${validRequestId}`);
        expect(mockEmit).toHaveBeenCalledWith('receive_message', savedMsg);
        app.set('io', null);
    });

    test('initSocket attaches Socket.IO server cleanly and rejects unauthenticated sockets', async () => {
        const httpServer = http.createServer(app);
        const io = initSocket(httpServer);

        expect(io).toBeDefined();
        expect(typeof io.use).toBe('function');

        // Invoke default namespace Socket.IO auth middleware with an unauthenticated socket
        const mockSocket = { handshake: { auth: {}, headers: {} } };
        const nextFn = jest.fn();
        await io.of('/')._fns[0](mockSocket, nextFn);
        expect(nextFn).toHaveBeenCalledWith(expect.any(Error));

        await io.close();
    });
});
