const mongoose = require('mongoose');

const faqSchema = new mongoose.Schema(
    {
        question: {
            type: String,
            required: [true, 'FAQ question is required'],
            trim: true,
            minlength: [5, 'Question must be at least 5 characters'],
            maxlength: [500, 'Question cannot exceed 500 characters'],
        },
        answer: {
            type: String,
            required: [true, 'FAQ answer is required'],
            trim: true,
            minlength: [5, 'Answer must be at least 5 characters'],
            maxlength: [3000, 'Answer cannot exceed 3000 characters'],
        },
        category: {
            type: String,
            required: [true, 'FAQ category is required'],
            trim: true,
            default: 'General',
            maxlength: [80, 'Category cannot exceed 80 characters'],
        },
    },
    {
        timestamps: true,
    }
);

module.exports = mongoose.model('FAQ', faqSchema);
