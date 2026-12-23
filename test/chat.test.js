const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

// Sign every request in as a test user; Firebase isn't what is being tested.
const authPath = require.resolve('../middleware/auth');
require.cache[authPath] = {
  id: authPath, filename: authPath, loaded: true,
  exports: { protect: (req, res, next) => { req.user = { uid: 'u1', timeZone: 'UTC' }; next(); } },
};
const Note = require('../models/Note');
const Session = require('../models/Session');
const User = require('../models/User');
const chatRoutes = require('../routes/chat');

process.env.OPENROUTER_API_KEY = 'test-key';
const realFetch = global.fetch;

const setup = async (t, providerResponse) => {
  const session = { noteId: 'n1', title: 'New chat', messages: [], save: async () => { session.saved = [...session.messages]; } };
  t.mock.method(Session, 'findOne', async () => session);
  t.mock.method(Note, 'findOne', async () => ({ title: 'Bio', chunks: ['Cells divide.'] }));
  t.mock.method(User, 'updateOne', async () => ({}));
  t.mock.method(console, 'error', () => {});
  t.mock.method(global, 'fetch', async (url, init) =>
    (String(url).includes('openrouter.ai') ? providerResponse(init) : realFetch(url, init)));

  const server = express().use(express.json(), chatRoutes).listen(0);
  t.after(() => { server.closeAllConnections(); server.close(); });
  await new Promise((resolve) => { server.once('listening', resolve); });
  const ask = (signal) => realFetch(`http://localhost:${server.address().port}/message`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
    body: JSON.stringify({ sessionId: 's1', message: 'How do cells divide?' }),
  });
  return { session, ask };
};
const until = async (check) => {
  for (let i = 0; i < 100 && !check(); i++) await new Promise((resolve) => { setTimeout(resolve, 10); });
};
const delta = (text) => new TextEncoder().encode(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`);

test('pressing Stop keeps the partial answer in the chat history', async (t) => {
  const { session, ask } = await setup(t, ({ signal }) => new Response(new ReadableStream({
    start(c) { c.enqueue(delta('Cells divide by')); signal.addEventListener('abort', () => c.error(signal.reason)); },
  })));
  const stop = new AbortController();
  const res = await ask(stop.signal);
  await res.body.getReader().read();
  stop.abort();
  await until(() => session.saved?.length === 2);
  assert.deepEqual(session.saved?.map((m) => [m.role, m.content]), [
    ['user', 'How do cells divide?'], ['assistant', 'Cells divide by'],
  ]);
});

test('a failed AI call does not leave an unanswered question in the history', async (t) => {
  const { session, ask } = await setup(t, () => Response.json({ error: { message: 'down' } }, { status: 503 }));
  assert.match(await (await ask()).text(), /"error"/);
  assert.deepEqual(session.messages, []);
});
