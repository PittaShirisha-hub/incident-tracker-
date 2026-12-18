const request = require('supertest');
const app = require('../src/app');

// Registers a user through the API and returns { token, user }. The first account on an empty database is the admin.
async function signUp(name, email, password = 'Passw0rd!') {
  const res = await request(app).post('/api/auth/register').send({ name, email, password });
  if (res.status !== 201) throw new Error(`signUp failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

// api.get(url, who) etc. send the request as that signed-in user.
const send = (method) => (url, who, body) => {
  const req = request(app)[method](url);
  if (who) req.set('Authorization', `Bearer ${who.token}`);
  return body === undefined ? req : req.send(body);
};
const api = { get: send('get'), post: send('post'), put: send('put'), patch: send('patch'), delete: send('delete') };

module.exports = { signUp, api };
