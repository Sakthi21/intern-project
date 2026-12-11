import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const ROLE_LINKS = {
  CUSTOMER: [
    { to: '/customer', label: 'Dashboard', end: true },
    { to: '/customer/orders', label: 'My Orders' },
    { to: '/customer/return', label: 'Return Product' },
    { to: '/customer/report-issue', label: 'Report an Issue' },
    { to: '/customer/chat', label: 'Chat with Agent' },
    { to: '/customer/ai-assistant', label: 'AI Assistant' },
    { to: '/customer/contact', label: 'Contact Support' },
    { to: '/profile', label: 'Profile' },
  ],
  AGENT: [
    { to: '/agent', label: 'Agent Dashboard', end: true },
    { to: '/profile', label: 'Profile' },
  ],
  ADMIN: [
    { to: '/admin', label: 'Admin Dashboard', end: true },
    { to: '/profile', label: 'Profile' },
  ],
};

export default function Layout({ title, children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const links = ROLE_LINKS[user?.role] || [];

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="d-flex flex-column flex-lg-row min-vh-100">
      <aside className="se-sidebar p-3 d-flex flex-column justify-content-between">
        <div>
          <div className="mb-4 pb-3 border-bottom border-secondary">
            <h4 className="fw-bold text-white mb-0">ShopEase</h4>
            <small className="text-secondary">AI Support Portal</small>
          </div>

          <nav className="nav flex-column">
            {links.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="pt-3 border-top border-secondary mt-4">
          <div className="small text-light fw-semibold">{user?.name}</div>
          <div className="small text-secondary mb-2">{user?.role}</div>
          <button
            type="button"
            className="btn btn-outline-light btn-sm w-100"
            onClick={handleLogout}
          >
            Sign Out
          </button>
        </div>
      </aside>

      <main className="flex-grow-1 p-3 p-md-4">
        <header className="d-flex justify-content-between align-items-center mb-4 pb-2 border-bottom">
          <h2 className="h4 fw-bold mb-0">{title}</h2>
          <span className="badge bg-light text-dark border">
            {user?.email}
          </span>
        </header>
        {children}
      </main>
    </div>
  );
}
