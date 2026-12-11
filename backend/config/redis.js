const { createClient } = require('redis');

const FAQ_CACHE_TTL = 600; // 10 minutes in seconds
const FAQ_CACHE_PREFIX = 'faqs:';

let redisClient = null;
let redisAvailable = false;

/**
 * Connects to Redis using REDIS_URL.
 * If REDIS_URL is not configured or connection fails, the app continues
 * without crashing and falls back to MongoDB.
 */
const connectRedis = async () => {
    const redisUrl = process.env.REDIS_URL;

    if (!redisUrl) {
        console.warn('REDIS_URL not configured. Running without Redis cache (MongoDB fallback active).');
        redisAvailable = false;
        return null;
    }

    try {
        redisClient = createClient({
            url: redisUrl,
            socket: {
                connectTimeout: 5000,
                reconnectStrategy: (retries) => {
                    // Stop aggressive retries after 3 attempts so the app stays responsive
                    if (retries >= 3) {
                        return false;
                    }
                    return Math.min(retries * 500, 2000);
                },
            },
        });

        redisClient.on('ready', () => {
            redisAvailable = true;
            console.log('Redis Connected Successfully');
        });

        redisClient.on('end', () => {
            redisAvailable = false;
        });

        redisClient.on('error', (err) => {
            redisAvailable = false;
            console.warn('Redis unavailable (falling back to MongoDB):', err.message);
        });

        await redisClient.connect();
        redisAvailable = redisClient.isReady;
        return redisClient;
    } catch (error) {
        redisAvailable = false;
        redisClient = null;
        console.warn('Redis connection failed (falling back to MongoDB):', error.message);
        return null;
    }
};

/**
 * Gracefully closes the Redis connection if open.
 */
const disconnectRedis = async () => {
    if (redisClient && redisClient.isOpen) {
        try {
            await redisClient.quit();
        } catch (error) {
            console.warn('Redis disconnect warning:', error.message);
        }
    }
    redisAvailable = false;
    redisClient = null;
};

/**
 * Returns current Redis status for health checks.
 */
const getRedisStatus = () => {
    if (!process.env.REDIS_URL) {
        return 'not_configured';
    }
    return redisAvailable && redisClient?.isReady ? 'connected' : 'unavailable';
};

/**
 * Reads and parses a cached JSON value from Redis.
 * Returns null on cache miss or Redis error.
 */
const getCache = async (key) => {
    if (!redisAvailable || !redisClient?.isReady) {
        return null;
    }

    try {
        const cached = await redisClient.get(key);
        return cached ? JSON.parse(cached) : null;
    } catch (error) {
        console.warn(`Redis getCache error for key "${key}":`, error.message);
        return null;
    }
};

/**
 * Stores a JSON-serializable value in Redis with a TTL (default 10 minutes).
 * Returns true if stored, false otherwise.
 */
const setCache = async (key, value, ttlSeconds = FAQ_CACHE_TTL) => {
    if (!redisAvailable || !redisClient?.isReady) {
        return false;
    }

    try {
        await redisClient.set(key, JSON.stringify(value), { EX: ttlSeconds });
        return true;
    } catch (error) {
        console.warn(`Redis setCache error for key "${key}":`, error.message);
        return false;
    }
};

/**
 * Deletes one or more exact cache keys.
 */
const deleteCache = async (...keys) => {
    if (!redisAvailable || !redisClient?.isReady || keys.length === 0) {
        return false;
    }

    try {
        await redisClient.del(keys);
        return true;
    } catch (error) {
        console.warn('Redis deleteCache error:', error.message);
        return false;
    }
};

/**
 * Invalidates all cached keys matching a prefix (e.g. "faqs:").
 */
const invalidateCachePrefix = async (prefix = FAQ_CACHE_PREFIX) => {
    if (!redisAvailable || !redisClient?.isReady) {
        return false;
    }

    try {
        const keysToDelete = [];
        for await (const entry of redisClient.scanIterator({ MATCH: `${prefix}*`, COUNT: 100 })) {
            if (Array.isArray(entry)) {
                keysToDelete.push(...entry);
            } else if (entry) {
                keysToDelete.push(entry);
            }
        }

        if (keysToDelete.length > 0) {
            await redisClient.del(keysToDelete);
        }
        return true;
    } catch (error) {
        console.warn(`Redis invalidateCachePrefix error for "${prefix}":`, error.message);
        return false;
    }
};

module.exports = {
    FAQ_CACHE_TTL,
    FAQ_CACHE_PREFIX,
    connectRedis,
    disconnectRedis,
    getRedisStatus,
    getCache,
    setCache,
    deleteCache,
    invalidateCachePrefix,
};
