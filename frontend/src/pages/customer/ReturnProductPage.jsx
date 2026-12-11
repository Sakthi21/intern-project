import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../api/axios';
import Layout from '../../components/Layout';
import StatusBadge from '../../components/StatusBadge';

export default function ReturnProductPage() {
  const [searchParams] = useSearchParams();
  const preselectedOrder = searchParams.get('orderId') || '';

  const [orders, setOrders] = useState([]);
  const [requests, setRequests] = useState([]);
  const [orderId, setOrderId] = useState(preselectedOrder);
  const [reason, setReason] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  const loadData = async () => {
    try {
      const [ordersRes, reqsRes] = await Promise.all([
        api.get('/orders/my'),
        api.get('/support/my'),
      ]);
      const loadedOrders = ordersRes.data.orders || [];
      setOrders(loadedOrders);
      if (!orderId && loadedOrders.length > 0) {
        setOrderId(preselectedOrder || loadedOrders[0].orderId);
      }
      setRequests(
        (reqsRes.data.requests || []).filter((r) => r.requestType === 'RETURN')
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load orders.');
    } finally {
      setLoading(false);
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
        orderId,
        requestType: 'RETURN',
        issueCategory: 'RETURN',
        reason,
        description,
      });
      setReason('');
      setDescription('');
      setSuccess('Return request submitted successfully! A support agent will review it.');
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit return request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Layout title="Return Product">
      <div className="row g-4">
        <div className="col-lg-6">
          <div className="se-card p-4">
            <h3 className="h5 fw-bold mb-3">Submit Return Request</h3>

            {success && <div className="alert alert-success">{success}</div>}
            {error && <div className="alert alert-danger">{error}</div>}

            {loading ? (
              <div className="spinner-border text-primary" role="status" />
            ) : (
              <form onSubmit={handleSubmit}>
                <div className="mb-3">
                  <label className="form-label fw-semibold" htmlFor="returnOrder">
                    Select Your Order
                  </label>
                  <select
                    id="returnOrder"
                    className="form-select"
                    value={orderId}
                    onChange={(e) => setOrderId(e.target.value)}
                    required
                  >
                    <option value="">-- Choose an order --</option>
                    {orders.map((ord) => (
                      <option key={ord._id} value={ord.orderId}>
                        {ord.orderId} – {ord.products?.map((p) => p.name).join(', ')} (₹{ord.totalAmount})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="mb-3">
                  <label className="form-label fw-semibold" htmlFor="returnReason">
                    Reason for Return
                  </label>
                  <input
                    id="returnReason"
                    type="text"
                    className="form-control"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g., Defective product / Wrong item delivered"
                    minLength={3}
                    required
                  />
                </div>

                <div className="mb-3">
                  <label className="form-label fw-semibold" htmlFor="returnDesc">
                    Description
                  </label>
                  <textarea
                    id="returnDesc"
                    rows={4}
                    className="form-control"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe the issue with the product..."
                    minLength={5}
                    required
                  />
                </div>

                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Submitting...' : 'Submit Return Request'}
                </button>
              </form>
            )}
          </div>
        </div>

        <div className="col-lg-6">
          <div className="se-card p-4">
            <h3 className="h5 fw-bold mb-3">My Return Requests</h3>
            {requests.length === 0 ? (
              <p className="text-muted mb-0">No return requests submitted yet.</p>
            ) : (
              <div className="list-group list-group-flush">
                {requests.map((req) => (
                  <div key={req._id} className="list-group-item px-0">
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <strong>{req.orderId?.orderId || 'Order'} – {req.reason}</strong>
                      <StatusBadge status={req.status} />
                    </div>
                    <p className="small text-muted mb-1">{req.description}</p>
                    <small className="text-secondary">
                      Submitted {new Date(req.createdAt).toLocaleString()}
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
