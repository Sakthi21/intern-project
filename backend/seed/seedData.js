const dotenv = require('dotenv');
dotenv.config();

const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');
const Order = require('../models/Order');
const FAQ = require('../models/FAQ');
const { createSampleOrdersForCustomer } = require('../utils/seedOrders');
const { upsertFaqVector } = require('../services/aiService');

const STARTER_FAQS = [
    {
        question: 'What is the return policy for ShopEase orders?',
        answer: 'Eligible products can be returned within 7 days of delivery if they are defective, damaged, or not as described. Submit a return request from the Return Product page.',
        category: 'Returns',
    },
    {
        question: 'How long does it take to process a refund after return approval?',
        answer: 'Once a return request is approved by a support agent, refunds are typically processed to your original payment method within 5 to 7 business days.',
        category: 'Payments',
    },
    {
        question: 'How can I report a delayed or damaged delivery?',
        answer: 'Open the Report an Issue page, select the Delivery category, choose your order, and describe the issue so a support agent can assist you.',
        category: 'Delivery',
    },
    {
        question: 'What are ShopEase customer support phone hours?',
        answer: 'You can reach phone support at 1800-XXX-XXXX during working hours: Monday to Saturday, 9 AM to 6 PM.',
        category: 'General',
    },
];

const DEMO_USERS = [
    {
        name: 'ShopEase Customer',
        email: 'customer@shopease.com',
        password: 'password123',
        role: 'CUSTOMER',
    },
    {
        name: 'ShopEase Agent',
        email: 'agent@shopease.com',
        password: 'password123',
        role: 'AGENT',
    },
    {
        name: 'ShopEase Admin',
        email: 'admin@shopease.com',
        password: 'password123',
        role: 'ADMIN',
    },
];

/**
 * Seeds default CUSTOMER, AGENT, ADMIN accounts and sample orders
 * (ORD1001, ORD1002, ORD1003) idempotently into MongoDB Atlas.
 */
const seedDatabase = async () => {
    await connectDB();

    const createdUsers = {};
    for (const demoUser of DEMO_USERS) {
        let user = await User.findOne({ email: demoUser.email });
        if (!user) {
            user = await User.create(demoUser);
            console.log(`Seeded ${demoUser.role}: ${demoUser.email}`);
        } else {
            console.log(`Existing ${demoUser.role} found: ${demoUser.email}`);
        }
        createdUsers[demoUser.role] = user;
    }

    const customer = createdUsers.CUSTOMER;
    const customerOrders = await createSampleOrdersForCustomer(customer._id);
    console.log(`Sample orders ready for ${customer.email}: ${customerOrders.map((o) => o.orderId).join(', ')}`);

    const totalOrders = await Order.countDocuments();
    console.log(`Total orders in shopease_db: ${totalOrders}`);

    const faqCount = await FAQ.countDocuments();
    if (faqCount === 0) {
        await FAQ.insertMany(STARTER_FAQS);
        console.log(`Seeded ${STARTER_FAQS.length} starter FAQs`);
    } else {
        console.log(`Existing FAQs found: ${faqCount}`);
    }

    const allFaqs = await FAQ.find();
    let vectorSynced = 0;
    for (const faq of allFaqs) {
        const res = await upsertFaqVector(faq);
        if (res.synced) vectorSynced += 1;
    }
    console.log(`Pinecone FAQ vectors synced: ${vectorSynced}/${allFaqs.length}`);

    await mongoose.connection.close();
    console.log('Database seeding completed.');
};

if (require.main === module) {
    seedDatabase().catch((err) => {
        console.error('Seeding failed:', err.message);
        process.exit(1);
    });
}

module.exports = { seedDatabase, DEMO_USERS };
