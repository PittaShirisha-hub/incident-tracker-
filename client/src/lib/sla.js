// Keep in sync with server/src/utils/sla.js
export const SLA_HOURS = { critical: 4, high: 24, medium: 72, low: 168 };

export const suggestedDue = (severity, from = new Date()) =>
  new Date(from.getTime() + (SLA_HOURS[severity] ?? SLA_HOURS.medium) * 3600000);

export function slaLabel(severity) {
  const h = SLA_HOURS[severity] ?? SLA_HOURS.medium;
  return h % 24 === 0 ? `${h / 24} day${h === 24 ? '' : 's'}` : `${h} hours`;
}

function duration(ms) {
  const minutes = Math.max(1, Math.round(ms / 60000));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 6) return `${hours}h ${minutes % 60}m`;
  if (hours < 48) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

// What to show for an incident's due date. Resolved incidents and ones without a due date show nothing.
// tone: 'overdue' (past due), 'soon' (within 2 hours) or 'ok'.
export function describeDue(incident, now = Date.now()) {
  if (!incident.dueAt || incident.status === 'resolved') return null;
  const diff = new Date(incident.dueAt).getTime() - now;
  if (diff < 0) return { text: `Overdue ${duration(-diff)}`, tone: 'overdue' };
  return { text: `Due in ${duration(diff)}`, tone: diff <= 2 * 3600000 ? 'soon' : 'ok' };
}
