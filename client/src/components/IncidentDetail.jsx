import { useState } from 'react';
import { describeDue } from '../lib/sla';
import { formatDateTime, timeAgo } from '../lib/format';

const STATUSES = ['open', 'investigating', 'resolved'];

export default function IncidentDetail({ incident, canEdit, canDelete, onStatus, onEdit, onDelete, onClose }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const due = describeDue(incident);

  async function move(status) {
    setError('');
    setBusy(true);
    try {
      await onStatus(incident._id, status, note);
      setNote('');
    } catch (err) {
      setError(err.details?.[0] || err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="panel detail">
      <header className="panel-head">
        <h2>{incident.title}</h2>
        <button onClick={onClose} aria-label="Close details">Close</button>
      </header>
      <p className="meta">
        <span className={`badge sev-${incident.severity}`}>{incident.severity}</span>
        <span className={`badge status-${incident.status}`}>{incident.status}</span>
        {due && <span className={`badge due-${due.tone}`}>{due.text}</span>}
      </p>
      <dl className="facts">
        <div><dt>Assigned to</dt><dd>{incident.assignee || 'Nobody yet'}</dd></div>
        <div><dt>Reported by</dt><dd>{incident.reportedByName || 'Unknown'} · {timeAgo(incident.createdAt)}</dd></div>
        <div><dt>Due by</dt><dd>{incident.dueAt ? formatDateTime(incident.dueAt) : 'No due date'}</dd></div>
      </dl>
      {incident.description && <p className="desc">{incident.description}</p>}

      {canEdit ? (
        <>
          <h3>Move to</h3>
          {error && <p className="error-list" role="alert">{error}</p>}
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Add a note (optional)" aria-label="Note for the timeline" />
          <div className="actions">
            {STATUSES.filter((s) => s !== incident.status).map((s) => (
              <button key={s} disabled={busy} onClick={() => move(s)}>{s}</button>
            ))}
          </div>
        </>
      ) : (
        <p className="notice">Only {incident.reportedByName || 'the reporter'} or an admin can change this incident.</p>
      )}

      <h3>Timeline</h3>
      <ol className="timeline">
        {[...incident.timeline].reverse().map((t, idx) => (
          <li key={idx}>
            <span className={`badge status-${t.status}`}>{t.kind === 'edit' ? 'edited' : t.status}</span>
            <span>{t.note}</span>
            <time className="muted" dateTime={t.at}>{formatDateTime(t.at)}{t.by ? ` · ${t.by}` : ''}</time>
          </li>
        ))}
      </ol>

      {(canEdit || canDelete) && (
        <div className="actions">
          {canEdit && <button onClick={() => onEdit(incident)}>Edit</button>}
          {canDelete && <button className="danger" onClick={() => onDelete(incident)}>Delete</button>}
        </div>
      )}
    </article>
  );
}