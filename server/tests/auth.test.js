const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const User = require('../src/models/User');
const { sign } = require('../src/utils/token');
const { signUp, api } = require('./helpers');

let mongo;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await User.init(); // make sure the unique email index exists before the duplicate-email test
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});
beforeEach(() => User.deleteMany({}));

describe('POST /api/auth/register', () => {
  it('makes the first account an admin and later ones reporters', async () => {
    const first = await signUp('First User', 'first@example.com');
    const second = await signUp('Second User', 'second@example.com');
    expect(first.user.role).toBe('admin');
    expect(second.user.role).toBe('reporter');
    expect(first.token).toEqual(expect.any(String));
  });

  it('never returns the password hash and stores it hashed', async () => {
    const { user } = await signUp('First User', 'first@example.com', 'Sup3rSecret!');
    expect(user.passwordHash).toBeUndefined();
    const stored = await User.findById(user._id).select('+passwordHash');
    expect(stored.passwordHash).not.toContain('Sup3rSecret!');
    expect(stored.passwordHash).toMatch(/^scrypt\$/);
  });

  it('normalises the email and rejects duplicates', async () => {
    await signUp('First User', 'First@Example.com');
    const dup = await api.post('/api/auth/register', null, { name: 'Again', email: ' first@example.COM ', password: 'Passw0rd!' });
    expect(dup.status).toBe(409);
  });

  it('validates name, email and password', async () => {
    const res = await api.post('/api/auth/register', null, { name: 'A', email: 'nope', password: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.errors).toHaveLength(3);
  });

  it('cannot be used to choose a role', async () => {
    await signUp('First User', 'first@example.com');
    const res = await api.post('/api/auth/register', null, { name: 'Sneaky', email: 's@example.com', password: 'Passw0rd!', role: 'admin' });
    expect(res.body.user.role).toBe('reporter');
  });
});

describe('POST /api/auth/login and GET /api/auth/me', () => {
  it('signs in with the right password and returns the current user', async () => {
    await signUp('First User', 'first@example.com', 'Passw0rd!');
    const login = await api.post('/api/auth/login', null, { email: 'FIRST@example.com', password: 'Passw0rd!' });
    expect(login.status).toBe(200);
    const me = await api.get('/api/auth/me', login.body);
    expect(me.body.user).toMatchObject({ email: 'first@example.com', role: 'admin' });
  });

  it('gives the same error for a wrong password and an unknown email', async () => {
    await signUp('First User', 'first@example.com', 'Passw0rd!');
    const wrong = await api.post('/api/auth/login', null, { email: 'first@example.com', password: 'nope-nope' });
    const unknown = await api.post('/api/auth/login', null, { email: 'ghost@example.com', password: 'nope-nope' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.message).toBe(unknown.body.message);
  });

  it('locks out after 10 failed attempts', async () => {
    await signUp('First User', 'lock@example.com', 'Passw0rd!');
    for (let i = 0; i < 10; i++) await api.post('/api/auth/login', null, { email: 'lock@example.com', password: 'wrong-pass' });
    const blocked = await api.post('/api/auth/login', null, { email: 'lock@example.com', password: 'Passw0rd!' });
    expect(blocked.status).toBe(429);
    expect(blocked.headers['retry-after']).toBeDefined();
  });

  it('rejects tampered, expired and orphaned tokens', async () => {
    const { token, user } = await signUp('First User', 'first@example.com');
    const [h, , s] = token.split('.');
    const forgedBody = Buffer.from(JSON.stringify({ sub: user._id, role: 'admin', exp: 9999999999 })).toString('base64url');
    expect((await api.get('/api/auth/me', { token: `${h}.${forgedBody}.${s}` })).status).toBe(401);
    expect((await api.get('/api/auth/me', { token: sign({ sub: user._id }, -10) })).status).toBe(401);

    await User.findByIdAndDelete(user._id);
    expect((await api.get('/api/auth/me', { token })).status).toBe(401);
  });
});

describe('user management (admin only)', () => {
  it('lets an admin list users and change roles; reporters are refused', async () => {
    const admin = await signUp('Admin', 'admin@example.com');
    const rep = await signUp('Rep', 'rep@example.com');

    expect((await api.get('/api/users', rep)).status).toBe(403);
    const list = await api.get('/api/users', admin);
    expect(list.body).toHaveLength(2);
    expect(list.body[0].passwordHash).toBeUndefined();

    const promote = await api.patch(`/api/users/${rep.user._id}/role`, admin, { role: 'admin' });
    expect(promote.status).toBe(200);
    expect(promote.body.role).toBe('admin');
    // The change applies on the very next request, with the same token.
    expect((await api.get('/api/users', rep)).status).toBe(200);
  });

  it('keeps at least one admin and validates the role', async () => {
    const admin = await signUp('Admin', 'admin@example.com');
    const demote = await api.patch(`/api/users/${admin.user._id}/role`, admin, { role: 'reporter' });
    expect(demote.status).toBe(400);
    expect(demote.body.errors[0]).toMatch(/at least one admin/i);
    expect((await api.patch(`/api/users/${admin.user._id}/role`, admin, { role: 'superuser' })).status).toBe(400);
  });
});
