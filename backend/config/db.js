const dns = require('dns');

// On some Windows setups, Node's c-ares resolver defaults to loopback (127.0.0.1),
// which causes `querySrv ECONNREFUSED` for mongodb+srv:// Atlas URIs.
// Configure fallback DNS BEFORE requiring mongoose so the MongoDB driver picks it up.
const currentDns = dns.getServers();
const onlyLoopback =
    currentDns.length > 0 &&
    currentDns.every((ip) => ip === '127.0.0.1' || ip === '::1');
if (onlyLoopback) {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
}

const mongoose = require('mongoose');

/**
 * Connects to MongoDB Atlas using MONGO_URI from environment variables
 * and targets the `shopease_db` database.
 */
const connectDB = async () => {
    try {
        if (!process.env.MONGO_URI) {
            throw new Error('MONGO_URI is not defined in environment variables');
        }

        const conn = await mongoose.connect(process.env.MONGO_URI, {
            dbName: 'shopease_db',
        });

        console.log(`MongoDB Connected Successfully: ${conn.connection.host} (DB: ${conn.connection.name})`);
        return conn;
    } catch (error) {
        console.error('MongoDB Connection Failed:', error.message);
        process.exit(1);
    }
};

module.exports = connectDB;

