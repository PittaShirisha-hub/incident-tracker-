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

describe('incident update handler', () => {
  it('adds a timeline entry with kind "edit" when there are changes', async () => {
    const { body } = await create({}, ravi);
    const res = await api.patch(`/api/incidents/${body._id}`, ravi, { title: 'Updated title', note: 'Updated description' });
    
    expect(res.status).toBe(200);
    expect(res.body.timeline).toHaveLength(2);
    expect(res.body.timeline[1]).toMatchObject({
      kind: 'edit',
      note: 'Updated description',
      by: 'Ravi Reporter'
    });
  });

  it('does not add a timeline entry when there are no changes', async () => {
    const { body } = await create({}, ravi);
    // Send back exactly the same title and severity so describeChanges finds nothing changed.
    const res = await api.put(`/api/incidents/${body._id}`, ravi, { title: 'DB latency spike', severity: 'high' });
    
    expect(res.status).toBe(200);
    expect(res.body.timeline).toHaveLength(1); // only the initial "Incident created" entry
  });

  it('editing a resolved incident does not count as a new resolution in trends', async () => {
    const { body: incident1 } = await create({ status: 'open' }, ravi);
    
    // First, resolve the incident (this should count as a resolution)
    await api.patch(`/api/incidents/${incident1._id}/status`, admin, { status: 'resolved', note: 'Fixed issue' });
    const resAfterResolution = await api.get('/api/incidents/trends?days=7&tz=UTC', ravi);
    expect(resAfterResolution.body.totals.resolved).toBe(1);
    
    // Now edit with no status change (just update title)
    await api.put(`/api/incidents/${incident1._id}`, ravi, { title: 'Updated title' });
    
    // Trends should still show only 1 resolved incident
    const resAfterEdit = await api.get('/api/incidents/trends?days=7&tz=UTC', ravi);
    expect(resAfterEdit.body.totals.resolved).toBe(1);
  });
});