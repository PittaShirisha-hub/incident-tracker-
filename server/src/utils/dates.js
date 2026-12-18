// Falls back to UTC when the client sends a missing or unknown IANA time zone.
function validTimeZone(tz) {
  if (typeof tz !== 'string' || !tz) return 'UTC';
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return tz;
  } catch {
    return 'UTC';
  }
}

// The last `days` calendar dates (oldest first) as YYYY-MM-DD, as seen in `timeZone`.
function dayKeys(days, timeZone, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const get = (type) => Number(parts.find((p) => p.type === type).value);
  const [y, m, d] = [get('year'), get('month'), get('day')];
  // Pure calendar arithmetic in UTC, so daylight-saving shifts cannot skip or repeat a date.
  return Array.from({ length: days }, (_, i) =>
    new Date(Date.UTC(y, m - 1, d - (days - 1 - i))).toISOString().slice(0, 10)
  );
}

module.exports = { validTimeZone, dayKeys };
