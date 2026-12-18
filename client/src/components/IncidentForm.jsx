import { useState } from 'react';
import { slaLabel, suggestedDue } from '../lib/sla';
import { toLocalInput } from '../lib/format';

export default function IncidentForm({ initial, onSubmit, onCancel }) {
  const editing = Boolean(initial);
  const [form, setForm] = useState(() => ({
    title: initial?.title ?? '',
    description: initial?.description ?? '',
    severity: initial?.severity ?? 'medium',
    assignee: initial?.assignee ?? '',
    // New incidents start with the due date that the severity's SLA suggests.
    dueAt: editing ? (initial.dueAt ? toLocalInput(initial.dueAt) : '') : toLocalInput(suggestedDue('medium')),
  }));
  const [dueTouched, setDueTouched] = useState(false);
  const [errors, setErrors] = useState([]);
  const [saving, setSaving] = useState(false);

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });
  const suggested = toLocalInput(suggestedDue(form.severity));

  function changeSeverity(e) {
    const severity = e.target.value;
    // While reporting, follow the severity until the person picks a date themselves.
    const dueAt = !editing && !dueTouched ? toLocalInput(suggestedDue(severity)) : form.dueAt;
    setForm({ ...form, severity, dueAt });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setErrors([]);
    setSaving(true);
    try {
      await onSubmit({
        title: form.title,
        description: form.description,
        severity: form.severity,
        assignee: form.assignee,
        dueAt: form.dueAt ? new Date(form.dueAt).toISOString() : null,
      });
    } catch (err) {
      setErrors(err.details?.length ? err.details : [err.message]);
      setSaving(false);
    }
  }

  return (
    <form className="panel form" onSubmit={handleSubmit} noValidate>
      <h2>{editing ? 'Edit incident' : 'Report an incident'}</h2>

      {errors.length > 0 && (
        <ul className="error-list" role="alert">
          {errors.map((m) => <li key={m}>{m}</li>)}
        </ul>
      )}

      <label>
        Title
        <input value={form.title} onChange={set('title')} maxLength={100} placeholder="e.g. Checkout API returning 500s" autoFocus />
      </label>
      <label>
        What happened
        <textarea value={form.description} onChange={set('description')} rows={4} maxLength={1000} />
      </label>
      <div className="form-row">
        <label>
          Severity
          <select value={form.severity} onChange={changeSeverity}>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>
        </label>
        <label>
          Assigned to
          <input value={form.assignee} onChange={set('assignee')} maxLength={50} placeholder="Name" />
        </label>
      </div>
      <label>
        Due by
        <input
          type="datetime-local"
          value={form.dueAt}
          onChange={(e) => { setDueTouched(true); setForm({ ...form, dueAt: e.target.value }); }}
        />
        <span className="hint">
          {form.severity[0].toUpperCase() + form.severity.slice(1)} incidents are usually resolved within {slaLabel(form.severity)}.
          {form.dueAt !== suggested && (
            <> <button type="button" className="link" onClick={() => setForm({ ...form, dueAt: suggested })}>Use suggested</button></>
          )}
          {form.dueAt && (
            <> <button type="button" className="link" onClick={() => { setDueTouched(true); setForm({ ...form, dueAt: '' }); }}>No due date</button></>
          )}
        </span>
      </label>
      <div className="actions">
        <button type="submit" className="primary" disabled={saving}>
          {saving ? 'Saving…' : editing ? 'Save changes' : 'Report incident'}
        </button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
