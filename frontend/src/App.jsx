import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';

// Pages
import Login from './pages/Login';
import GuestForm from './pages/GuestForm';
import GuestSuccess from './pages/GuestSuccess';
import AdminDashboard from './pages/AdminDashboard';
import SecurityDashboard from './pages/SecurityDashboard';
import PimpinanDashboard from './pages/PimpinanDashboard';
import GuestList from './pages/GuestList';
import IdentityDepositPage from './pages/IdentityDepositPage';
import SecurityBookPage from './pages/SecurityBookPage';
import MeetingRoomsPage from './pages/MeetingRoomsPage';
import ReportsPage from './pages/ReportsPage';
import AiAnalysisPage from './pages/AiAnalysisPage';
import MasterBuildingsPage from './pages/MasterBuildingsPage';
import MasterFloorsPage from './pages/MasterFloorsPage';
import MasterAreasPage from './pages/MasterAreasPage';
import MasterSecurityOfficersPage from './pages/MasterSecurityOfficersPage';
import UserManagementPage from './pages/UserManagementPage';
import AuditLogsPage from './pages/AuditLogsPage';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught:", error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 40, fontFamily: 'var(--font-main)', background: '#fef2f2', minHeight: '100vh', color: '#991b1b' }}>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: 12 }}>Terjadi Kesalahan di Frontend</h2>
          <pre style={{ background: '#fff', padding: 16, borderRadius: 8, border: '1px solid #fecaca', whiteSpace: 'pre-wrap', fontSize: '0.875rem' }}>
            {this.state.error?.toString()}
          </pre>
          <button onClick={() => { sessionStorage.clear(); localStorage.clear(); window.location.href = '/guest-form'; }} style={{ marginTop: 16, padding: '8px 16px', background: '#dc2626', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600 }}>
            Reset & Ke Form Tamu
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const APP_MODE = import.meta.env.VITE_APP_MODE || 'all'; // 'all' | 'guest' | 'portal'

const getRoleHome = (role) => {
  if (role === 'admin') return '/admin/dashboard';
  if (role === 'security') return '/security/dashboard';
  if (role === 'pimpinan') return '/pimpinan/dashboard';
  return APP_MODE === 'portal' ? '/login' : '/guest-form';
};

const RoleRoute = ({ allowedRoles, children }) => {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={getRoleHome(user.role)} replace />;
  }
  return children;
};

const RootRedirect = () => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8fafc', color: '#64748b', fontFamily: 'var(--font-main)' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ width: 36, height: 36, border: '3px solid #cbd5e1', borderTopColor: '#047857', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 12px' }}></div>
          <p style={{ fontSize: '0.875rem', fontWeight: 500 }}>Memuat sistem buku tamu...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to={APP_MODE === 'portal' ? '/login' : '/guest-form'} replace />;
  }

  if (user.role === 'admin') return <Navigate to="/admin/dashboard" replace />;
  if (user.role === 'security') return <Navigate to="/security/dashboard" replace />;
  if (user.role === 'pimpinan') return <Navigate to="/pimpinan/dashboard" replace />;
  return <Navigate to={APP_MODE === 'portal' ? '/login' : '/guest-form'} replace />;
};

function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          {APP_MODE === 'guest' ? (
            <Routes>
              <Route path="/" element={<GuestForm />} />
              <Route path="/guest-form" element={<GuestForm />} />
              <Route path="/guest-success" element={<GuestSuccess />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          ) : (
            <Routes>
              {APP_MODE === 'all' && (
                <>
                  <Route path="/guest-form" element={<GuestForm />} />
                  <Route path="/guest-success" element={<GuestSuccess />} />
                </>
              )}
              <Route path="/login" element={<Login />} />

              {/* Root Redirect based on role */}
              <Route path="/" element={<RootRedirect />} />

              {/* Protected Application Routes */}
              <Route element={<Layout />}>
                <Route
                  path="/admin/dashboard"
                  element={
                    <RoleRoute allowedRoles={['admin']}>
                      <AdminDashboard />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/security/dashboard"
                  element={
                    <RoleRoute allowedRoles={['security']}>
                      <SecurityDashboard />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/pimpinan/dashboard"
                  element={
                    <RoleRoute allowedRoles={['pimpinan']}>
                      <PimpinanDashboard />
                    </RoleRoute>
                  }
                />

                <Route
                  path="/guests"
                  element={
                    <RoleRoute allowedRoles={['admin', 'security', 'pimpinan']}>
                      <GuestList />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/deposits"
                  element={
                    <RoleRoute allowedRoles={['admin', 'security', 'pimpinan']}>
                      <IdentityDepositPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/security-book"
                  element={
                    <RoleRoute allowedRoles={['admin', 'security', 'pimpinan']}>
                      <SecurityBookPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/meeting-rooms"
                  element={
                    <RoleRoute allowedRoles={['admin', 'security', 'pimpinan']}>
                      <MeetingRoomsPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/reports"
                  element={
                    <RoleRoute allowedRoles={['admin', 'pimpinan']}>
                      <ReportsPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/ai-analysis"
                  element={
                    <RoleRoute allowedRoles={['admin', 'pimpinan']}>
                      <AiAnalysisPage />
                    </RoleRoute>
                  }
                />

                <Route
                  path="/admin/buildings"
                  element={
                    <RoleRoute allowedRoles={['admin']}>
                      <MasterBuildingsPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/admin/floors"
                  element={
                    <RoleRoute allowedRoles={['admin']}>
                      <MasterFloorsPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/admin/areas"
                  element={
                    <RoleRoute allowedRoles={['admin']}>
                      <MasterAreasPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/admin/security-officers"
                  element={
                    <RoleRoute allowedRoles={['admin']}>
                      <MasterSecurityOfficersPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/admin/users"
                  element={
                    <RoleRoute allowedRoles={['admin']}>
                      <UserManagementPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/admin/audit-logs"
                  element={
                    <RoleRoute allowedRoles={['admin']}>
                      <AuditLogsPage />
                    </RoleRoute>
                  }
                />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          )}
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
