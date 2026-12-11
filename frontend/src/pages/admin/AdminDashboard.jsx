import { useEffect, useState } from 'react';
import api from '../../api/axios';
import Layout from '../../components/Layout';

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [agents, setAgents] = useState([]);
  const [faqs, setFaqs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Agent form state
  const [agentName, setAgentName] = useState('');
  const [agentEmail, setAgentEmail] = useState('');
  const [agentPassword, setAgentPassword] = useState('');
  const [savingAgent, setSavingAgent] = useState(false);

  // FAQ form state
  const [editingFaqId, setEditingFaqId] = useState('');
  const [faqQuestion, setFaqQuestion] = useState('');
  const [faqAnswer, setFaqAnswer] = useState('');
  const [faqCategory, setFaqCategory] = useState('General');
  const [savingFaq, setSavingFaq] = useState(false);
  const [syncingVectors, setSyncingVectors] = useState(false);

  const loadAll = async () => {
    try {
      const [statsRes, agentsRes, faqsRes] = await Promise.all([
        api.get('/admin/stats'),
        api.get('/admin/agents'),
        api.get('/faqs'),
      ]);
      setStats(statsRes.data.stats);
      setAgents(agentsRes.data.agents || []);
      setFaqs(faqsRes.data.faqs || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load admin data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleAddAgent = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSavingAgent(true);
    try {
      await api.post('/admin/agents', {
        name: agentName,
        email: agentEmail,
        password: agentPassword,
      });
      setAgentName('');
      setAgentEmail('');
      setAgentPassword('');
      setSuccess('Support agent added successfully.');
      await loadAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add agent.');
    } finally {
      setSavingAgent(false);
    }
  };

  const handleDeleteAgent = async (id) => {
    setError('');
    setSuccess('');
    try {
      await api.delete(`/admin/agents/${id}`);
      setSuccess('Agent removed.');
      await loadAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to remove agent.');
    }
  };

  const handleSaveFaq = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSavingFaq(true);
    try {
      if (editingFaqId) {
        await api.put(`/faqs/${editingFaqId}`, {
          question: faqQuestion,
          answer: faqAnswer,
          category: faqCategory,
        });
        setSuccess('FAQ updated, Redis cache invalidated, and Pinecone synced.');
      } else {
        await api.post('/faqs', {
          question: faqQuestion,
          answer: faqAnswer,
          category: faqCategory,
        });
        setSuccess('FAQ created, Redis cache invalidated, and Pinecone synced.');
      }
      setEditingFaqId('');
      setFaqQuestion('');
      setFaqAnswer('');
      setFaqCategory('General');
      await loadAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save FAQ.');
    } finally {
      setSavingFaq(false);
    }
  };

  const handleEditFaq = (faq) => {
    setEditingFaqId(faq._id);
    setFaqQuestion(faq.question);
    setFaqAnswer(faq.answer);
    setFaqCategory(faq.category || 'General');
  };

  const handleDeleteFaq = async (id) => {
    setError('');
    setSuccess('');
    try {
      await api.delete(`/faqs/${id}`);
      setSuccess('FAQ deleted and cache invalidated.');
      await loadAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete FAQ.');
    }
  };

  const handleSyncVectors = async () => {
    setError('');
    setSuccess('');
    setSyncingVectors(true);
    try {
      const res = await api.post('/faqs/sync-vectors');
      setSuccess(res.data.message);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to sync vectors.');
    } finally {
      setSyncingVectors(false);
    }
  };

  return (
    <Layout title="Admin Dashboard">
      {success && <div className="alert alert-success">{success}</div>}
      {error && <div className="alert alert-danger">{error}</div>}

      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status" />
        </div>
      ) : (
        <>
          <div className="row g-3 mb-4">
            <div className="col-6 col-lg-3">
              <div className="se-card p-3">
                <div className="text-muted small">Total Customers</div>
                <div className="h2 fw-bold mb-0">{stats?.totalCustomers ?? 0}</div>
              </div>
            </div>
            <div className="col-6 col-lg-3">
              <div className="se-card p-3">
                <div className="text-muted small">Total Agents</div>
                <div className="h2 fw-bold text-primary mb-0">{stats?.totalAgents ?? 0}</div>
              </div>
            </div>
            <div className="col-6 col-lg-3">
              <div className="se-card p-3">
                <div className="text-muted small">Support Requests</div>
                <div className="h2 fw-bold text-warning mb-0">
                  {stats?.totalSupportRequests ?? 0}
                </div>
              </div>
            </div>
            <div className="col-6 col-lg-3">
              <div className="se-card p-3">
                <div className="text-muted small">Orders / FAQs</div>
                <div className="h2 fw-bold text-success mb-0">
                  {stats?.totalOrders ?? 0} / {stats?.totalFaqs ?? 0}
                </div>
              </div>
            </div>
          </div>

          {stats?.breakdown && (
            <div className="se-card p-3 mb-4 d-flex flex-wrap gap-3 align-items-center justify-content-between">
              <div className="d-flex flex-wrap gap-2 align-items-center">
                <span className="fw-semibold small text-muted">Request Status Breakdown:</span>
                <span className="badge bg-warning text-dark">Pending: {stats.breakdown.pending}</span>
                <span className="badge bg-info text-dark">In Progress: {stats.breakdown.inProgress}</span>
                <span className="badge bg-primary">Approved: {stats.breakdown.approved}</span>
                <span className="badge bg-danger">Rejected: {stats.breakdown.rejected}</span>
                <span className="badge bg-success">Resolved: {stats.breakdown.resolved}</span>
              </div>

              {stats?.integrations && (
                <div className="d-flex flex-wrap gap-2 align-items-center">
                  <span className="fw-semibold small text-muted">Integrations:</span>
                  <span
                    className={`badge ${
                      stats.integrations.redis === 'connected' ? 'bg-success' : 'bg-secondary'
                    }`}
                  >
                    Redis: {stats.integrations.redis}
                  </span>
                  <span
                    className={`badge ${
                      stats.integrations.geminiConfigured ? 'bg-success' : 'bg-warning text-dark'
                    }`}
                  >
                    Gemini Key: {stats.integrations.geminiConfigured ? 'Configured' : 'Not Set'}
                  </span>
                  <span
                    className={`badge ${
                      stats.integrations.pineconeConfigured ? 'bg-success' : 'bg-warning text-dark'
                    }`}
                  >
                    Pinecone: {stats.integrations.pineconeConfigured ? 'Configured' : 'Not Set'}
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="row g-4">
            <div className="col-lg-5">
              <div className="se-card p-3 mb-4">
                <h3 className="h5 fw-bold mb-3">Add Support Agent</h3>
                <form onSubmit={handleAddAgent}>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold" htmlFor="agentName">
                      Name
                    </label>
                    <input
                      id="agentName"
                      type="text"
                      className="form-control form-control-sm"
                      value={agentName}
                      onChange={(e) => setAgentName(e.target.value)}
                      minLength={2}
                      required
                    />
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold" htmlFor="agentEmail">
                      Email
                    </label>
                    <input
                      id="agentEmail"
                      type="email"
                      className="form-control form-control-sm"
                      value={agentEmail}
                      onChange={(e) => setAgentEmail(e.target.value)}
                      required
                    />
                  </div>
                  <div className="mb-3">
                    <label className="form-label small fw-semibold" htmlFor="agentPassword">
                      Password
                    </label>
                    <input
                      id="agentPassword"
                      type="password"
                      className="form-control form-control-sm"
                      value={agentPassword}
                      onChange={(e) => setAgentPassword(e.target.value)}
                      minLength={6}
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    className="btn btn-primary btn-sm"
                    disabled={savingAgent}
                  >
                    {savingAgent ? 'Creating...' : 'Create Agent'}
                  </button>
                </form>
              </div>

              <div className="se-card p-3">
                <h3 className="h5 fw-bold mb-3">Manage Agents ({agents.length})</h3>
                {agents.length === 0 ? (
                  <p className="text-muted small mb-0">No agents found.</p>
                ) : (
                  <div className="table-responsive">
                    <table className="table table-sm align-middle mb-0">
                      <thead>
                        <tr>
                          <th>Name</th>
                          <th>Email</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {agents.map((ag) => (
                          <tr key={ag._id}>
                            <td className="fw-semibold">{ag.name}</td>
                            <td className="small text-muted">{ag.email}</td>
                            <td className="text-end">
                              <button
                                type="button"
                                className="btn btn-outline-danger btn-sm"
                                onClick={() => handleDeleteAgent(ag._id)}
                              >
                                Remove
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            <div className="col-lg-7">
              <div className="se-card p-3 mb-4">
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <h3 className="h5 fw-bold mb-0">
                    {editingFaqId ? 'Edit FAQ' : 'Add New FAQ'}
                  </h3>
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm"
                    onClick={handleSyncVectors}
                    disabled={syncingVectors}
                  >
                    {syncingVectors ? 'Syncing...' : 'Sync FAQs to Pinecone'}
                  </button>
                </div>

                <form onSubmit={handleSaveFaq}>
                  <div className="row g-2 mb-2">
                    <div className="col-md-8">
                      <label className="form-label small fw-semibold" htmlFor="faqQ">
                        Question
                      </label>
                      <input
                        id="faqQ"
                        type="text"
                        className="form-control form-control-sm"
                        value={faqQuestion}
                        onChange={(e) => setFaqQuestion(e.target.value)}
                        minLength={5}
                        required
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold" htmlFor="faqCat">
                        Category
                      </label>
                      <input
                        id="faqCat"
                        type="text"
                        className="form-control form-control-sm"
                        value={faqCategory}
                        onChange={(e) => setFaqCategory(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                  <div className="mb-3">
                    <label className="form-label small fw-semibold" htmlFor="faqA">
                      Answer
                    </label>
                    <textarea
                      id="faqA"
                      rows={3}
                      className="form-control form-control-sm"
                      value={faqAnswer}
                      onChange={(e) => setFaqAnswer(e.target.value)}
                      minLength={5}
                      required
                    />
                  </div>
                  <div className="d-flex gap-2">
                    <button
                      type="submit"
                      className="btn btn-primary btn-sm"
                      disabled={savingFaq}
                    >
                      {savingFaq
                        ? 'Saving...'
                        : editingFaqId
                        ? 'Update FAQ'
                        : 'Add FAQ'}
                    </button>
                    {editingFaqId && (
                      <button
                        type="button"
                        className="btn btn-outline-secondary btn-sm"
                        onClick={() => {
                          setEditingFaqId('');
                          setFaqQuestion('');
                          setFaqAnswer('');
                          setFaqCategory('General');
                        }}
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </form>
              </div>

              <div className="se-card p-3">
                <h3 className="h5 fw-bold mb-3">Knowledge Base FAQs ({faqs.length})</h3>
                {faqs.length === 0 ? (
                  <p className="text-muted small mb-0">No FAQs added yet.</p>
                ) : (
                  <div className="list-group list-group-flush">
                    {faqs.map((faq) => (
                      <div key={faq._id} className="list-group-item px-0">
                        <div className="d-flex justify-content-between align-items-start gap-2">
                          <div>
                            <span className="badge bg-light text-dark border me-2">
                              {faq.category}
                            </span>
                            <strong className="small">{faq.question}</strong>
                            <p className="small text-muted mb-0 mt-1">{faq.answer}</p>
                          </div>
                          <div className="d-flex gap-1 flex-shrink-0">
                            <button
                              type="button"
                              className="btn btn-outline-primary btn-sm"
                              onClick={() => handleEditFaq(faq)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline-danger btn-sm"
                              onClick={() => handleDeleteFaq(faq._id)}
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </Layout>
  );
}
