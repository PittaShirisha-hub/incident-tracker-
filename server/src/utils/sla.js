// Target time to resolve, by severity.
const SLA_HOURS = { critical: 4, high: 24, medium: 72, low: 168 };

function defaultDueAt(severity, from = new Date()) {
  const hours = SLA_HOURS[severity] ?? SLA_HOURS.medium;
  return new Date(from.getTime() + hours * 60 * 60 * 1000);
}

module.exports = { SLA_HOURS, defaultDueAt };
