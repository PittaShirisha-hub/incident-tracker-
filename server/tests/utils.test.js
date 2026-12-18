const { csvCell, toCsv } = require('../src/utils/csv');
const { validTimeZone, dayKeys } = require('../src/utils/dates');

describe('csvCell', () => {
  it('leaves plain text alone and blanks null/undefined', () => {
    expect(csvCell('hello')).toBe('hello');
    expect(csvCell(null)).toBe('');
    expect(csvCell(undefined)).toBe('');
  });
  it('quotes commas, quotes and newlines', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('line1\nline2')).toBe('"line1\nline2"');
  });
  it('neutralises spreadsheet formulas', () => {
    expect(csvCell('=SUM(A1:A9)')).toBe("'=SUM(A1:A9)");
    expect(csvCell('@cmd')).toBe("'@cmd");
  });
  it('writes dates as ISO strings', () => {
    expect(csvCell(new Date('2026-12-17T10:00:00Z'))).toBe('2026-12-17T10:00:00.000Z');
  });
});

describe('toCsv', () => {
  it('writes a header row and one line per row', () => {
    const cols = [{ label: 'A', get: (r) => r.a }, { label: 'B', get: (r) => r.b }];
    expect(toCsv(cols, [{ a: 1, b: 'x,y' }])).toBe('A,B\r\n1,"x,y"\r\n');
  });
});

describe('dates', () => {
  it('falls back to UTC for bad time zones', () => {
    expect(validTimeZone('Nope/Nowhere')).toBe('UTC');
    expect(validTimeZone(undefined)).toBe('UTC');
    expect(validTimeZone('Asia/Kolkata')).toBe('Asia/Kolkata');
  });
  it('returns consecutive dates ending today in the given zone', () => {
    // 22:00 UTC on 17 Dec is already 18 Dec in Kolkata (UTC+5:30).
    const now = new Date('2026-12-17T22:00:00Z');
    expect(dayKeys(3, 'UTC', now)).toEqual(['2026-12-15', '2026-12-16', '2026-12-17']);
    expect(dayKeys(3, 'Asia/Kolkata', now)).toEqual(['2026-12-16', '2026-12-17', '2026-12-18']);
  });
});

const { hashPassword, verifyPassword } = require('../src/utils/password');
const { sign, verify } = require('../src/utils/token');
const { createLimiter } = require('../src/utils/rateLimit');
const { defaultDueAt } = require('../src/utils/sla');
const { canModify } = require('../src/utils/permissions');
const { parseListQuery, buildListPipeline } = require('../src/utils/listQuery');

describe('password', () => {
  it('verifies the right password only, with a different salt each time', async () => {
    const a = await hashPassword('Passw0rd!');
    const b = await hashPassword('Passw0rd!');
    expect(a).not.toBe(b);
    expect(await verifyPassword('Passw0rd!', a)).toBe(true);
    expect(await verifyPassword('passw0rd!', a)).toBe(false);
    expect(await verifyPassword('x', 'not-a-hash')).toBe(false);
    expect(await verifyPassword('x', undefined)).toBe(false);
  });
});

describe('token', () => {
  it('round-trips a payload', () => {
    expect(verify(sign({ sub: 'u1' }))).toMatchObject({ sub: 'u1' });
  });
  it('rejects expired, tampered and malformed tokens', () => {
    expect(verify(sign({ sub: 'u1' }, 60, Date.now() - 120000))).toBeNull();
    const [h, b, s] = sign({ sub: 'u1' }).split('.');
    const evil = Buffer.from(JSON.stringify({ sub: 'u2', exp: 9999999999 })).toString('base64url');
    expect(verify(`${h}.${evil}.${s}`)).toBeNull();
    expect(verify(`${h}.${b}.`)).toBeNull();
    expect(verify('a.b')).toBeNull();
    expect(verify(undefined)).toBeNull();
    // "alg: none" style token
    const none = Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url');
    expect(verify(`${none}.${b}.`)).toBeNull();
  });
});

describe('rate limiter', () => {
  it('blocks after max failures until the window passes, and resets on success', () => {
    const l = createLimiter({ windowMs: 1000, max: 2 });
    const t = 1000;
    l.fail('k', t);
    expect(l.retryAfter('k', t)).toBe(0);
    l.fail('k', t);
    expect(l.retryAfter('k', t)).toBe(1);
    expect(l.retryAfter('other', t)).toBe(0);
    expect(l.retryAfter('k', t + 1001)).toBe(0);
    l.reset('k');
    expect(l.retryAfter('k', t)).toBe(0);
  });
});

describe('sla', () => {
  it('adds hours by severity and defaults to medium', () => {
    const from = new Date('2026-12-18T00:00:00Z');
    expect(defaultDueAt('critical', from).toISOString()).toBe('2026-12-18T04:00:00.000Z');
    expect(defaultDueAt('low', from).toISOString()).toBe('2026-12-25T00:00:00.000Z');
    expect(defaultDueAt('nonsense', from).toISOString()).toBe('2026-12-21T00:00:00.000Z');
  });
});

describe('permissions', () => {
  it('lets admins and owners change an incident', () => {
    const incident = { reportedBy: 'u1' };
    expect(canModify({ _id: 'u2', role: 'admin' }, incident)).toBe(true);
    expect(canModify({ _id: 'u1', role: 'reporter' }, incident)).toBe(true);
    expect(canModify({ _id: 'u2', role: 'reporter' }, incident)).toBe(false);
    expect(canModify({ _id: 'u2', role: 'reporter' }, { reportedBy: null })).toBe(false);
  });
});

describe('list query', () => {
  it('applies defaults and limits', () => {
    const q = parseListQuery({});
    expect(q).toMatchObject({ match: {}, sortKey: 'newest', page: 1, limit: 10 });
    expect(parseListQuery({ limit: '1000', page: '-3', sort: 'nope' })).toMatchObject({ limit: 50, page: 1, sortKey: 'newest' });
    expect(parseListQuery({ limit: '0' }).limit).toBe(1);
  });
  it('combines filters with $and', () => {
    const now = new Date('2026-12-18T00:00:00Z');
    const { match } = parseListQuery({ severity: 'high', overdue: 'true', mine: 'true' }, { _id: 'u1' }, now);
    expect(match.$and).toEqual([
      { severity: 'high' },
      { dueAt: { $lt: now } },
      { status: { $ne: 'resolved' } },
      { reportedBy: 'u1' },
    ]);
  });
  it('ignores repeated (array) params and escapes search text', () => {
    expect(parseListQuery({ severity: ['a', 'b'] }).match).toEqual({});
    const { match } = parseListQuery({ q: 'a.b(' });
    expect(match.$and[0].$or[0].title.source).toBe('a\\.b\\(');
  });
  it('builds a pipeline that sorts, pages and counts', () => {
    const q = parseListQuery({ sort: 'severity', page: '3', limit: '5' });
    const pipeline = buildListPipeline(q);
    expect(pipeline[2].$sort).toEqual({ severityRank: -1, createdAt: -1, _id: -1 });
    expect(pipeline[3].$facet.items[0]).toEqual({ $skip: 10 });
    expect(pipeline[3].$facet.items[1]).toEqual({ $limit: 5 });
    expect(pipeline[3].$facet.total).toEqual([{ $count: 'n' }]);
  });
});
