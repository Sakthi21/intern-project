import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { io } from 'socket.io-client';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import Layout from '../../components/Layout';
import StatusBadge from '../../components/StatusBadge';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

export default function ChatWithAgentPage() {
  const { user, token } = useAuth();
  const [requests, setRequests] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(false);

  const socketRef = useRef(null);
  const chatEndRef = useRef(null);

  useEffect(() => {
    const loadRequests = async () => {
      try {
        const res = await api.get('/support/my');
        const list = res.data.requests || [];
        setRequests(list);
        if (list.length > 0) {
          setSelectedId(list[0]._id);
        }
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load support requests.');
      } finally {
        setLoading(false);
      }
    };
    loadRequests();
  }, []);

  useEffect(() => {
    if (!token) return;

    const socket = io(SOCKET_URL, {
      auth: { token },
    });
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

    const loadHistory = async () => {
      setError('');
      try {
        const res = await api.get(`/messages/${selectedId}`);
        setMessages(res.data.messages || []);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load chat history.');
      }
    };
    loadHistory();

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

  const handleSend = async (e) => {
    e.preventDefault();
    if (!text.trim() || !selectedId) return;
    setError('');
    setSending(true);

    const payload = { supportRequestId: selectedId, message: text.trim() };

    if (socketRef.current && socketRef.current.connected) {
      socketRef.current.emit('send_message', payload, (ack) => {
        setSending(false);
        if (ack?.success) {
          setText('');
        } else {
          setError(ack?.message || 'Failed to send message.');
        }
      });
    } else {
      try {
        const res = await api.post(`/messages/${selectedId}`, { message: text.trim() });
        setMessages((prev) => [...prev, res.data.messageData]);
        setText('');
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to send message.');
      } finally {
        setSending(false);
      }
    }
  };

  const activeRequest = requests.find((r) => r._id === selectedId);

  return (
    <Layout title="Chat with Agent">
      {error && <div className="alert alert-danger">{error}</div>}

      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status" />
        </div>
      ) : requests.length === 0 ? (
        <div className="se-card p-4">
          <p className="mb-3">
            You need an active support request (Return or Issue) to start a conversation with an agent.
          </p>
          <div className="d-flex gap-2">
            <Link to="/customer/report-issue" className="btn btn-primary">
              Report an Issue
            </Link>
            <Link to="/customer/return" className="btn btn-outline-primary">
              Request Return
            </Link>
          </div>
        </div>
      ) : (
        <div className="row g-4">
          <div className="col-lg-4">
            <div className="se-card p-3">
              <div className="d-flex justify-content-between align-items-center mb-2">
                <h3 className="h6 fw-bold mb-0">Your Support Tickets</h3>
                <span className={`badge ${connected ? 'bg-success' : 'bg-secondary'}`}>
                  {connected ? 'Live' : 'Offline'}
                </span>
              </div>
              <div className="list-group">
                {requests.map((req) => (
                  <button
                    key={req._id}
                    type="button"
                    className={`list-group-item list-group-item-action ${
                      req._id === selectedId ? 'active' : ''
                    }`}
                    onClick={() => setSelectedId(req._id)}
                  >
                    <div className="d-flex justify-content-between align-items-center">
                      <strong className="small">{req.reason}</strong>
                      <StatusBadge status={req.status} />
                    </div>
                    <div className="small opacity-75">
                      {req.requestType} • {req.orderId?.orderId || req.issueCategory}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="col-lg-8">
            <div className="se-card p-3">
              {activeRequest && (
                <div className="d-flex justify-content-between align-items-center pb-2 mb-3 border-bottom">
                  <div>
                    <h3 className="h6 fw-bold mb-0">{activeRequest.reason}</h3>
                    <small className="text-muted">{activeRequest.description}</small>
                  </div>
                  <StatusBadge status={activeRequest.status} />
                </div>
              )}

              <div className="se-chat-box mb-3">
                {messages.length === 0 ? (
                  <p className="text-muted text-center my-5">
                    No messages yet. Start chatting with our support team below!
                  </p>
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
                          {isSelf ? 'You' : `${msg.senderId?.name || 'Support Agent'} (${msg.senderId?.role || 'AGENT'})`}
                        </div>
                        <div>{msg.message}</div>
                        <div className="small opacity-75 mt-1" style={{ fontSize: '0.75rem' }}>
                          {new Date(msg.createdAt).toLocaleTimeString()}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              <form onSubmit={handleSend} className="d-flex gap-2">
                <input
                  type="text"
                  className="form-control"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Type your message to support..."
                  required
                />
                <button type="submit" className="btn btn-primary" disabled={sending}>
                  {sending ? 'Sending...' : 'Send'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
