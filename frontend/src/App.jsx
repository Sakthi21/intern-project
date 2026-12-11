import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import ProtectedRoute, { getDefaultRouteForRole } from './components/ProtectedRoute';

import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ProfilePage from './pages/ProfilePage';
import ContactSupportPage from './pages/ContactSupportPage';

import CustomerDashboard from './pages/customer/CustomerDashboard';
import MyOrdersPage from './pages/customer/MyOrdersPage';
import ReturnProductPage from './pages/customer/ReturnProductPage';
import ReportIssuePage from './pages/customer/ReportIssuePage';
import ChatWithAgentPage from './pages/customer/ChatWithAgentPage';
import AiAssistantPage from './pages/customer/AiAssistantPage';

import AgentDashboard from './pages/agent/AgentDashboard';
import AdminDashboard from './pages/admin/AdminDashboard';

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      <Route
        path="/profile"
        element={
          <ProtectedRoute allowedRoles={['CUSTOMER', 'AGENT', 'ADMIN']}>
            <ProfilePage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/customer"
        element={
          <ProtectedRoute allowedRoles={['CUSTOMER']}>
            <CustomerDashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/customer/orders"
        element={
          <ProtectedRoute allowedRoles={['CUSTOMER']}>
            <MyOrdersPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/customer/return"
        element={
          <ProtectedRoute allowedRoles={['CUSTOMER']}>
            <ReturnProductPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/customer/report-issue"
        element={
          <ProtectedRoute allowedRoles={['CUSTOMER']}>
            <ReportIssuePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/customer/chat"
        element={
          <ProtectedRoute allowedRoles={['CUSTOMER']}>
            <ChatWithAgentPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/customer/ai-assistant"
        element={
          <ProtectedRoute allowedRoles={['CUSTOMER']}>
            <AiAssistantPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/customer/contact"
        element={
          <ProtectedRoute allowedRoles={['CUSTOMER']}>
            <ContactSupportPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/agent"
        element={
          <ProtectedRoute allowedRoles={['AGENT']}>
            <AgentDashboard />
          </ProtectedRoute>
        }
      />

      <Route
        path="/admin"
        element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <AdminDashboard />
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<HomeRedirect />} />
    </Routes>
  );
}
