import { useEffect, useState } from 'react';
import { api } from '../api';
import type { AuditEntry } from '../types';

function describe(e: AuditEntry): string {
  const d = e.details as Record<string, unknown>;
  switch (e.action) {
    case 'access.denied':
      return `Blocked: ${d.method} ${d.path} (missing ${(d.missing as string[]).join(', ')})`;
    case 'template.created':
      return `Created template ${d.name ?? ''}`.trim();
    case 'template.updated': {
      const before = d.before as { permissions: string[]; leadVisibility: string };
      const after = d.after as { permissions: string[]; leadVisibility: string };
      const added = after.permissions.filter((p) => !before.permissions.includes(p));
      const removed = before.permissions.filter((p) => !after.permissions.includes(p));
      const parts = [];
      if (added.length) parts.push(`+${added.join(', +')}`);
      if (removed.length) parts.push(`-${removed.join(', -')}`);
      if (before.leadVisibility !== after.leadVisibility) parts.push(`visibility ${before.leadVisibility} → ${after.leadVisibility}`);
      return `Updated template ${d.name}${parts.length ? `: ${parts.join('; ')}` : ''}`;
    }
    case 'template.deleted':
      return `Deleted template ${d.name}`;
    case 'user.template_assigned':
      return `Set ${d.userName}'s template to ${d.templateName ?? 'none'}`;
    case 'user.created':
      return `Added team member ${d.userName} (${d.templateName ?? 'no template'})`;
    case 'user.removed':
      return `Removed team member ${d.userName} (${d.leadsUnassigned} leads unassigned)`;
    case 'lead.created':
      return `Created lead ${d.name}`;
    case 'lead.updated':
      return `Edited a lead (${(d.fields as string[]).join(', ')})`;
    case 'lead.deleted':
      return `Deleted lead ${d.name}`;
    case 'lead.assigned':
      return 'Reassigned a lead';
    case 'lead.exported':
      return `Exported ${d.count} leads to CSV`;
    default:
      return e.action;
  }
}

export function Activity() {
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [onlyDenied, setOnlyDenied] = useState(false);

  useEffect(() => {
    api.get<{ logs: AuditEntry[] }>('/audit').then((r) => setLogs(r.logs));
  }, []);

  const shown = onlyDenied ? logs.filter((l) => l.action === 'access.denied') : logs;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Activity log</h1>
          <p className="muted">Permission changes, lead changes and blocked attempts in your organisation.</p>
        </div>
        <label className="check">
          <input type="checkbox" checked={onlyDenied} onChange={(e) => setOnlyDenied(e.target.checked)} />
          Only blocked attempts
        </label>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>When</th>
              <th>Who</th>
              <th>What</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((l) => (
              <tr key={l.id} className={l.action === 'access.denied' ? 'row-denied' : ''}>
                <td className="nowrap small">{new Date(l.createdAt).toLocaleString()}</td>
                <td>{l.actor?.name ?? '—'}</td>
                <td>{describe(l)}</td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={3} className="empty">
                  Nothing yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
