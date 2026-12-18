const SEVERITY_ORDER = ['low', 'medium', 'high', 'critical'];
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;
const NO_DUE_DATE = new Date(8.64e15); // sorts incidents without a due date last

const SORTS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  updated: { updatedAt: -1 },
  severity: { severityRank: -1, createdAt: -1 },
  due: { resolvedRank: 1, dueSort: 1, createdAt: -1 }, // soonest due first, resolved last
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isText = (v) => typeof v === 'string' && v !== '';
const toInt = (v, fallback) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : fallback;
};

// Turns request query params into a MongoDB filter, sort and page. Shared by the list and CSV export.
function parseListQuery(query = {}, user = null, now = new Date()) {
  const conds = [];
  if (isText(query.severity)) conds.push({ severity: query.severity });
  if (isText(query.status)) conds.push({ status: query.status });
  if (isText(query.q)) {
    const rx = new RegExp(escapeRegex(query.q), 'i');
    conds.push({ $or: [{ title: rx }, { description: rx }, { assignee: rx }] });
  }
  if (query.overdue === 'true') conds.push({ dueAt: { $lt: now } }, { status: { $ne: 'resolved' } });
  if (query.mine === 'true' && user) conds.push({ reportedBy: user._id });

  const sortKey = Object.hasOwn(SORTS, query.sort) ? query.sort : 'newest';
  return {
    match: conds.length ? { $and: conds } : {},
    sortKey,
    sort: { ...SORTS[sortKey], _id: sortKey === 'oldest' ? 1 : -1 },
    page: Math.max(1, toInt(query.page, 1)),
    limit: Math.min(MAX_LIMIT, Math.max(1, toInt(query.limit, DEFAULT_LIMIT))),
  };
}

// One query returns both the requested page and the total number of matches.
function buildListPipeline({ match, sort, page, limit }) {
  return [
    { $match: match },
    {
      $addFields: {
        severityRank: { $indexOfArray: [SEVERITY_ORDER, '$severity'] },
        dueSort: { $ifNull: ['$dueAt', NO_DUE_DATE] },
        resolvedRank: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] },
      },
    },
    { $sort: sort },
    {
      $facet: {
        items: [
          { $skip: (page - 1) * limit },
          { $limit: limit },
          { $project: { severityRank: 0, dueSort: 0, resolvedRank: 0 } },
        ],
        total: [{ $count: 'n' }],
      },
    },
  ];
}

module.exports = { parseListQuery, buildListPipeline, SORTS, DEFAULT_LIMIT, MAX_LIMIT };
