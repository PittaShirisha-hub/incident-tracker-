import { useEffect, useState } from 'react';
import * as api from '../api/incidents';

const SEVERITIES = ['critical', 'high', 'medium', 'low'];
const STATUSES = ['open', 'investigating', 'resolved'];
const RANGES = [7, 14, 30];
const CIRCLE_R = 100 / (2 * Math.PI); // circumference of exactly 100, so dash lengths are percentages

function formatDuration(hours) {
  if (hours == null) return '—';
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 48) return `${hours.toFixed(1)} h`;
  return `${(hours / 24).toFixed(1)} days`;
}
// Keys are plain calendar dates (YYYY-MM-DD), so format them in UTC to avoid shifting the day.
const dayLabel = (key) =>
  new Date(`${key}T00:00:00Z`).toLocaleDateString([], { day: 'numeric', month: 'short', timeZone: 'UTC' });

function SeverityDonut({ counts }) {
  const total = SEVERITIES.reduce((sum, s) => sum + counts[s], 0);
  let offset = 25; // start at 12 o'clock
  return (
    <div className="chart-card">
      <h3>Severity mix</h3>
      <div className="donut-wrap">
        <svg
          viewBox="0 0 42 42"
          className="donut"
          role="img"
          aria-label={`Severity mix of ${total} incidents: ${SEVERITIES.map((s) => `${counts[s]} ${s}`).join(', ')}`}
        >
          <circle className="donut-track" cx="21" cy="21" r={CIRCLE_R} />
          {SEVERITIES.map((s) => {
            const pct = total ? (counts[s] / total) * 100 : 0;
            if (!pct) return null;
            const segment = (
              <circle
                key={s}
                className={`seg seg-${s}`}
                cx="21" cy="21" r={CIRCLE_R}
                strokeDasharray={`${pct} ${100 - pct}`}
                strokeDashoffset={offset}
              >
                <title>{`${s}: ${counts[s]} (${Math.round(pct)}%)`}</title>
              </circle>
            );
            offset -= pct;
            return segment;
          })}
          <text x="21" y="21.5" className="donut-total">{total}</text>
          <text x="21" y="26.5" className="donut-sub">incidents</text>
        </svg>
        <ul className="legend">
          {SEVERITIES.map((s) => (
            <li key={s}>
              <span className={`dot dot-${s}`} aria-hidden="true" />
              {s} <strong>{counts[s]}</strong>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function StatusBars({ counts }) {
  const total = STATUSES.reduce((sum, s) => sum + counts[s], 0);
  return (
    <div>
      <h3>By status</h3>
      <ul className="hbars">
        {STATUSES.map((s) => {
          const pct = total ? (counts[s] / total) * 100 : 0;
          return (
            <li key={s}>
              <span className="hbar-label">{s}</span>
              <span className="hbar-track">
                <span className={`hbar-fill fill-${s}`} style={{ width: `${pct}%` }} />
              </span>
              <strong>{counts[s]}</strong>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function TrendChart({ series }) {
  const W = 900, H = 200, L = 30, R = 8, T = 10, B = 26;
  const plotW = W - L - R;
  const plotH = H - T - B;
  const max = Math.max(1, ...series.flatMap((d) => [d.reported, d.resolved]));
  const slot = plotW / series.length;
  const barW = Math.min(18, slot * 0.36);
  const y = (v) => T + plotH - (v / max) * plotH;
  const ticks = [...new Set([0, Math.round(max / 2), max])];
  const labelEvery = Math.ceil(series.length / 7);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="trend"
      role="img"
      aria-label={`Incidents reported and resolved per day over the last ${series.length} days`}
    >
      {ticks.map((t) => (
        <g key={t}>
          <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="grid" />
          <text x={L - 6} y={y(t) + 3} textAnchor="end" className="axis">{t}</text>
        </g>
      ))}
      {series.map((d, i) => {
        const cx = L + slot * i + slot / 2;
        return (
          <g key={d.date}>
            <rect x={cx - barW - 1} y={y(d.reported)} width={barW} height={T + plotH - y(d.reported)} className="bar-reported">
              <title>{`${dayLabel(d.date)}: ${d.reported} reported`}</title>
            </rect>
            <rect x={cx + 1} y={y(d.resolved)} width={barW} height={T + plotH - y(d.resolved)} className="bar-resolved">
              <title>{`${dayLabel(d.date)}: ${d.resolved} resolved`}</title>
            </rect>
            {i % labelEvery === 0 && (
              <text x={cx} y={H - 8} textAnchor="middle" className="axis">{dayLabel(d.date)}</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

// `version` changes whenever incidents are created, edited, moved or deleted, so the trend refetches.
export default function Dashboard({ stats, version }) {
  const [days, setDays] = useState(14);
  const [trends, setTrends] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    api.getTrends(days)
      .then((t) => { if (!cancelled) { setTrends(t); setError(''); } })
      .catch((err) => { if (!cancelled) setError(err.message); });
    return () => { cancelled = true; };
  }, [days, version]);

  if (!stats) return null;

  return (
    <section className="dashboard" aria-label="Dashboard">
      <div className="dash-head">
        <h2>Dashboard</h2>
        <div className="range" role="group" aria-label="Trend range">
          {RANGES.map((r) => (
            <button key={r} aria-pressed={days === r} className={days === r ? 'active' : ''} onClick={() => setDays(r)}>
              {r} days
            </button>
          ))}
        </div>
      </div>

      <div className="dash-grid">
        <SeverityDonut counts={stats.bySeverity} />
        <div className="chart-card">
          <StatusBars counts={stats.byStatus} />
          <div className="kpis">
            <div className="kpi">
              <strong>{stats.overdue}</strong>
              <span>overdue now</span>
            </div>
            <div className="kpi">
              <strong>{formatDuration(trends?.avgResolutionHours)}</strong>
              <span>avg time to resolve</span>
            </div>
            <div className="kpi">
              <strong>{trends ? trends.totals.reported : '—'}</strong>
              <span>reported, last {days} days</span>
            </div>
            <div className="kpi">
              <strong>{trends ? trends.totals.resolved : '—'}</strong>
              <span>resolved, last {days} days</span>
            </div>
          </div>
        </div>

        <div className="chart-card wide">
          <h3>Reported vs resolved per day</h3>
          {error && <p className="muted">Could not load trends: {error}</p>}
          {trends && <TrendChart series={trends.series} />}
          <p className="legend inline">
            <span><span className="dot dot-reported" aria-hidden="true" /> reported</span>
            <span><span className="dot dot-resolved" aria-hidden="true" /> resolved</span>
          </p>
        </div>
      </div>
    </section>
  );
}
