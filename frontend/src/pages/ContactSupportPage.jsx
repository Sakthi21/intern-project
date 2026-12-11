import { Link } from 'react-router-dom';
import Layout from '../components/Layout';

export default function ContactSupportPage() {
  return (
    <Layout title="Contact Support">
      <div className="row g-4">
        <div className="col-lg-6">
          <div className="se-card p-4 h-100">
            <h3 className="h5 fw-bold mb-3">Customer Care Helpline</h3>
            <p className="text-muted">
              Need direct assistance from our support desk? Reach us using the contact details below.
            </p>

            <div className="p-3 rounded bg-light border mb-3">
              <div className="mb-2">
                <strong>Phone:</strong> 1800-XXX-XXXX
              </div>
              <div>
                <strong>Working Hours:</strong> Monday–Saturday, 9 AM–6 PM.
              </div>
            </div>

            <div className="alert alert-info mb-0">
              Note: <code>1800-XXX-XXXX</code> is a placeholder helpline number. In-app voice and video calling are not enabled.
            </div>
          </div>
        </div>

        <div className="col-lg-6">
          <div className="se-card p-4 h-100">
            <h3 className="h5 fw-bold mb-3">Online Support Channels</h3>
            <p className="text-muted">
              Get instant answers or connect with an available support agent online:
            </p>
            <div className="d-flex flex-column gap-2">
              <Link to="/customer/ai-assistant" className="btn btn-primary">
                Ask ShopEase AI Assistant
              </Link>
              <Link to="/customer/chat" className="btn btn-outline-primary">
                Chat with Human Agent
              </Link>
              <Link to="/customer/report-issue" className="btn btn-outline-secondary">
                Report Delivery / Payment / Product Issue
              </Link>
              <Link to="/customer/return" className="btn btn-outline-secondary">
                Request a Product Return
              </Link>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
