import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../auth';

const DEMO_PASSWORD = 'Password@123';

const DEMO_ACCOUNTS = [
  { org: 'Acme Realty', email: 'owner@acme.test', role: 'Owner (full access, manages templates)' },
  { org: 'Acme Realty', email: 'meera@acme.test', role: 'Manager: all leads, delete, export' },
  { org: 'Acme Realty', email: 'rohan@acme.test', role: 'Senior Caller: assigned leads, can create' },
  { org: 'Acme Realty', email: 'asha@acme.test', role: 'Junior Caller: assigned leads, view/edit' },
  { org: 'Acme Realty', email: 'vikram@acme.test', role: 'Junior Caller' },
  { org: 'Acme Realty', email: 'tara@acme.test', role: 'Intern: own + unassigned, contact details hidden' },
  { org: 'Acme Realty', email: 'neel@acme.test', role: 'New joiner: no template yet' },
  { org: 'Globex Solar', email: 'owner@globex.test', role: 'Owner of a different organisation' },
  { org: 'Globex Solar', email: 'sam@globex.test', role: 'Sales Rep' },
];

export function Login() {
  const { me, login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (me) return <Navigate to="/leads" replace />;

  const submit = async (e?: FormEvent, override?: { email: string; password: string }) => {
    e?.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(override?.email ?? email, override?.password ?? password);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="brand brand-lg">
          <span className="brand-mark">◆</span> CRM Access Control
        </div>
        <p className="muted">Configurable roles &amp; permissions for a multi-tenant CRM.</p>
        <form onSubmit={submit} className="form">
          <label>
            Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
          </label>
          <label>
            Password
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          {error && <div className="form-error">{error}</div>}
          <button className="btn btn-primary" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>

      <div className="login-card demo-card">
        <h3>Demo accounts</h3>
        <p className="muted small">
          Password for every account: <code>{DEMO_PASSWORD}</code>. Click one to sign in.
        </p>
        <ul className="demo-list">
          {DEMO_ACCOUNTS.map((a) => (
            <li key={a.email}>
              <button
                className="demo-account"
                disabled={busy}
                onClick={() => submit(undefined, { email: a.email, password: DEMO_PASSWORD })}
              >
                <span className="demo-email">{a.email}</span>
                <span className="demo-role">
                  <span className="pill pill-muted">{a.org}</span> {a.role}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
