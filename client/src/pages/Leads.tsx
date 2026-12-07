import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { useToast } from '../components/Toast';
import { LEAD_STATUSES, type Lead, type LeadStatus, type TeamMember } from '../types';
import { LeadForm } from './LeadForm';
import { VISIBILITY_SHORT } from '../labels';

interface LeadList {
  total: number;
  page: number;
  pageSize: number;
  leads: Lead[];
}

const PAGE_SIZE = 10;

export function Leads() {
  const { me, can, showRestricted } = useAuth();
  const toast = useToast();
  const [data, setData] = useState<LeadList | null>(null);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<LeadStatus | ''>('');
  const [assignedTo, setAssignedTo] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Lead | 'new' | null>(null);
  const [error, setError] = useState('');

  /** Visible when allowed, or when the demo switch asks to reveal restricted actions. */
  const show = (p: Parameters<typeof can>[0]) => can(p) || showRestricted;
  const restricted = (p: Parameters<typeof can>[0]) => (can(p) ? '' : ' btn-restricted');

  const params = useCallback(() => {
    const s = new URLSearchParams();
    if (q) s.set('q', q);
    if (status) s.set('status', status);
    if (assignedTo) s.set('assignedTo', assignedTo);
    return s;
  }, [q, status, assignedTo]);

  const load = useCallback(async () => {
    const s = params();
    s.set('page', String(page));
    s.set('pageSize', String(PAGE_SIZE));
    try {
      setData(await api.get<LeadList>(`/leads?${s}`));
      setError('');
    } catch (err) {
      setData(null);
      setError((err as Error).message);
    }
  }, [params, page]);

  useEffect(() => {
    const t = setTimeout(load, 250); // debounce typing in the search box
    return () => clearTimeout(t);
  }, [load]);

  // Reload when permissions change (e.g. the owner edited this user's template).
  const permsKey = me ? `${me.permissions.join()}|${me.leadVisibility}|${me.hiddenFields.join()}|${me.template?.id}` : '';
  useEffect(() => {
    void load();
    api.get<{ users: TeamMember[] }>('/users').then((r) => setTeam(r.users), () => setTeam([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [permsKey]);

  const remove = async (lead: Lead) => {
    if (!confirm(`Delete lead "${lead.name}"? This cannot be undone.`)) return;
    try {
      await api.delete(`/leads/${lead.id}`);
      toast(`Deleted ${lead.name}`, 'success');
      void load();
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  };

  const assign = async (lead: Lead, userId: string) => {
    try {
      await api.patch(`/leads/${lead.id}/assign`, { assignedToId: userId || null });
      toast(`Reassigned ${lead.name}`, 'success');
      void load();
    } catch (err) {
      toast((err as Error).message, 'error');
      void load();
    }
  };

  const exportCsv = async () => {
    try {
      await api.download(`/leads/export?${params()}`, 'leads.csv');
      toast('Export downloaded', 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  };

  const hidden = (lead: Lead, field: 'email' | 'phone') =>
    lead.maskedFields.includes(field) ? <span className="masked">hidden</span> : (lead[field] ?? '—');

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Leads</h1>
          <p className="muted">
            {data ? `${data.total} lead${data.total === 1 ? '' : 's'}` : ''} · showing{' '}
            {me ? VISIBILITY_SHORT[me.leadVisibility] : ''}
          </p>
        </div>
        <div className="actions">
          {show('leads.export') && (
            <button className={`btn${restricted('leads.export')}`} onClick={exportCsv}>
              Export CSV
            </button>
          )}
          {show('leads.create') && (
            <button className={`btn btn-primary${restricted('leads.create')}`} onClick={() => setEditing('new')}>
              + New lead
            </button>
          )}
        </div>
      </div>

      <div className="filters">
        <input
          placeholder="Search name, company, email, phone…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as LeadStatus | '');
            setPage(1);
          }}
        >
          <option value="">All statuses</option>
          {LEAD_STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        {me?.leadVisibility !== 'ASSIGNED' && (
          <select
            value={assignedTo}
            onChange={(e) => {
              setAssignedTo(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Anyone</option>
            <option value="me">Assigned to me</option>
            <option value="unassigned">Unassigned</option>
            {me?.leadVisibility === 'ALL' &&
              team.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
          </select>
        )}
      </div>

      {error ? (
        <div className="empty error-box">{error}</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Company</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Status</th>
                <th>Assigned to</th>
                <th className="right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data?.leads.map((lead) => (
                <tr key={lead.id}>
                  <td className="strong">{lead.name}</td>
                  <td>{lead.company ?? '—'}</td>
                  <td>{hidden(lead, 'email')}</td>
                  <td className="nowrap">{hidden(lead, 'phone')}</td>
                  <td>
                    <span className={`status status-${lead.status.toLowerCase()}`}>{lead.status}</span>
                  </td>
                  <td>
                    {show('leads.assign') ? (
                      <select
                        className={`inline-select${restricted('leads.assign')}`}
                        value={lead.assignedToId ?? ''}
                        onChange={(e) => assign(lead, e.target.value)}
                      >
                        <option value="">Unassigned</option>
                        {team.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      (lead.assignedTo?.name ?? <span className="muted">Unassigned</span>)
                    )}
                  </td>
                  <td className="right nowrap">
                    {show('leads.edit') && (
                      <button className={`btn btn-sm${restricted('leads.edit')}`} onClick={() => setEditing(lead)}>
                        Edit
                      </button>
                    )}
                    {show('leads.delete') && (
                      <button className={`btn btn-sm btn-danger${restricted('leads.delete')}`} onClick={() => remove(lead)}>
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {data?.leads.length === 0 && (
                <tr>
                  <td colSpan={7} className="empty">
                    No leads match.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {data && totalPages > 1 && (
        <div className="pager">
          <button className="btn btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            ← Prev
          </button>
          <span>
            Page {page} of {totalPages}
          </span>
          <button className="btn btn-sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
            Next →
          </button>
        </div>
      )}

      {editing && (
        <LeadForm
          lead={editing === 'new' ? null : editing}
          team={team}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void load();
          }}
        />
      )}
    </div>
  );
}
