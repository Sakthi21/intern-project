import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/axios';
import Layout from '../../components/Layout';
import StatusBadge from '../../components/StatusBadge';

export default function MyOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadOrders = async () => {
      try {
        const res = await api.get('/orders/my');
        setOrders(res.data.orders || []);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load your orders.');
      } finally {
        setLoading(false);
      }
    };
    loadOrders();
  }, []);

  return (
    <Layout title="My Orders">
      {error && <div className="alert alert-danger">{error}</div>}

      <div className="se-card p-3">
        {loading ? (
          <div className="text-center py-4">
            <div className="spinner-border text-primary" role="status" />
          </div>
        ) : orders.length === 0 ? (
          <p className="text-muted mb-0">You have no orders yet.</p>
        ) : (
          <div className="table-responsive">
            <table className="table align-middle mb-0">
              <thead>
                <tr>
                  <th>Order ID</th>
                  <th>Products</th>
                  <th>Amount</th>
                  <th>Purchase Date</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order._id}>
                    <td className="fw-bold">{order.orderId}</td>
                    <td>
                      {order.products?.map((p, i) => (
                        <div key={i}>
                          {p.name} (x{p.quantity}) – ₹{p.price}
                        </div>
                      ))}
                    </td>
                    <td className="fw-semibold">₹{order.totalAmount}</td>
                    <td>{new Date(order.purchaseDate).toLocaleDateString()}</td>
                    <td>
                      <StatusBadge status={order.orderStatus} />
                    </td>
                    <td>
                      <div className="d-flex gap-2">
                        <Link
                          to={`/customer/return?orderId=${order.orderId}`}
                          className="btn btn-sm btn-outline-warning"
                        >
                          Return
                        </Link>
                        <Link
                          to={`/customer/report-issue?orderId=${order.orderId}`}
                          className="btn btn-sm btn-outline-secondary"
                        >
                          Report Issue
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Layout>
  );
}
