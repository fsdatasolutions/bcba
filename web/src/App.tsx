import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AppLayout } from './components/AppLayout';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { DashboardPage } from './pages/DashboardPage';
import { NewClientPage } from './pages/NewClientPage';
import { ClientProfilePage } from './pages/ClientProfilePage';
import { SessionsPage } from './pages/SessionsPage';
import { AuditLogPage } from './pages/AuditLogPage';
import { SettingsPage } from './pages/SettingsPage';
import { useAuth } from './context/AuthContext';

function LayoutWrapper({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute>
      <AppLayout>{children}</AppLayout>
    </ProtectedRoute>
  );
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  if (user && user.role !== 'ADMIN') return <Navigate to="/dashboard" replace />;
  return <LayoutWrapper>{children}</LayoutWrapper>;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route path="/dashboard" element={<LayoutWrapper><DashboardPage /></LayoutWrapper>} />
          <Route path="/clients/new" element={<LayoutWrapper><NewClientPage /></LayoutWrapper>} />
          <Route path="/clients/:id/sessions" element={<LayoutWrapper><SessionsPage /></LayoutWrapper>} />
          <Route path="/clients/:id" element={<LayoutWrapper><ClientProfilePage /></LayoutWrapper>} />

          {/* Admin-only routes */}
          <Route path="/admin/audit" element={<AdminRoute><AuditLogPage /></AdminRoute>} />
          <Route path="/admin/settings" element={<AdminRoute><SettingsPage /></AdminRoute>} />

          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
