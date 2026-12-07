import { useState, type FormEvent } from 'react';
import { api } from '../api';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import type { Catalog, HideableField, LeadVisibility, Permission, Template } from '../types';
import { PERMISSION_ORDER } from '../labels';

interface Props {
  template: Template | null;
  catalog: Catalog;
  onClose: () => void;
  onSaved: () => void;
}

export function TemplateEditor({ template, catalog, onClose, onSaved }: Props) {
  const toast = useToast();
  const [name, setName] = useState(template?.name ?? '');
  const [description, setDescription] = useState(template?.description ?? '');
  const [permissions, setPermissions] = useState<Set<Permission>>(new Set(template?.permissions ?? ['leads.view']));
  const [visibility, setVisibility] = useState<LeadVisibility>(template?.leadVisibility ?? 'ASSIGNED');
  const [hiddenFields, setHiddenFields] = useState<Set<HideableField>>(new Set(template?.hiddenFields ?? []));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const togglePermission = (p: Permission) => {
    const next = new Set(permissions);
    if (next.has(p)) {
      next.delete(p);
      // Without "view", no other lead permission makes sense.
      if (p === 'leads.view') next.clear();
    } else {
      next.add(p);
      next.add('leads.view');
    }
    setPermissions(next);
  };

  const toggleField = (f: HideableField) => {
    const next = new Set(hiddenFields);
    if (next.has(f)) next.delete(f);
    else next.add(f);
    setHiddenFields(next);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const body = {
      name,
      description,
      permissions: PERMISSION_ORDER.filter((p) => permissions.has(p)),
      leadVisibility: visibility,
      hiddenFields: [...hiddenFields],
    };
    try {
      if (template) await api.put(`/templates/${template.id}`, body);
      else await api.post('/templates', body);
      toast(template ? `Saved ${name}. Assigned users get the change on their next request.` : `Created ${name}`, 'success');
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={template ? `Edit template: ${template.name}` : 'New permission template'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label>
          Template name *
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} placeholder="e.g. Team Lead" />
        </label>
        <label>
          Description
          <input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} />
        </label>

        <fieldset>
          <legend>Actions on leads</legend>
          <div className="check-grid">
            {PERMISSION_ORDER.map((p) => (
              <label key={p} className="check">
                <input type="checkbox" checked={permissions.has(p)} onChange={() => togglePermission(p)} />
                {catalog.permissions[p]}
              </label>
            ))}
          </div>
          <span className="hint">Every other permission needs "View leads", so it is ticked automatically.</span>
        </fieldset>

        <fieldset>
          <legend>Which leads can they see?</legend>
          {(Object.keys(catalog.visibility) as LeadVisibility[]).map((v) => (
            <label key={v} className="check">
              <input type="radio" name="visibility" checked={visibility === v} onChange={() => setVisibility(v)} />
              {catalog.visibility[v]}
            </label>
          ))}
        </fieldset>

        <fieldset>
          <legend>Hide fields (field-level security)</legend>
          <div className="check-grid">
            {(Object.keys(catalog.hideableFields) as HideableField[]).map((f) => (
              <label key={f} className="check">
                <input type="checkbox" checked={hiddenFields.has(f)} onChange={() => toggleField(f)} />
                Hide {catalog.hideableFields[f].toLowerCase()}
              </label>
            ))}
          </div>
        </fieldset>

        {template && template.users.length > 0 && (
          <div className="notice">
            This change will apply immediately to: {template.users.map((u) => u.name).join(', ')}.
          </div>
        )}
        {error && <div className="form-error">{error}</div>}
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save template'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
