import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../api/axios';
import Layout from '../../components/Layout';
import StatusBadge from '../../components/StatusBadge';

export default function ReportIssuePage() {
  const [searchParams] = useSearchParams();
  const preselectedOrder = searchParams.get('orderId') || '';

  const [orders, setOrders] = useState([]);
  const [requests, setRequests] = useState([]);
  const [orderId, setOrderId] = useState(preselectedOrder);
  const [issueCategory, setIssueCategory] = useState('DELIVERY');
  const [reason, setReason] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  const loadData = async () => {
    try {
      const [ordersRes, reqsRes] = await Promise.all([
        api.get('/orders/my'),
        api.get('/support/my'),
      ]);
      setOrders(ordersRes.data.orders || []);
      setRequests(
        (reqsRes.data.requests || []).filter((r) => r.requestType === 'ISSUE')
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load support history.');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      await api.post('/support', {
        orderId: orderId || undefined,
        requestType: 'ISSUE',
        issueCategory,
        reason,
        description,
      });
      setReason('');
      setDescription('');
      setSuccess('Issue reported successfully! You can chat with an agent on the Chat page.');
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to report issue.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Layout title="Report an Issue">
      <div className="row g-4">
        <div className="col-lg-6">
          <div className="se-card p-4">
            <h3 className="h5 fw-bold mb-3">Report Delivery, Payment or Product Issue</h3>

            {success && <div className="alert alert-success">{success}</div>}
            {error && <div className="alert alert-danger">{error}</div>}

            <form onSubmit={handleSubmit}>
              <div className="mb-3">
                <label className="form-label fw-semibold" htmlFor="issueCat">
                  Issue Category
                </label>
                <select
                  id="issueCat"
                  className="form-select"
                  value={issueCategory}
                  onChange={(e) => setIssueCategory(e.target.value)}
                >
                  <option value="DELIVERY">Delivery Issue</option>
                  <option value="PAYMENT">Payment Issue</option>
                  <option value="PRODUCT">Product Issue</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>

              <div className="mb-3">
                <label className="form-label fw-semibold" htmlFor="issueOrder">
                  Related Order (Optional)
                </label>
                <select
                  id="issueOrder"
                  className="form-select"
                  value={orderId}
                  onChange={(e) => setOrderId(e.target.value)}
                >
                  <option value="">-- No specific order --</option>
                  {orders.map((ord) => (
                    <option key={ord._id} value={ord.orderId}>
                      {ord.orderId} – {ord.products?.map((p) => p.name).join(', ')} (₹{ord.totalAmount})
                    </option>
                  ))}
                </select>
              </div>

              <div className="mb-3">
                <label className="form-label fw-semibold" htmlFor="issueReason">
                  Subject / Summary
                </label>
                <input
                  id="issueReason"
                  type="text"
                  className="form-control"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g., Delayed delivery or payment deducted twice"
                  minLength={3}
                  required
                />
              </div>

              <div className="mb-3">
                <label className="form-label fw-semibold" htmlFor="issueDesc">
                  Details
                </label>
                <textarea
                  id="issueDesc"
                  rows={4}
                  className="form-control"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Provide details so an agent can help you quickly..."
                  minLength={5}
                  required
                />
              </div>

              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? 'Submitting...' : 'Submit Issue'}
              </button>
            </form>
          </div>
        </div>

        <div className="col-lg-6">
          <div className="se-card p-4">
            <h3 className="h5 fw-bold mb-3">My Reported Issues</h3>
            {requests.length === 0 ? (
              <p className="text-muted mb-0">No issues reported yet.</p>
            ) : (
              <div className="list-group list-group-flush">
                {requests.map((req) => (
                  <div key={req._id} className="list-group-item px-0">
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <strong>
                        [{req.issueCategory}] {req.reason}
                      </strong>
                      <StatusBadge status={req.status} />
                    </div>
                    <p className="small text-muted mb-1">{req.description}</p>
                    <small className="text-secondary">
                      {req.orderId?.orderId ? `Order: ${req.orderId.orderId} • ` : ''}
                      {new Date(req.createdAt).toLocaleString()}
                    </small>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
