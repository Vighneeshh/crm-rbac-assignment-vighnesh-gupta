import { useState, type FormEvent } from 'react';
import { api } from '../api';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import type { Template } from '../types';

interface Props {
  templates: Template[];
  onClose: () => void;
  onSaved: () => void;
}

export function AddMemberForm({ templates, onClose, onSaved }: Props) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [templateId, setTemplateId] = useState(templates[0]?.id ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.post('/users', { name, email, password, templateId: templateId || null });
      toast(`Added ${name}. They can now sign in with ${email}.`, 'success');
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Add team member" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label>
          Full name *
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} autoFocus />
        </label>
        <label>
          Email (used to sign in) *
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>
          Temporary password *
          <input type="text" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />
          <span className="hint">At least 8 characters. Share it with the new member.</span>
        </label>
        <label>
          Permission template
          <select value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
            <option value="">No template (no access yet)</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        {error && <div className="form-error">{error}</div>}
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" disabled={busy}>
            {busy ? 'Adding…' : 'Add member'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
