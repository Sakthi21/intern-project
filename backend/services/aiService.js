const { GoogleGenAI } = require('@google/genai');
const { Pinecone } = require('@pinecone-database/pinecone');

const DEFAULT_EMBEDDING_MODEL = 'gemini-embedding-001';
const DEFAULT_EMBEDDING_DIMENSION = 768;
const DEFAULT_CHAT_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_MIN_SCORE = 0.45;

const HUMAN_AGENT_FALLBACK_MESSAGE =
    'I could not find verified ShopEase FAQ policy details for your question. Please contact a human support agent via "Chat with Agent" or call 1800-XXX-XXXX (Monday–Saturday, 9 AM–6 PM).';

const hasGeminiConfig = () => Boolean(process.env.GEMINI_API_KEY);
const hasPineconeConfig = () =>
    Boolean(process.env.PINECONE_API_KEY && process.env.PINECONE_INDEX);

const getGeminiClient = () => {
    if (!hasGeminiConfig()) {
        const err = new Error('GEMINI_API_KEY is not configured');
        err.statusCode = 503;
        throw err;
    }
    return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
};

const getPineconeIndex = () => {
    if (!hasPineconeConfig()) {
        const err = new Error('PINECONE_API_KEY or PINECONE_INDEX is not configured');
        err.statusCode = 503;
        throw err;
    }
    const pc = new Pinecone({ apiKey: process.env.PINECONE_API_KEY });
    return pc.index(process.env.PINECONE_INDEX);
};

/**
 * Generates a vector embedding for the given text using Gemini.
 */
const generateEmbedding = async (text) => {
    const ai = getGeminiClient();
    const model = process.env.GEMINI_EMBEDDING_MODEL || DEFAULT_EMBEDDING_MODEL;
    const outputDimensionality =
        Number(process.env.GEMINI_EMBEDDING_DIMENSION) || DEFAULT_EMBEDDING_DIMENSION;

    const response = await ai.models.embedContent({
        model,
        contents: text,
        config: { outputDimensionality },
    });

    const values = response?.embeddings?.[0]?.values;
    if (!Array.isArray(values) || values.length === 0) {
        const err = new Error('Gemini returned an empty embedding vector');
        err.statusCode = 502;
        throw err;
    }

    return values;
};

/**
 * Generates an embedding for an FAQ and stores/updates it in Pinecone.
 * Fails gracefully so MongoDB FAQ operations still succeed if AI keys are missing.
 */
const upsertFaqVector = async (faq) => {
    if (!hasGeminiConfig() || !hasPineconeConfig()) {
        return { synced: false, reason: 'AI or Pinecone credentials not configured' };
    }

    try {
        const textToEmbed = `Question: ${faq.question}\nCategory: ${faq.category}\nAnswer: ${faq.answer}`;
        const embedding = await generateEmbedding(textToEmbed);
        const index = getPineconeIndex();

        await index.upsert({
            records: [
                {
                    id: faq._id.toString(),
                    values: embedding,
                    metadata: {
                        faqId: faq._id.toString(),
                        question: faq.question,
                        answer: faq.answer,
                        category: faq.category,
                    },
                },
            ],
        });

        return { synced: true };
    } catch (error) {
        console.warn('Pinecone upsert warning:', error.message);
        return { synced: false, reason: error.message };
    }
};

/**
 * Removes an FAQ vector from Pinecone by FAQ ID.
 */
const deleteFaqVector = async (faqId) => {
    if (!hasPineconeConfig()) {
        return { synced: false, reason: 'Pinecone credentials not configured' };
    }

    try {
        const index = getPineconeIndex();
        await index.deleteOne({ id: faqId.toString() });
        return { synced: true };
    } catch (error) {
        console.warn('Pinecone delete warning:', error.message);
        return { synced: false, reason: error.message };
    }
};

/**
 * Embeds a query and searches Pinecone for the most relevant FAQs.
 */
const searchRelevantFaqs = async (queryText, topK = 3, minScore = DEFAULT_MIN_SCORE) => {
    const queryVector = await generateEmbedding(queryText);
    const index = getPineconeIndex();

    const searchResult = await index.query({
        vector: queryVector,
        topK,
        includeMetadata: true,
    });

    const matches = (searchResult?.matches || []).filter((match) => {
        const hasMetadata = Boolean(match?.metadata?.question && match?.metadata?.answer);
        const passesScore = match.score === undefined || match.score >= minScore;
        return hasMetadata && passesScore;
    });

    return matches.map((match) => ({
        id: match.id,
        score: match.score,
        question: match.metadata.question,
        answer: match.metadata.answer,
        category: match.metadata.category || 'General',
    }));
};

/**
 * RAG Workflow for Customer AI Assistant:
 * 1. Embed user question with Gemini
 * 2. Search Pinecone for relevant FAQs
 * 3. If none found, recommend contacting a human agent without inventing policies
 * 4. Otherwise send retrieved FAQ context + question to Gemini to generate an answer
 */
const askAiAssistant = async (question) => {
    const relevantFaqs = await searchRelevantFaqs(question, 3, DEFAULT_MIN_SCORE);

    if (relevantFaqs.length === 0) {
        return {
            answer: HUMAN_AGENT_FALLBACK_MESSAGE,
            matchedFaqs: [],
            grounded: false,
            fallbackToHuman: true,
        };
    }

    const contextBlock = relevantFaqs
        .map(
            (faq, idx) =>
                `FAQ ${idx + 1} (${faq.category}):\nQ: ${faq.question}\nA: ${faq.answer}`
        )
        .join('\n\n');

    const prompt = [
        'You are the ShopEase AI Customer Support Assistant.',
        'Strict Rules:',
        '1. Answer ONLY using the ShopEase FAQ Context provided below.',
        '2. NEVER invent, guess, or assume company policies, refund timelines, fees, or warranties not stated in the context.',
        '3. If the context does not clearly answer the question, tell the customer to contact a human support agent via "Chat with Agent" or call 1800-XXX-XXXX (Monday–Saturday, 9 AM–6 PM).',
        '4. Keep the response concise, polite, and easy to understand.',
        '',
        '--- ShopEase FAQ Context ---',
        contextBlock,
        '----------------------------',
        '',
        `Customer Question: ${question}`,
    ].join('\n');

    const ai = getGeminiClient();
    const model = process.env.GEMINI_MODEL || DEFAULT_CHAT_MODEL;
    const response = await ai.models.generateContent({
        model,
        contents: prompt,
    });

    const answerText = response?.text?.trim();
    if (!answerText) {
        const err = new Error('Gemini returned an empty response');
        err.statusCode = 502;
        throw err;
    }

    return {
        answer: answerText,
        matchedFaqs: relevantFaqs,
        grounded: true,
        fallbackToHuman: false,
    };
};

/**
 * Generates an editable draft reply suggestion for support agents
 * based on the support request details, chat history, and any relevant FAQs.
 */
const suggestAgentReply = async ({ supportRequest, messages = [] }) => {
    let relevantFaqs = [];
    if (hasGeminiConfig() && hasPineconeConfig()) {
        try {
            const searchQuery = `${supportRequest.issueCategory} ${supportRequest.reason} ${supportRequest.description}`;
            relevantFaqs = await searchRelevantFaqs(searchQuery, 2, DEFAULT_MIN_SCORE);
        } catch (err) {
            console.warn('FAQ retrieval skipped for agent suggestion:', err.message);
        }
    }

    const faqContext =
        relevantFaqs.length > 0
            ? relevantFaqs
                  .map((f, i) => `FAQ ${i + 1}: ${f.question} -> ${f.answer}`)
                  .join('\n')
            : 'No matching FAQ policy retrieved.';

    const conversationHistory =
        messages.length > 0
            ? messages
                  .slice(-8)
                  .map((m) => `${m.senderId?.role || 'USER'}: ${m.message}`)
                  .join('\n')
            : 'No chat messages yet.';

    const orderSummary = supportRequest.orderId?.orderId
        ? `Order ${supportRequest.orderId.orderId} (Status: ${supportRequest.orderId.orderStatus}, Amount: ₹${supportRequest.orderId.totalAmount})`
        : 'No linked order';

    const prompt = [
        'You are assisting a ShopEase human customer support agent by drafting a reply they can edit before sending.',
        'Strict Rules:',
        '1. Write a polite, clear, helpful reply addressed to the customer.',
        '2. Do NOT invent unverified policies, compensation, or deadlines not present in the FAQ Context or request details.',
        '3. Keep it concise (2–4 sentences).',
        '',
        `Request Type: ${supportRequest.requestType}`,
        `Category: ${supportRequest.issueCategory}`,
        `Current Status: ${supportRequest.status}`,
        `Order: ${orderSummary}`,
        `Reason: ${supportRequest.reason}`,
        `Description: ${supportRequest.description}`,
        '',
        'Relevant FAQ Context:',
        faqContext,
        '',
        'Recent Conversation:',
        conversationHistory,
        '',
        'Draft reply for the agent:',
    ].join('\n');

    const ai = getGeminiClient();
    const model = process.env.GEMINI_MODEL || DEFAULT_CHAT_MODEL;
    const response = await ai.models.generateContent({
        model,
        contents: prompt,
    });

    const suggestion = response?.text?.trim();
    if (!suggestion) {
        const err = new Error('Gemini returned an empty reply suggestion');
        err.statusCode = 502;
        throw err;
    }

    return {
        suggestion,
        matchedFaqs: relevantFaqs,
    };
};

module.exports = {
    HUMAN_AGENT_FALLBACK_MESSAGE,
    hasGeminiConfig,
    hasPineconeConfig,
    generateEmbedding,
    upsertFaqVector,
    deleteFaqVector,
    searchRelevantFaqs,
    askAiAssistant,
    suggestAgentReply,
};
