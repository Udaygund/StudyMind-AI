const test = require('node:test');
const assert = require('node:assert/strict');
const { dayKey, lastDays, computeStreak } = require('../utils/activity');

// 20:00 UTC on 1 March is already 01:30 on 2 March in India.
const now = new Date('2026-03-01T20:00:00Z');

test('the study day follows the student\'s time zone', () => {
  assert.equal(dayKey('Asia/Kolkata', now), '2026-03-02');
  assert.equal(dayKey('UTC', now), '2026-03-01');
});

test('lastDays crosses month ends, oldest first', () => {
  assert.deepEqual(lastDays(3, 'Asia/Kolkata', now), ['2026-02-28', '2026-03-01', '2026-03-02']);
});

test('streak counts back from today, or yesterday if today is not done yet', () => {
  assert.equal(computeStreak(['2026-02-28', '2026-03-01', '2026-03-02'], 'Asia/Kolkata', now), 3);
  assert.equal(computeStreak(['2026-02-28', '2026-03-01'], 'Asia/Kolkata', now), 2);
  assert.equal(computeStreak(['2026-02-27'], 'Asia/Kolkata', now), 0);
});
