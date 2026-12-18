const SEVERITIES = ['critical', 'high', 'medium', 'low'];
const STATUSES = ['open', 'investigating', 'resolved'];

export default function StatsBar({ stats, overdueActive, onOverdue }) {
  if (!stats) return null;
  return (
    <section className="stats" aria-label="Incident summary">
      <div className="stat-group">
        <h2>By status</h2>
        <div className="stat-row">
          {STATUSES.map((s) => (
            <div key={s} className="stat">
              <strong>{stats.byStatus[s]}</strong>
              <span>{s}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="stat-group">
        <h2>By severity</h2>
        <div className="stat-row">
          {SEVERITIES.map((s) => (
            <div key={s} className={`stat sev-${s}`}>
              <strong>{stats.bySeverity[s]}</strong>
              <span>{s}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="stat-group">
        <h2>Past due</h2>
        <div className="stat-row">
          <button
            className={`stat stat-btn ${stats.overdue > 0 ? 'sev-critical' : ''}`}
            aria-pressed={overdueActive}
            onClick={onOverdue}
            title="Show only overdue incidents"
          >
            <strong>{stats.overdue}</strong>
            <span>overdue</span>
          </button>
        </div>
      </div>
    </section>
  );
}
