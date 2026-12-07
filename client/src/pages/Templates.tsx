import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { useToast } from '../components/Toast';
import type { Catalog, Template } from '../types';
import { PERMISSION_ORDER, VISIBILITY_SHORT } from '../labels';
import { TemplateEditor } from './TemplateEditor';

export function Templates() {
  const toast = useToast();
  const { refresh } = useAuth();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [editing, setEditing] = useState<Template | 'new' | null>(null);

  const load = async () => {
    const [t, c] = await Promise.all([
      api.get<{ templates: Template[] }>('/templates'),
      api.get<Catalog>('/meta/permissions'),
    ]);
    setTemplates(t.templates);
    setCatalog(c);
  };

  useEffect(() => {
    load().catch((err) => toast((err as Error).message, 'error'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const duplicate = async (t: Template) => {
    try {
      await api.post(`/templates/${t.id}/duplicate`);
      toast(`Duplicated ${t.name}`, 'success');
      void load();
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  };

  const remove = async (t: Template) => {
    if (!confirm(`Delete template "${t.name}"?`)) return;
    try {
      await api.delete(`/templates/${t.id}`);
      toast(`Deleted ${t.name}`, 'success');
      void load();
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  };

  if (!catalog) return <p className="muted">Loading…</p>;

  const yes = <span className="yes">✓</span>;
  const no = <span className="no">—</span>;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Permission templates</h1>
          <p className="muted">
            Reusable sets of permissions. Changes apply to every assigned user on their next request.
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => setEditing('new')}>
          + New template
        </button>
      </div>

      <div className="table-wrap">
        <table className="matrix">
          <thead>
            <tr>
              <th>Permission</th>
              {templates.map((t) => (
                <th key={t.id} className="center">
                  <div className="matrix-head">{t.name}</div>
                  <div className="muted small">
                    {t.users.length} user{t.users.length === 1 ? '' : 's'}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PERMISSION_ORDER.map((p) => (
              <tr key={p}>
                <td>{catalog.permissions[p]}</td>
                {templates.map((t) => (
                  <td key={t.id} className="center">
                    {t.permissions.includes(p) ? yes : no}
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <td>Lead visibility</td>
              {templates.map((t) => (
                <td key={t.id} className="center">
                  <span className="pill pill-blue">{VISIBILITY_SHORT[t.leadVisibility]}</span>
                </td>
              ))}
            </tr>
            <tr>
              <td>Hidden fields</td>
              {templates.map((t) => (
                <td key={t.id} className="center">
                  {t.hiddenFields.length ? t.hiddenFields.map((f) => <span key={f} className="pill pill-warn">{f}</span>) : no}
                </td>
              ))}
            </tr>
            <tr>
              <td />
              {templates.map((t) => (
                <td key={t.id} className="center nowrap">
                  <button className="btn btn-sm" onClick={() => setEditing(t)}>
                    Edit
                  </button>
                  <button className="btn btn-sm" onClick={() => duplicate(t)}>
                    Copy
                  </button>
                  <button className="btn btn-sm btn-danger" onClick={() => remove(t)}>
                    Delete
                  </button>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      <div className="cards">
        {templates.map((t) => (
          <div key={t.id} className="card">
            <h3>{t.name}</h3>
            <p className="muted small">{t.description || 'No description'}</p>
            <div className="small">
              <strong>Assigned to:</strong>{' '}
              {t.users.length ? t.users.map((u) => u.name).join(', ') : <span className="muted">nobody yet</span>}
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <TemplateEditor
          template={editing === 'new' ? null : editing}
          catalog={catalog}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void load();
            void refresh();
          }}
        />
      )}
    </div>
  );
}
