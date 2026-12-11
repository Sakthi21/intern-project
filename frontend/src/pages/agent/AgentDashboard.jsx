import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import Layout from '../../components/Layout';
import StatusBadge from '../../components/StatusBadge';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

export default function AgentDashboard() {
  const { user, token } = useAuth();
  const [stats, setStats] = useState({
    totalRequests: 0,
    pendingRequests: 0,
    inProgressRequests: 0,
    resolvedRequests: 0,
  });
  const [requests, setRequests] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [messages, setMessages] = useState([]);
  const [replyText, setReplyText] = useState('');
  const [loading, setLoading] = useState(true);
  const [suggesting, setSuggesting] = useState(false);
  const [sending, setSending] = useState(false);
  const [updatingId, setUpdatingId] = useState('');
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(false);

  const socketRef = useRef(null);
  const chatEndRef = useRef(null);

  const loadDashboard = async () => {
    try {
      const params = {};
      if (statusFilter) params.status = statusFilter;
      if (typeFilter) params.requestType = typeFilter;

      const [statsRes, reqsRes] = await Promise.all([
        api.get('/support/agent/dashboard'),
        api.get('/support', { params }),
      ]);
      setStats(statsRes.data.stats || {});
      const list = reqsRes.data.requests || [];
      setRequests(list);
      if (!selectedId && list.length > 0) {
        setSelectedId(list[0]._id);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load agent dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [statusFilter, typeFilter]);

  useEffect(() => {
    if (!token) return;
    const socket = io(SOCKET_URL, { auth: { token } });
    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('receive_message', (incoming) => {
      setMessages((prev) => {
        if (prev.some((m) => m._id === incoming._id)) return prev;
        return [...prev, incoming];
      });
    });

    return () => {
      socket.disconnect();
    };
  }, [token]);

  useEffect(() => {
    if (!selectedId) return;
    const loadChat = async () => {
      try {
        const res = await api.get(`/messages/${selectedId}`);
        setMessages(res.data.messages || []);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load chat messages.');
      }
    };
    loadChat();

    if (socketRef.current) {
      socketRef.current.emit('join_request', selectedId);
    }
    return () => {
      if (socketRef.current) {
        socketRef.current.emit('leave_request', selectedId);
      }
    };
  }, [selectedId, connected]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleStatusChange = async (id, nextStatus) => {
    setError('');
    setSuccess('');
    setUpdatingId(id);
    try {
      await api.patch(`/support/${id}/status`, { status: nextStatus });
      setSuccess(`Support request updated to ${nextStatus.replaceAll('_', ' ')}.`);
      await loadDashboard();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update status.');
    } finally {
      setUpdatingId('');
    }
  };

  const handleGenerateSuggestion = async () => {
    if (!selectedId) return;
    setError('');
    setSuggesting(true);
    try {
      const res = await api.post('/ai/suggest-reply', { supportRequestId: selectedId });
      setReplyText(res.data.suggestion || '');
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'AI suggestion is unavailable right now. Please type your reply manually.'
      );
    } finally {
      setSuggesting(false);
    }
  };

  const handleSendReply = async (e) => {
    e.preventDefault();
    if (!selectedId || !replyText.trim()) return;
    setError('');
    setSending(true);

    const payload = { supportRequestId: selectedId, message: replyText.trim() };
    if (socketRef.current && socketRef.current.connected) {
      socketRef.current.emit('send_message', payload, (ack) => {
        setSending(false);
        if (ack?.success) {
          setReplyText('');
        } else {
          setError(ack?.message || 'Failed to send reply.');
        }
      });
    } else {
      try {
        const res = await api.post(`/messages/${selectedId}`, { message: replyText.trim() });
        setMessages((prev) => [...prev, res.data.messageData]);
        setReplyText('');
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to send reply.');
      } finally {
        setSending(false);
      }
    }
  };

  const activeRequest = requests.find((r) => r._id === selectedId);

  return (
    <Layout title="Agent Dashboard">
      {success && <div className="alert alert-success">{success}</div>}
      {error && <div className="alert alert-danger">{error}</div>}

      <div className="row g-3 mb-4">
        <div className="col-6 col-md-3">
          <div className="se-card p-3">
            <div className="text-muted small">Total Requests</div>
            <div className="h2 fw-bold mb-0">{stats.totalRequests}</div>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="se-card p-3">
            <div className="text-muted small">Pending</div>
            <div className="h2 fw-bold text-warning mb-0">{stats.pendingRequests}</div>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="se-card p-3">
            <div className="text-muted small">In Progress</div>
            <div className="h2 fw-bold text-info mb-0">{stats.inProgressRequests}</div>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="se-card p-3">
            <div className="text-muted small">Resolved</div>
            <div className="h2 fw-bold text-success mb-0">{stats.resolvedRequests}</div>
          </div>
        </div>
      </div>

      <div className="row g-4">
        <div className="col-xl-7">
          <div className="se-card p-3">
            <div className="d-flex flex-wrap gap-2 justify-content-between align-items-center mb-3">
              <h3 className="h5 fw-bold mb-0">Customer Support & Return Requests</h3>
              <div className="d-flex gap-2">
                <select
                  className="form-select form-select-sm"
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                >
                  <option value="">All Types</option>
                  <option value="RETURN">Returns</option>
                  <option value="ISSUE">Issues</option>
                </select>
                <select
                  className="form-select form-select-sm"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="">All Statuses</option>
                  <option value="PENDING">Pending</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="APPROVED">Approved</option>
                  <option value="REJECTED">Rejected</option>
                  <option value="RESOLVED">Resolved</option>
                </select>
              </div>
            </div>

            {loading ? (
              <div className="text-center py-4">
                <div className="spinner-border text-primary" role="status" />
              </div>
            ) : requests.length === 0 ? (
              <p className="text-muted mb-0">No support requests match the current filter.</p>
            ) : (
              <div className="table-responsive">
                <table className="table table-sm align-middle mb-0">
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th>Type / Order</th>
                      <th>Reason</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {requests.map((req) => (
                      <tr
                        key={req._id}
                        className={req._id === selectedId ? 'table-primary' : ''}
                      >
                        <td>
                          <div className="fw-semibold small">{req.customerId?.name || 'Customer'}</div>
                          <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                            {req.customerId?.email}
                          </div>
                        </td>
                        <td>
                          <span className="badge bg-light text-dark border me-1">
                            {req.requestType}
                          </span>
                          <div className="small text-muted">
                            {req.orderId?.orderId || req.issueCategory}
                          </div>
                        </td>
                        <td>
                          <div className="small fw-semibold">{req.reason}</div>
                          <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                            {req.description?.slice(0, 60)}
                            {req.description?.length > 60 ? '...' : ''}
                          </div>
                        </td>
                        <td>
                          <StatusBadge status={req.status} />
                        </td>
                        <td>
                          <div className="d-flex flex-wrap gap-1">
                            <button
                              type="button"
                              className="btn btn-outline-primary btn-sm"
                              onClick={() => setSelectedId(req._id)}
                            >
                              Chat
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline-info btn-sm"
                              disabled={updatingId === req._id}
                              onClick={() => handleStatusChange(req._id, 'IN_PROGRESS')}
                            >
                              In Progress
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline-success btn-sm"
                              disabled={updatingId === req._id}
                              onClick={() =>
                                handleStatusChange(
                                  req._id,
                                  req.requestType === 'RETURN' ? 'APPROVED' : 'RESOLVED'
                                )
                              }
                            >
                              {req.requestType === 'RETURN' ? 'Accept' : 'Resolve'}
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline-danger btn-sm"
                              disabled={updatingId === req._id}
                              onClick={() => handleStatusChange(req._id, 'REJECTED')}
                            >
                              Reject
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="col-xl-5">
          <div className="se-card p-3">
            <div className="d-flex justify-content-between align-items-center pb-2 mb-3 border-bottom">
              <div>
                <h3 className="h6 fw-bold mb-0">
                  {activeRequest ? `Chat: ${activeRequest.reason}` : 'Select a Ticket'}
                </h3>
                {activeRequest && (
                  <small className="text-muted">
                    {activeRequest.customerId?.name} • {activeRequest.orderId?.orderId || activeRequest.issueCategory}
                  </small>
                )}
              </div>
              <span className={`badge ${connected ? 'bg-success' : 'bg-secondary'}`}>
                {connected ? 'Live' : 'Offline'}
              </span>
            </div>

            {!activeRequest ? (
              <p className="text-muted">Click "Chat" on any support request to view messages and AI suggestions.</p>
            ) : (
              <>
                <div className="se-chat-box mb-3" style={{ height: '300px' }}>
                  {messages.length === 0 ? (
                    <p className="text-muted text-center my-5">No messages in this ticket yet.</p>
                  ) : (
                    messages.map((msg) => {
                      const senderId = msg.senderId?._id || msg.senderId;
                      const isSelf = senderId === user?.id;
                      return (
                        <div
                          key={msg._id}
                          className={`se-chat-bubble ${isSelf ? 'self' : 'other'}`}
                        >
                          <div className="small fw-semibold mb-1">
                            {isSelf ? 'You (Agent)' : `${msg.senderId?.name || 'Customer'}`}
                          </div>
                          <div>{msg.message}</div>
                        </div>
                      );
                    })
                  )}
                  <div ref={chatEndRef} />
                </div>

                <div className="mb-2 d-flex justify-content-between align-items-center">
                  <label className="form-label small fw-semibold mb-0" htmlFor="agentReplyBox">
                    Reply (edit AI suggestion before sending)
                  </label>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={handleGenerateSuggestion}
                    disabled={suggesting}
                  >
                    {suggesting ? 'Generating...' : 'AI Reply Suggestion'}
                  </button>
                </div>

                <form onSubmit={handleSendReply}>
                  <textarea
                    id="agentReplyBox"
                    rows={3}
                    className="form-control mb-2"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write a reply or generate an AI suggestion above..."
                    required
                  />
                  <button
                    type="submit"
                    className="btn btn-primary w-100"
                    disabled={sending}
                  >
                    {sending ? 'Sending...' : 'Send Reply'}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
