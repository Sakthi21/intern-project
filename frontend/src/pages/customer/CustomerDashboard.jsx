import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/axios';
import Layout from '../../components/Layout';
import StatusBadge from '../../components/StatusBadge';

export default function CustomerDashboard() {
  const [orders, setOrders] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchSummary = async () => {
      try {
        const [ordersRes, reqsRes] = await Promise.all([
          api.get('/orders/my'),
          api.get('/support/my'),
        ]);
        setOrders(ordersRes.data.orders || []);
        setRequests(reqsRes.data.requests || []);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load dashboard data.');
      } finally {
        setLoading(false);
      }
    };
    fetchSummary();
  }, []);

  const openRequests = requests.filter(
    (r) => r.status === 'PENDING' || r.status === 'IN_PROGRESS'
  ).length;
  const resolvedRequests = requests.filter(
    (r) => r.status === 'RESOLVED' || r.status === 'APPROVED'
  ).length;

  return (
    <Layout title="Customer Dashboard">
      {error && <div className="alert alert-danger">{error}</div>}

      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status" />
        </div>
      ) : (
        <>
          <div className="row g-3 mb-4">
            <div className="col-md-4">
              <div className="se-card p-3">
                <div className="text-muted small">My Orders</div>
                <div className="h2 fw-bold mb-1">{orders.length}</div>
                <Link to="/customer/orders" className="small text-decoration-none">
                  View all orders →
                </Link>
              </div>
            </div>

            <div className="col-md-4">
              <div className="se-card p-3">
                <div className="text-muted small">Active Support Requests</div>
                <div className="h2 fw-bold text-warning mb-1">{openRequests}</div>
                <Link to="/customer/chat" className="small text-decoration-none">
                  Open live chat →
                </Link>
              </div>
            </div>

            <div className="col-md-4">
              <div className="se-card p-3">
                <div className="text-muted small">Resolved / Approved</div>
                <div className="h2 fw-bold text-success mb-1">{resolvedRequests}</div>
                <Link to="/customer/ai-assistant" className="small text-decoration-none">
                  Ask AI Assistant →
                </Link>
              </div>
            </div>
          </div>

          <div className="row g-4">
            <div className="col-lg-6">
              <div className="se-card p-3">
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <h3 className="h6 fw-bold mb-0">Recent Orders</h3>
                  <Link to="/customer/orders" className="btn btn-sm btn-outline-primary">
                    View All
                  </Link>
                </div>
                {orders.length === 0 ? (
                  <p className="text-muted mb-0">No orders found.</p>
                ) : (
                  <div className="table-responsive">
                    <table className="table table-sm align-middle mb-0">
                      <thead>
                        <tr>
                          <th>Order ID</th>
                          <th>Product</th>
                          <th>Total</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {orders.slice(0, 5).map((order) => (
                          <tr key={order._id}>
                            <td className="fw-semibold">{order.orderId}</td>
                            <td>{order.products?.map((p) => p.name).join(', ')}</td>
                            <td>₹{order.totalAmount}</td>
                            <td>
                              <StatusBadge status={order.orderStatus} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            <div className="col-lg-6">
              <div className="se-card p-3">
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <h3 className="h6 fw-bold mb-0">Recent Support Requests</h3>
                  <Link to="/customer/report-issue" className="btn btn-sm btn-outline-primary">
                    New Request
                  </Link>
                </div>
                {requests.length === 0 ? (
                  <p className="text-muted mb-0">No support requests submitted yet.</p>
                ) : (
                  <div className="table-responsive">
                    <table className="table table-sm align-middle mb-0">
                      <thead>
                        <tr>
                          <th>Type</th>
                          <th>Reason</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {requests.slice(0, 5).map((req) => (
                          <tr key={req._id}>
                            <td>
                              <span className="badge bg-light text-dark border">
                                {req.requestType}
                              </span>
                            </td>
                            <td>{req.reason}</td>
                            <td>
                              <StatusBadge status={req.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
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
