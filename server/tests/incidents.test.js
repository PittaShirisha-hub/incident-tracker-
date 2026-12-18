const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const Incident = require('../src/models/Incident');
const { signUp, api } = require('./helpers');

let mongo;
let admin; // first account, so the admin
let ravi; // reporter
let neha; // another reporter

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  admin = await signUp('Asha Admin', 'asha@example.com');
  ravi = await signUp('Ravi Reporter', 'ravi@example.com');
  neha = await signUp('Neha Reporter', 'neha@example.com');
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});
afterEach(() => Incident.deleteMany({}));

const create = (body = {}, who = admin) =>
  api.post('/api/incidents', who, { title: 'DB latency spike', severity: 'high', ...body });
const hoursFromNow = (h) => new Date(Date.now() + h * 3600000).toISOString();

describe('authentication', () => {
  it('rejects requests without a valid token', async () => {
    expect((await api.get('/api/incidents')).status).toBe(401);
    expect((await api.get('/api/incidents/stats')).status).toBe(401);
    expect((await api.get('/api/incidents', { token: 'garbage' })).status).toBe(401);
  });
});

describe('POST /api/incidents', () => {
  it('creates an incident owned by the caller, with a timeline entry and a default due date', async () => {
    const res = await create({ assignee: 'Asha', severity: 'critical' }, ravi);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      title: 'DB latency spike',
      status: 'open',
      assignee: 'Asha',
      reportedBy: ravi.user._id,
      reportedByName: 'Ravi Reporter',
    });
    expect(res.body.timeline).toHaveLength(1);
    expect(res.body.timeline[0]).toMatchObject({ note: 'Incident created', by: 'Ravi Reporter' });

    // Critical incidents get a 4 hour SLA.
    const hours = (new Date(res.body.dueAt) - Date.now()) / 3600000;
    expect(hours).toBeGreaterThan(3.9);
    expect(hours).toBeLessThanOrEqual(4);
  });

  it('accepts an explicit due date, and null for no due date', async () => {
    const due = hoursFromNow(10);
    expect((await create({ dueAt: due })).body.dueAt).toBe(due);
    expect((await create({ dueAt: null })).body.dueAt).toBeNull();
  });

  it('rejects a missing title, a bad severity and a bad due date', async () => {
    const noTitle = await api.post('/api/incidents', admin, { severity: 'low' });
    expect(noTitle.status).toBe(400);
    expect(noTitle.body.errors[0]).toMatch(/title/i);
    expect((await create({ severity: 'urgent' })).status).toBe(400);
    expect((await create({ dueAt: 'not a date' })).status).toBe(400);
  });

  it('ignores status and ownership fields sent by the client', async () => {
    const res = await create({ status: 'resolved', reportedBy: neha.user._id, reportedByName: 'Someone' }, ravi);
    expect(res.body.status).toBe('open');
    expect(res.body.reportedBy).toBe(ravi.user._id);
    expect(res.body.reportedByName).toBe('Ravi Reporter');
  });
});

describe('GET /api/incidents', () => {
  it('returns a paginated envelope', async () => {
    for (let i = 1; i <= 5; i++) await create({ title: `Incident ${i}` });
    const res = await api.get('/api/incidents?limit=2&page=2', admin);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ total: 5, page: 2, limit: 2, pages: 3 });
    expect(res.body.items).toHaveLength(2);
    // Newest first: page 2 of [5,4,3,2,1] is [3,2].
    expect(res.body.items.map((i) => i.title)).toEqual(['Incident 3', 'Incident 2']);
  });

  it('caps the page size and treats bad paging values as defaults', async () => {
    const res = await api.get('/api/incidents?limit=9999&page=abc', admin);
    expect(res.body.limit).toBe(50);
    expect(res.body.page).toBe(1);
  });

  it('filters by severity, status and search text', async () => {
    await create({ title: 'API down', severity: 'critical' });
    await create({ title: 'Slow dashboard', severity: 'low' });

    const bySeverity = await api.get('/api/incidents?severity=critical', admin);
    expect(bySeverity.body.items).toHaveLength(1);
    expect((await api.get('/api/incidents?q=dash', admin)).body.items[0].title).toBe('Slow dashboard');
    expect((await api.get('/api/incidents?status=resolved', admin)).body.items).toHaveLength(0);
  });

  it('treats regex characters in search as plain text', async () => {
    expect((await api.get('/api/incidents?q=(', admin)).status).toBe(200);
  });

  it('sorts by severity, oldest and due date', async () => {
    await create({ title: 'Low one', severity: 'low', dueAt: hoursFromNow(1) });
    await create({ title: 'Critical one', severity: 'critical', dueAt: hoursFromNow(50) });
    await create({ title: 'No due date', severity: 'medium', dueAt: null });

    const titles = async (sort) => (await api.get(`/api/incidents?sort=${sort}`, admin)).body.items.map((i) => i.title);
    expect((await titles('severity'))[0]).toBe('Critical one');
    expect(await titles('oldest')).toEqual(['Low one', 'Critical one', 'No due date']);
    expect(await titles('due')).toEqual(['Low one', 'Critical one', 'No due date']);
    expect((await api.get('/api/incidents?sort=bogus', admin)).status).toBe(200);
  });

  it('puts resolved incidents last when sorting by due date', async () => {
    const { body } = await create({ title: 'Resolved soon-due', dueAt: hoursFromNow(1) });
    await create({ title: 'Open later-due', dueAt: hoursFromNow(30) });
    await api.patch(`/api/incidents/${body._id}/status`, admin, { status: 'resolved' });
    const res = await api.get('/api/incidents?sort=due', admin);
    expect(res.body.items.map((i) => i.title)).toEqual(['Open later-due', 'Resolved soon-due']);
  });

  it('filters overdue incidents (past due and not resolved)', async () => {
    await create({ title: 'Late', dueAt: hoursFromNow(-2) });
    await create({ title: 'On time', dueAt: hoursFromNow(5) });
    const done = await create({ title: 'Late but resolved', dueAt: hoursFromNow(-3) });
    await api.patch(`/api/incidents/${done.body._id}/status`, admin, { status: 'resolved' });

    const res = await api.get('/api/incidents?overdue=true', admin);
    expect(res.body.items.map((i) => i.title)).toEqual(['Late']);
  });

  it('filters to incidents reported by the caller', async () => {
    await create({ title: 'Ravi 1' }, ravi);
    await create({ title: 'Neha 1' }, neha);
    const res = await api.get('/api/incidents?mine=true', ravi);
    expect(res.body.items.map((i) => i.title)).toEqual(['Ravi 1']);
  });
});

describe('single incident routes', () => {
  it('returns 400 for a malformed id and 404 for an unknown id', async () => {
    expect((await api.get('/api/incidents/abc', admin)).status).toBe(400);
    const unknown = new mongoose.Types.ObjectId();
    expect((await api.get(`/api/incidents/${unknown}`, admin)).status).toBe(404);
  });

  it('lets the reporter update their own incident, including the due date', async () => {
    const { body } = await create({}, ravi);
    const res = await api.put(`/api/incidents/${body._id}`, ravi, { title: 'Renamed incident', severity: 'low', dueAt: null });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ title: 'Renamed incident', severity: 'low', dueAt: null });
  });

  it('keeps fields that a PUT does not mention', async () => {
    const { body } = await create({ description: 'Original text', assignee: 'Priya' }, ravi);
    const res = await api.put(`/api/incidents/${body._id}`, ravi, { title: 'Only the title changes' });
    expect(res.body).toMatchObject({ description: 'Original text', assignee: 'Priya' });
    expect(res.body.dueAt).toBe(body.dueAt);
  });

  it('changes status and records who did it in the timeline', async () => {
    const { body } = await create({}, ravi);
    const res = await api.patch(`/api/incidents/${body._id}/status`, ravi, { status: 'investigating', note: 'Looking at logs' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('investigating');
    expect(res.body.timeline).toHaveLength(2);
    expect(res.body.timeline[1]).toMatchObject({ note: 'Looking at logs', by: 'Ravi Reporter' });

    const same = await api.patch(`/api/incidents/${body._id}/status`, ravi, { status: 'investigating' });
    expect(same.status).toBe(400);
  });
});

describe('roles and permissions', () => {
  it("stops a reporter changing someone else's incident", async () => {
    const { body } = await create({}, ravi);
    const edit = await api.put(`/api/incidents/${body._id}`, neha, { title: 'Hijacked title' });
    expect(edit.status).toBe(403);
    const move = await api.patch(`/api/incidents/${body._id}/status`, neha, { status: 'resolved' });
    expect(move.status).toBe(403);
    expect((await api.get(`/api/incidents/${body._id}`, neha)).body.title).toBe('DB latency spike');
  });

  it('lets an admin change any incident', async () => {
    const { body } = await create({}, ravi);
    const res = await api.put(`/api/incidents/${body._id}`, admin, { title: 'Edited by admin' });
    expect(res.status).toBe(200);
    expect((await api.patch(`/api/incidents/${body._id}/status`, admin, { status: 'resolved' })).status).toBe(200);
  });

  it('only lets admins delete', async () => {
    const { body } = await create({}, ravi);
    expect((await api.delete(`/api/incidents/${body._id}`, ravi)).status).toBe(403);
    expect((await api.delete(`/api/incidents/${body._id}`, admin)).status).toBe(200);
    expect((await api.get(`/api/incidents/${body._id}`, admin)).status).toBe(404);
  });
});

describe('GET /api/incidents/stats', () => {
  it('returns counts by severity and status, plus overdue', async () => {
    await create({ severity: 'high', dueAt: hoursFromNow(-1) });
    await create({ severity: 'low' });
    const res = await api.get('/api/incidents/stats', ravi);
    expect(res.body.total).toBe(2);
    expect(res.body.bySeverity).toMatchObject({ high: 1, low: 1, critical: 0 });
    expect(res.body.byStatus.open).toBe(2);
    expect(res.body.overdue).toBe(1);
  });
});

describe('GET /api/incidents/export.csv', () => {
  it('lets an admin download CSV, escaping tricky values', async () => {
    await create({ title: 'API down', description: 'Said "500", twice', assignee: '=HYPERLINK("x")' }, ravi);
    const res = await api.get('/api/incidents/export.csv', admin);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="incidents-\d{4}-\d{2}-\d{2}\.csv"/);
    const lines = res.text.replace(/^\uFEFF/, '').trim().split('\r\n');
    expect(lines[0]).toBe('ID,Title,Description,Severity,Status,Assignee,Reported by,Created,Due,Updated,Resolved');
    expect(res.text).toContain('"Said ""500"", twice"');
    expect(res.text).toContain(`"'=HYPERLINK(""x"")"`);
    expect(res.text).toContain('Ravi Reporter');
  });

  it('respects the same filters as the list', async () => {
    await create({ title: 'API down', severity: 'critical' });
    await create({ title: 'Slow dashboard', severity: 'low' });
    const res = await api.get('/api/incidents/export.csv?severity=critical', admin);
    expect(res.text).toContain('API down');
    expect(res.text).not.toContain('Slow dashboard');
  });

  it('is admin only', async () => {
    expect((await api.get('/api/incidents/export.csv', ravi)).status).toBe(403);
    expect((await api.get('/api/incidents/export.csv')).status).toBe(401);
  });
});

describe('GET /api/incidents/trends', () => {
  it('returns a zero-filled daily series with totals', async () => {
    const { body: a } = await create({ title: 'Cache failure' });
    await create({ title: 'Disk full' });
    await api.patch(`/api/incidents/${a._id}/status`, admin, { status: 'resolved', note: 'fixed' });

    const res = await api.get('/api/incidents/trends?days=7&tz=UTC', ravi);
    expect(res.status).toBe(200);
    expect(res.body.series).toHaveLength(7);
    expect(res.body.totals).toEqual({ reported: 2, resolved: 1 });
    expect(res.body.avgResolutionHours).toBeGreaterThanOrEqual(0);
    expect(res.body.series[0]).toEqual({ date: expect.any(String), reported: 0, resolved: 0 });
  });

  it('clamps the range and tolerates an unknown time zone', async () => {
    const res = await api.get('/api/incidents/trends?days=500&tz=Bad/Zone', admin);
    expect(res.status).toBe(200);
    expect(res.body.days).toBe(90);
    expect(res.body.timeZone).toBe('UTC');
    expect(res.body.avgResolutionHours).toBeNull();
  });
});
