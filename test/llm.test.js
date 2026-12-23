const test = require('node:test');
const assert = require('node:assert/strict');
const { generateJSONArray, generateTextStream } = require('../utils/llm');

process.env.OPENROUTER_API_KEY = 'test-key';

const mockFetch = (t, response) => {
  const calls = [];
  t.mock.method(global, 'fetch', async (url, init) => { calls.push(JSON.parse(init.body)); return response(); });
  t.mock.method(console, 'error', () => {});
  return calls;
};
const completion = (content, finish_reason = 'stop') => () =>
  Response.json({ choices: [{ message: { content }, finish_reason }] });

test('returns the list the model wrapped in an object', async (t) => {
  mockFetch(t, completion('{"cards":[{"question":"q","answer":"a"}]}'));
  assert.deepEqual(await generateJSONArray('p'), [{ question: 'q', answer: 'a' }]);
});

test('a reply cut off at the token cap is reported clearly, not as a SyntaxError', async (t) => {
  mockFetch(t, completion('{"questions":[{"question":"q1"},{"quest', 'length'));
  await assert.rejects(generateJSONArray('p'), { status: 502, expose: true, message: /cut off/ });
});

test('malformed JSON is reported as a retryable AI error', async (t) => {
  mockFetch(t, completion('{"questions":[{"question" "q1"}]}'));
  await assert.rejects(generateJSONArray('p'), { status: 502, expose: true, message: /try again/ });
});

test('missing credits give a clear message without provider account details', async (t) => {
  mockFetch(t, () => Response.json({ error: { message: 'This account never purchased credits' } }, { status: 402 }));
  await assert.rejects(generateJSONArray('p'), (err) => {
    assert.equal(err.status, 502);
    assert.match(err.message, /out of credits/);
    assert.doesNotMatch(err.message, /never purchased/);
    return true;
  });
});

test('hidden reasoning is kept low so it cannot use up the answer budget', async (t) => {
  const calls = mockFetch(t, completion('[]'));
  await generateJSONArray('p', { maxTokens: 1234 });
  assert.deepEqual(calls[0].reasoning, { effort: 'low' });
  assert.equal(calls[0].max_tokens, 1234);
});

test('a provider error in mid-stream is not shown word for word', async (t) => {
  mockFetch(t, () => new Response('data: {"error":{"message":"key sk-123 of owner@example.com"}}\n\n'));
  await assert.rejects(generateTextStream('p', () => {}), (err) => {
    assert.equal(err.expose, true);
    assert.doesNotMatch(err.message, /sk-123|owner@/);
    return true;
  });
});

test('a streamed answer that hits the cap says so', async (t) => {
  const sse = 'data: {"choices":[{"delta":{"content":"Hello"}}]}\n\n'
    + 'data: {"choices":[{"delta":{},"finish_reason":"length"}]}\n\ndata: [DONE]\n\n';
  mockFetch(t, () => new Response(sse));
  let streamed = '';
  const full = await generateTextStream('p', (text) => { streamed += text; });
  assert.equal(full, streamed);
  assert.match(full, /^Hello[\s\S]*length limit/);
});
