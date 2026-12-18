import { describeDue } from '../lib/sla';
import { timeAgo } from '../lib/format';

export default function IncidentList({ incidents, selectedId, onSelect, loading, filtered }) {
  if (loading && incidents.length === 0) {
    return (
      <ul className="list" aria-busy="true" aria-label="Loading incidents">
        {[0, 1, 2].map((i) => <li key={i} className="skeleton" />)}
      </ul>
    );
  }
  if (incidents.length === 0) {
    return (
      <div className="empty">
        <strong>{filtered ? 'No incidents match your filters' : 'No incidents yet'}</strong>
        <span className="muted">{filtered ? 'Try a different search, or clear the filters.' : 'Use “Report incident” to add the first one.'}</span>
      </div>
    );
  }

  return (
    <ul className="list">
      {incidents.map((i) => {
        const due = describeDue(i);
        return (
          <li key={i._id}>
            <button
              className={`row sev-${i.severity} ${selectedId === i._id ? 'selected' : ''}`}
              aria-current={selectedId === i._id ? 'true' : undefined}
              onClick={() => onSelect(i)}
            >
              <span className="row-title">{i.title}</span>
              <span className="row-meta">
                <span className={`badge sev-${i.severity}`}>{i.severity}</span>
                <span className={`badge status-${i.status}`}>{i.status}</span>
                {due && <span className={`badge due-${due.tone}`}>{due.text}</span>}
              </span>
              <span className="row-foot muted">
                {i.assignee ? `Assigned to ${i.assignee}` : 'Unassigned'} · reported {timeAgo(i.createdAt)}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
