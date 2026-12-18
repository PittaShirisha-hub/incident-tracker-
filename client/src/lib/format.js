export const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

export const formatDateTime = (d) => new Date(d).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

// "5 minutes ago", "3 days ago"; falls back to a date after a month.
export function timeAgo(d, now = Date.now()) {
  const seconds = Math.round((now - new Date(d).getTime()) / 1000);
  if (seconds < 45) return 'just now';
  const units = [['minute', 60], ['hour', 3600], ['day', 86400]];
  let result = null;
  for (const [name, size] of units) if (seconds >= size) result = [name, Math.floor(seconds / size)];
  if (!result) return 'just now';
  const [name, n] = result;
  if (name === 'day' && n > 30) return new Date(d).toLocaleDateString([], { dateStyle: 'medium' });
  return `${n} ${name}${n === 1 ? '' : 's'} ago`;
}

// <input type="datetime-local"> works with local "YYYY-MM-DDTHH:mm" strings, not ISO/UTC ones.
export function toLocalInput(value) {
  const d = new Date(value);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export const initials = (name = '') =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
