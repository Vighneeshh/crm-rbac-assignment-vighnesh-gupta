import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import type { ReactNode } from 'react';
import { AuthProvider, useAuth } from './auth';
import { ToastProvider } from './components/Toast';
import { Layout } from './components/Layout';
import { Login } from './pages/Login';
import { Leads } from './pages/Leads';
import { Templates } from './pages/Templates';
import { Team } from './pages/Team';
import { Activity } from './pages/Activity';

function RequireAuth({ children }: { children: ReactNode }) {
  const { me, loading } = useAuth();
  if (loading) return <p className="muted center pad">Loading…</p>;
  return me ? children : <Navigate to="/login" replace />;
}

/** UI convenience only: the API enforces owner-only access on these endpoints. */
function OwnerOnly({ children }: { children: ReactNode }) {
  const { me } = useAuth();
  return me?.isOwner ? children : <Navigate to="/leads" replace />;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route
              element={
                <RequireAuth>
                  <Layout />
                </RequireAuth>
              }
            >
              <Route path="/leads" element={<Leads />} />
              <Route path="/templates" element={<OwnerOnly><Templates /></OwnerOnly>} />
              <Route path="/team" element={<OwnerOnly><Team /></OwnerOnly>} />
              <Route path="/activity" element={<OwnerOnly><Activity /></OwnerOnly>} />
            </Route>
            <Route path="*" element={<Navigate to="/leads" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
