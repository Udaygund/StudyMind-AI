const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

// The bearer token is the user id; Firebase isn't what is being tested.
const authPath = require.resolve('../middleware/auth');
require.cache[authPath] = {
  id: authPath, filename: authPath, loaded: true,
  exports: { protect: (req, res, next) => { req.user = { uid: req.headers.authorization, timeZone: 'UTC' }; next(); } },
};
const Note = require('../models/Note');
const OtpCode = require('../models/OtpCode');
const generateRoutes = require('../routes/generate');
const otpRoutes = require('../routes/otp');

const serve = async (t, routes) => {
  const app = express().use(express.json(), routes);
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => res.status(err.status || 500).json({ message: err.message }));
  const server = app.listen(0);
  t.after(() => { server.closeAllConnections(); server.close(); });
  await new Promise((resolve) => { server.once('listening', resolve); });
  return `http://localhost:${server.address().port}`;
};

test('saved study material is only returned to the note\'s owner', async (t) => {
  const note = { _id: '64b000000000000000000001', userId: 'owner', outputs: { summary: 'private' } };
  // Behaves like the database: every field in the filter has to match.
  t.mock.method(Note, 'findOne', (filter) => ({
    select: async () => (Object.entries(filter).every(([k, v]) => note[k] === v) ? note : null),
  }));
  const url = `${await serve(t, generateRoutes)}/outputs/${note._id}`;
  const as = (user) => fetch(url, { headers: { Authorization: user } });

  const own = await as('owner');
  assert.equal(own.status, 200);
  assert.deepEqual(await own.json(), { outputs: { summary: 'private' } });
  assert.equal((await as('someone-else')).status, 404);
});

test('a sign-in code allows at most 5 guesses, even in parallel', async (t) => {
  const record = { _id: 'r1', codeHash: '0'.repeat(64), attempts: 0 };
  t.mock.method(OtpCode, 'findOneAndUpdate', async (filter, update) => {
    if (filter.attempts && !(record.attempts < filter.attempts.$lt)) return null;
    record.attempts += update.$inc.attempts;
    return { ...record };
  });
  const url = `${await serve(t, otpRoutes)}/verify`;
  const replies = await Promise.all(Array.from({ length: 12 }, async () => {
    const res = await fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'a@example.com', code: '123456' }),
    });
    return (await res.json()).message;
  }));
  assert.equal(replies.filter((m) => /Incorrect code|Too many wrong/.test(m)).length, 5);
  assert.equal(replies.filter((m) => /no longer valid/.test(m)).length, 7);
});
