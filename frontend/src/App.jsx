import React, { Component, Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, ROLES, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import { Loading, Mascot } from './ui/kit';

const HomePage = lazy(() => import('./pages/HomePage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const EmployeeDetailPage = lazy(() => import('./pages/EmployeeDetailPage'));
const ReportPage = lazy(() => import('./pages/ReportPage'));
const TeamViewPage = lazy(() => import('./pages/TeamViewPage'));
const PolicyQAPage = lazy(() => import('./pages/PolicyQAPage'));
const OnboardingPage = lazy(() => import('./pages/OnboardingPage'));
const MySpacePage = lazy(() => import('./pages/MySpacePage'));
const EmployeeManagementPage = lazy(() => import('./pages/EmployeeManagementPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const ModelPage = lazy(() => import('./pages/ModelPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="grain flex min-h-screen items-center justify-center bg-night p-6">
        <div className="card-raised max-w-md p-8 text-center">
          <Mascot size={96} mood="worried" className="mx-auto" />
          <h1 className="mt-4 font-display text-lg">This page broke</h1>
          <p className="mt-2 text-[13px] text-haze">Something went wrong while drawing the page. Your data is safe.</p>
          <p className="mt-3 break-words rounded-lg bg-night p-3 text-left font-mono text-[11px] text-coral">{String(this.state.error.message || this.state.error)}</p>
          <div className="mt-5 flex justify-center gap-3">
            <button className="btn-primary" onClick={() => window.location.reload()}>Reload</button>
            <button className="btn-ghost" onClick={() => { window.location.href = '/'; }}>Home</button>
          </div>
        </div>
      </div>
    );
  }
}

const HR = [ROLES.HR_STAFF, ROLES.HR_ADMIN];
const ALL = [ROLES.EMPLOYEE, ROLES.HR_STAFF, ROLES.HR_ADMIN];
const ADMIN = [ROLES.HR_ADMIN];

function Page({ roles, children, bare }) {
  const inner = <Suspense fallback={<Loading />}>{children}</Suspense>;
  return <ProtectedRoute allowedRoles={roles}>{bare ? inner : <Layout>{inner}</Layout>}</ProtectedRoute>;
}

function Home() {
  const { user } = useAuth();
  if (user) return <Navigate to={user.role === ROLES.EMPLOYEE ? '/me' : '/dashboard'} replace />;
  return <Navigate to="/" replace />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <ToastProvider>
            <Suspense fallback={<div className="min-h-screen bg-night"><Loading /></div>}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/start" element={<Home />} />
                <Route path="/dashboard" element={<Page roles={HR}><DashboardPage /></Page>} />
                <Route path="/employees/:id" element={<Page roles={HR}><EmployeeDetailPage /></Page>} />
                <Route path="/employees/:id/report" element={<Page roles={HR} bare><ReportPage /></Page>} />
                <Route path="/teams" element={<Page roles={HR}><TeamViewPage /></Page>} />
                <Route path="/onboarding" element={<Page roles={HR}><OnboardingPage /></Page>} />
                <Route path="/me" element={<Page roles={ALL}><MySpacePage /></Page>} />
                <Route path="/policy" element={<Page roles={ALL}><PolicyQAPage /></Page>} />
                <Route path="/model" element={<Page roles={ALL}><ModelPage /></Page>} />
                <Route path="/admin/employees" element={<Page roles={ADMIN}><EmployeeManagementPage /></Page>} />
                <Route path="/admin/settings" element={<Page roles={ADMIN}><AdminPage /></Page>} />
                <Route path="*" element={<Suspense fallback={null}><NotFoundPage /></Suspense>} />
              </Routes>
            </Suspense>
          </ToastProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
