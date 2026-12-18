const Incident = require('../models/Incident');
const { toCsv } = require('../utils/csv');
const { validTimeZone, dayKeys } = require('../utils/dates');
const { defaultDueAt } = require('../utils/sla');
const { parseListQuery, buildListPipeline } = require('../utils/listQuery');
const { canModify } = require('../utils/permissions');
const { describeChanges } = require('../utils/changes');

// Wraps async handlers so rejected promises reach the error middleware.
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const notFound = (res) => res.status(404).json({ message: 'Incident not found' });
const forbidden = (res) => res.status(403).json({ message: 'You can only change incidents you reported' });

// When an incident was last moved to "resolved" (null if it is not resolved now).
// Edit entries are skipped: editing a resolved incident is not a new resolution.
function resolvedAt(incident) {
  if (incident.status !== 'resolved') return null;
  for (let i = incident.timeline.length - 1; i >= 0; i--) {
    const entry = incident.timeline[i];
    if (entry.status === 'resolved' && entry.kind !== 'edit') return entry.at;
  }
  return null;
}

exports.list = wrap(async (req, res) => {
  const { match, sort, page, limit } = parseListQuery(req.query, req.user);
  const [result] = await Incident.aggregate(buildListPipeline({ match, sort, page, limit }));
  const total = result.total[0]?.n || 0;
  res.json({ items: result.items, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) });
});

exports.create = wrap(async (req, res) => {
  const { dueAt, ...fields } = req.body;
  const incident = await Incident.create({
    ...fields,
    // No due date sent: use the SLA for the severity. An explicit null means "no due date".
    dueAt: dueAt === undefined ? defaultDueAt(fields.severity || 'medium') : dueAt,
    reportedBy: req.user._id,
    reportedByName: req.user.name,
    timeline: [{ status: 'open', note: 'Incident created', by: req.user.name }],
  });
  res.status(201).json(incident);
});

exports.getOne = wrap(async (req, res) => {
  const incident = await Incident.findById(req.params.id);
  if (!incident) return notFound(res);
  res.json(incident);
});

exports.update = wrap(async (req, res) => {
  const incident = await Incident.findById(req.params.id);
  if (!incident) return notFound(res);
  if (!canModify(req.user, incident)) return forbidden(res);

  // Work out what changes before applying it, while the incident still has its old values.
  const note = describeChanges(incident, req.body);
  incident.set(req.body);
  if (note) incident.timeline.push({ status: incident.status, kind: 'edit', note, by: req.user.name });
  await incident.save();
  res.json(incident);
});

exports.updateStatus = wrap(async (req, res) => {
  const { status, note } = req.body;
  const incident = await Incident.findById(req.params.id);
  if (!incident) return notFound(res);
  if (!canModify(req.user, incident)) return forbidden(res);
  if (incident.status === status)
    return res.status(400).json({ message: 'Validation failed', errors: [`Incident is already ${status}`] });

  incident.status = status;
  incident.timeline.push({ status, note: note || '', by: req.user.name });
  await incident.save();
  res.json(incident);
});

exports.remove = wrap(async (req, res) => {
  const incident = await Incident.findByIdAndDelete(req.params.id);
  if (!incident) return notFound(res);
  res.json({ message: 'Incident deleted' });
});

exports.stats = wrap(async (req, res) => {
  const [bySeverity, byStatus, overdue] = await Promise.all([
    Incident.aggregate([{ $group: { _id: '$severity', count: { $sum: 1 } } }]),
    Incident.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Incident.countDocuments({ dueAt: { $lt: new Date() }, status: { $ne: 'resolved' } }),
  ]);
  const toMap = (keys, rows) =>
    keys.reduce((acc, k) => ({ ...acc, [k]: rows.find((r) => r._id === k)?.count || 0 }), {});
  const severity = toMap(Incident.SEVERITIES, bySeverity);
  const status = toMap(Incident.STATUSES, byStatus);
  res.json({
    total: Object.values(status).reduce((a, b) => a + b, 0),
    bySeverity: severity,
    byStatus: status,
    overdue,
  });
});

const CSV_COLUMNS = [
  { label: 'ID', get: (i) => String(i._id) },
  { label: 'Title', get: (i) => i.title },
  { label: 'Description', get: (i) => i.description },
  { label: 'Severity', get: (i) => i.severity },
  { label: 'Status', get: (i) => i.status },
  { label: 'Assignee', get: (i) => i.assignee },
  { label: 'Reported by', get: (i) => i.reportedByName },
  { label: 'Created', get: (i) => i.createdAt },
  { label: 'Due', get: (i) => i.dueAt },
  { label: 'Updated', get: (i) => i.updatedAt },
  { label: 'Resolved', get: (i) => resolvedAt(i) },
];

exports.exportCsv = wrap(async (req, res) => {
  const incidents = await Incident.find(parseListQuery(req.query, req.user).match).sort({ createdAt: -1 }).lean();
  const day = new Date().toISOString().slice(0, 10);
  res.set({
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="incidents-${day}.csv"`,
  });
  // The BOM makes Excel read the file as UTF-8 instead of mangling non-ASCII text.
  res.send('\uFEFF' + toCsv(CSV_COLUMNS, incidents));
});

// Incidents reported and resolved per day, plus the average time to resolve.
exports.trends = wrap(async (req, res) => {
  const days = Math.min(90, Math.max(7, parseInt(req.query.days, 10) || 14));
  const timeZone = validTimeZone(req.query.tz);
  const keys = dayKeys(days, timeZone);
  // Slightly wider than the window; buckets outside `keys` are simply ignored below.
  const since = new Date(Date.now() - (days + 1) * 24 * 60 * 60 * 1000);
  const bucket = (field) => ({ $dateToString: { format: '%Y-%m-%d', date: field, timezone: timeZone } });
  const toMap = (rows) => new Map(rows.map((r) => [r._id, r.count]));

  const [reported, resolved, resolvedIncidents] = await Promise.all([
    Incident.aggregate([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: bucket('$createdAt'), count: { $sum: 1 } } },
    ]).then(toMap),
    Incident.aggregate([
      { $unwind: '$timeline' },
      // Edit entries are not resolutions, even when the incident is resolved at the time of the edit.
      { $match: { 'timeline.status': 'resolved', 'timeline.kind': { $ne: 'edit' }, 'timeline.at': { $gte: since } } },
      { $group: { _id: bucket('$timeline.at'), count: { $sum: 1 } } },
    ]).then(toMap),
    Incident.find({ status: 'resolved' }).select('createdAt status timeline').lean(),
  ]);

  const series = keys.map((date) => ({
    date,
    reported: reported.get(date) || 0,
    resolved: resolved.get(date) || 0,
  }));

  const durations = resolvedIncidents
    .map((i) => resolvedAt(i) - i.createdAt)
    .filter((ms) => Number.isFinite(ms) && ms >= 0);
  const avgResolutionHours = durations.length
    ? durations.reduce((a, b) => a + b, 0) / durations.length / 3600000
    : null;

  res.json({
    days,
    timeZone,
    series,
    totals: {
      reported: series.reduce((a, d) => a + d.reported, 0),
      resolved: series.reduce((a, d) => a + d.resolved, 0),
    },
    avgResolutionHours,
  });
});