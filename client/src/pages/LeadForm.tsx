import { useState, type FormEvent } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { LEAD_STATUSES, type Lead, type LeadStatus, type TeamMember } from '../types';

interface Props {
  lead: Lead | null;
  team: TeamMember[];
  onClose: () => void;
  onSaved: () => void;
}

export function LeadForm({ lead, team, onClose, onSaved }: Props) {
  const { me, can } = useAuth();
  const toast = useToast();
  const hidden = new Set(me?.hiddenFields ?? []);
  const [form, setForm] = useState({
    name: lead?.name ?? '',
    company: lead?.company ?? '',
    email: lead?.email ?? '',
    phone: lead?.phone ?? '',
    source: lead?.source ?? '',
    status: (lead?.status ?? 'NEW') as LeadStatus,
    notes: lead?.notes ?? '',
    assignedToId: lead ? (lead.assignedToId ?? '') : (me?.id ?? ''),
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    // Only send what the user may change: hidden fields are left out, and the
    // assignee only when it changed (the server enforces this anyway).
    const body: Record<string, unknown> = {
      name: form.name,
      company: form.company,
      source: form.source,
      status: form.status,
      notes: form.notes,
    };
    if (!hidden.has('email')) body.email = form.email;
    if (!hidden.has('phone')) body.phone = form.phone;
    const originalAssignee = lead ? (lead.assignedToId ?? '') : (me?.id ?? '');
    if (form.assignedToId !== originalAssignee) body.assignedToId = form.assignedToId || null;

    try {
      if (lead) await api.put(`/leads/${lead.id}`, body);
      else await api.post('/leads', body);
      toast(lead ? 'Lead updated' : 'Lead created', 'success');
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={lead ? `Edit ${lead.name}` : 'New lead'} onClose={onClose}>
      <form className="form grid-2" onSubmit={submit}>
        <label>
          Name *
          <input value={form.name} onChange={set('name')} required />
        </label>
        <label>
          Company
          <input value={form.company} onChange={set('company')} />
        </label>
        <label>
          Email
          {hidden.has('email') ? (
            <input value="Hidden by your permission template" disabled />
          ) : (
            <input type="email" value={form.email} onChange={set('email')} />
          )}
        </label>
        <label>
          Phone
          {hidden.has('phone') ? (
            <input value="Hidden by your permission template" disabled />
          ) : (
            <input value={form.phone} onChange={set('phone')} />
          )}
        </label>
        <label>
          Source
          <input value={form.source} onChange={set('source')} placeholder="Website, Referral…" />
        </label>
        <label>
          Status
          <select value={form.status} onChange={set('status')}>
            {LEAD_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="span-2">
          Assigned to
          <select value={form.assignedToId} onChange={set('assignedToId')} disabled={!can('leads.assign')}>
            <option value="">Unassigned</option>
            {team.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
          {!can('leads.assign') && <span className="hint">You need the “Assign” permission to change this.</span>}
        </label>
        <label className="span-2">
          Notes
          <textarea rows={3} value={form.notes} onChange={set('notes')} />
        </label>
        {error && <div className="form-error span-2">{error}</div>}
        <div className="modal-actions span-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
