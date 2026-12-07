import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../auth';
import { VISIBILITY_SHORT, PERMISSION_SHORT } from '../labels';

export function Layout() {
  const { me, logout, showRestricted, setShowRestricted } = useAuth();
  if (!me) return null;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">◆</span>
          <span>{me.org.name}</span>
        </div>
        <nav>
          <NavLink to="/leads">Leads</NavLink>
          {me.isOwner && (
            <>
              <NavLink to="/templates">Permission templates</NavLink>
              <NavLink to="/team">Team</NavLink>
              <NavLink to="/activity">Activity log</NavLink>
            </>
          )}
        </nav>
        <div className="topbar-right">
          <label className="switch" title="Show buttons you don't have permission for, to see the server reject them">
            <input type="checkbox" checked={showRestricted} onChange={(e) => setShowRestricted(e.target.checked)} />
            <span>Show restricted actions</span>
          </label>
          <div className="user-chip">
            <div className="user-name">{me.name}</div>
            <div className="user-role">{me.isOwner ? 'Owner' : (me.template?.name ?? 'No template')}</div>
          </div>
          <button className="btn btn-ghost" onClick={logout}>
            Log out
          </button>
        </div>
      </header>

      <div className="access-bar">
        <strong>Your access:</strong>
        {me.permissions.length === 0 ? (
          <span className="pill pill-muted">No permissions. Ask your owner to assign a template.</span>
        ) : (
          <>
            {me.permissions.map((p) => (
              <span key={p} className="pill">
                {PERMISSION_SHORT[p]}
              </span>
            ))}
            <span className="pill pill-blue">Sees: {VISIBILITY_SHORT[me.leadVisibility]}</span>
            {me.hiddenFields.map((f) => (
              <span key={f} className="pill pill-warn">
                {f} hidden
              </span>
            ))}
          </>
        )}
      </div>

      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
