import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/axios';
import Layout from '../../components/Layout';

export default function AiAssistantPage() {
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState([]);
  const [faqs, setFaqs] = useState([]);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadFaqs = async () => {
      try {
        const res = await api.get('/faqs');
        setFaqs(res.data.faqs || []);
      } catch {
        // Non-blocking
      }
    };
    loadFaqs();
  }, []);

  const askQuestion = async (promptText) => {
    const q = (promptText ?? question).trim();
    if (!q) return;

    setError('');
    setAsking(true);
    setHistory((prev) => [...prev, { role: 'user', text: q }]);
    if (!promptText) setQuestion('');

    try {
      const res = await api.post('/ai/ask', { question: q });
      setHistory((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.data.answer,
          matchedFaqs: res.data.matchedFaqs || [],
          fallbackToHuman: res.data.fallbackToHuman,
        },
      ]);
    } catch (err) {
      const fallbackMsg =
        err.response?.data?.message ||
        'AI Assistant is temporarily unavailable. Please contact a human agent.';
      setError(fallbackMsg);
      setHistory((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: fallbackMsg,
          fallbackToHuman: true,
        },
      ]);
    } finally {
      setAsking(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    askQuestion();
  };

  return (
    <Layout title="AI Support Assistant">
      <div className="row g-4">
        <div className="col-lg-8">
          <div className="se-card p-3">
            <h3 className="h5 fw-bold mb-2">Ask ShopEase AI (RAG Powered)</h3>
            <p className="small text-muted mb-3">
              Answers are grounded strictly in ShopEase's verified FAQ knowledge base. If an answer isn't available, we'll direct you to a human agent.
            </p>

            {error && <div className="alert alert-warning">{error}</div>}

            <div className="se-chat-box mb-3">
              {history.length === 0 ? (
                <div className="text-center text-muted my-5">
                  Ask a question about returns, refunds, delivery, or support hours!
                </div>
              ) : (
                history.map((item, idx) => (
                  <div
                    key={idx}
                    className={`se-chat-bubble ${item.role === 'user' ? 'self' : 'other'}`}
                  >
                    <div className="small fw-semibold mb-1">
                      {item.role === 'user' ? 'You' : 'ShopEase AI'}
                    </div>
                    <div style={{ whiteSpace: 'pre-wrap' }}>{item.text}</div>

                    {item.matchedFaqs?.length > 0 && (
                      <div className="mt-2 pt-2 border-top small text-muted">
                        <strong>Sources:</strong>{' '}
                        {item.matchedFaqs.map((f) => f.question).join(' | ')}
                      </div>
                    )}

                    {item.fallbackToHuman && (
                      <div className="mt-2 d-flex gap-2">
                        <Link to="/customer/chat" className="btn btn-sm btn-outline-primary">
                          Chat with Agent
                        </Link>
                        <Link to="/customer/contact" className="btn btn-sm btn-outline-secondary">
                          Contact Support
                        </Link>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSubmit} className="d-flex gap-2">
              <input
                type="text"
                className="form-control"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask a question (e.g., What is the return policy?)"
                minLength={3}
                required
              />
              <button type="submit" className="btn btn-primary" disabled={asking}>
                {asking ? 'Thinking...' : 'Ask AI'}
              </button>
            </form>
          </div>
        </div>

        <div className="col-lg-4">
          <div className="se-card p-3">
            <h3 className="h6 fw-bold mb-3">Frequently Asked Questions</h3>
            {faqs.length === 0 ? (
              <p className="small text-muted mb-0">No FAQs available yet.</p>
            ) : (
              <div className="d-flex flex-column gap-2">
                {faqs.map((faq) => (
                  <button
                    key={faq._id}
                    type="button"
                    className="btn btn-light text-start border btn-sm"
                    onClick={() => askQuestion(faq.question)}
                    disabled={asking}
                  >
                    <div className="fw-semibold">{faq.question}</div>
                    <small className="text-muted">{faq.category}</small>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
