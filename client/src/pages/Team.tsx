import { useEffect, useState } from 'react';
import { api } from '../api';
import { useToast } from '../components/Toast';
import type { TeamMember, Template } from '../types';
import { PERMISSION_SHORT, VISIBILITY_SHORT } from '../labels';

export function Team() {
  const toast = useToast();
  const [users, setUsers] = useState<TeamMember[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);

  const load = async () => {
    const [u, t] = await Promise.all([
      api.get<{ users: TeamMember[] }>('/users'),
      api.get<{ templates: Template[] }>('/templates'),
    ]);
    setUsers(u.users);
    setTemplates(t.templates);
  };

  useEffect(() => {
    load().catch((err) => toast((err as Error).message, 'error'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const assign = async (user: TeamMember, templateId: string) => {
    try {
      await api.patch(`/users/${user.id}/template`, { templateId: templateId || null });
      const name = templates.find((t) => t.id === templateId)?.name;
      toast(name ? `${user.name} is now a ${name}` : `Removed ${user.name}'s template`, 'success');
      void load();
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  };

  const byId = new Map(templates.map((t) => [t.id, t]));

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Team</h1>
          <p className="muted">Assign a permission template to each team member.</p>
        </div>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Template</th>
              <th>Effective access</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const t = u.template ? byId.get(u.template.id) : undefined;
              return (
                <tr key={u.id}>
                  <td className="strong">{u.name}</td>
                  <td>{u.email}</td>
                  <td>
                    {u.isOwner ? (
                      <span className="pill pill-blue">Owner</span>
                    ) : (
                      <select value={u.template?.id ?? ''} onChange={(e) => assign(u, e.target.value)}>
                        <option value="">No template (no access)</option>
                        {templates.map((tpl) => (
                          <option key={tpl.id} value={tpl.id}>
                            {tpl.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td className="small">
                    {u.isOwner ? (
                      'Full access + manages templates and team'
                    ) : t ? (
                      <>
                        {t.permissions.map((p) => PERMISSION_SHORT[p]).join(', ') || 'Nothing'} ·{' '}
                        <span className="muted">{VISIBILITY_SHORT[t.leadVisibility]}</span>
                        {t.hiddenFields.length > 0 && <span className="muted"> · hides {t.hiddenFields.join(', ')}</span>}
                      </>
                    ) : (
                      <span className="muted">No access</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
