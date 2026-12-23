const test = require('node:test');
const assert = require('node:assert/strict');
const { chunkText, retrieveRelevantChunks, sampleChunks, tokenize } = require('../utils/chunker');

const filler = (n) => Array.from({ length: n }, (_, i) => `Inheritance fact ${i} lets a subclass reuse behaviour. `).join('');

test('questions containing Object.prototype names still retrieve notes', () => {
  const chunks = [...chunkText(filler(100)), 'A constructor initialises a new object.'];
  const context = retrieveRelevantChunks(chunks, 'What is a constructor?', 3);
  assert.match(context, /A constructor initialises/);
});

test('combining marks stay attached to their word (Hindi)', () => {
  assert.deepEqual(tokenize('प्रकाश संश्लेषण'), ['प्रकाश', 'संश्लेषण']);
});

test('short notes are sent whole, even when no words match the question', () => {
  // Neither chunk contains a word from the question.
  const chunks = ['Mitochondria make ATP.', 'Ribosomes build proteins.'];
  assert.equal(retrieveRelevantChunks(chunks, 'cell energy', 5), chunks.join('\n\n---\n\n'));
});

test('a question matching little of a long note still gets a full, spread-out context', () => {
  const chunks = Array.from({ length: 60 }, (_, i) => (i === 7 ? 'The main valve.' : `Topic number${i}.`));
  for (const [question, mustInclude] of [['Summarize the main idea', 'The main valve.'], ['zzz', 'Topic number0.']]) {
    const context = retrieveRelevantChunks(chunks, question, 30).split('\n\n---\n\n');
    assert.ok(context.length >= 29 && context.length <= 30, `${context.length} chunks`);
    assert.ok(context.includes(mustInclude));
    assert.ok(context.includes('Topic number59.'));
  }
});

test('sampling a long note covers both its beginning and its end', () => {
  const chunks = Array.from({ length: 100 }, (_, i) => `chunk-${i}`);
  const picked = sampleChunks(chunks, 10).split('\n\n---\n\n');
  assert.equal(picked.length, 10);
  assert.equal(picked[0], 'chunk-0');
  assert.equal(picked[9], 'chunk-99');
});
