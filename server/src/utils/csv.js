// Minimal CSV writer (RFC 4180 quoting) with spreadsheet formula-injection protection.
const NEEDS_QUOTING = /[",\r\n]/;
// Cells starting with these are executed as formulas by Excel/Sheets, so we prefix a quote.
const FORMULA_START = /^[=+\-@\t\r]/;

function csvCell(value) {
  if (value === null || value === undefined) return '';
  let s = value instanceof Date ? value.toISOString() : String(value);
  if (FORMULA_START.test(s)) s = `'${s}`;
  return NEEDS_QUOTING.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// columns: [{ label: 'Title', get: (row) => row.title }, ...]
function toCsv(columns, rows) {
  const lines = [columns.map((c) => csvCell(c.label)).join(',')];
  for (const row of rows) lines.push(columns.map((c) => csvCell(c.get(row))).join(','));
  return lines.join('\r\n') + '\r\n';
}

module.exports = { csvCell, toCsv };
