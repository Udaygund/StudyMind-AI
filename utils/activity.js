const User = require('../models/User');

const DAY_MS = 86_400_000;

/** Calendar day (YYYY-MM-DD) in the student's time zone. */
const dayKey = (timeZone = 'UTC', now = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

/** The last `n` calendar days ending today, oldest first. */
const lastDays = (n, timeZone, now) => {
  const today = Date.parse(dayKey(timeZone, now));
  return Array.from({ length: n }, (_, i) => new Date(today - (n - 1 - i) * DAY_MS).toISOString().slice(0, 10));
};

/** Record that the user studied today (fire-and-forget). */
const recordActivity = ({ uid, timeZone }) =>
  User.updateOne({ uid }, { $addToSet: { activityDays: dayKey(timeZone) } }).catch(() => {});

/** Consecutive-day streak ending today (or yesterday, so it doesn't reset at midnight). */
const computeStreak = (days = [], timeZone, now) => {
  const set = new Set(days);
  let day = Date.parse(dayKey(timeZone, now));
  const key = () => new Date(day).toISOString().slice(0, 10);
  if (!set.has(key())) day -= DAY_MS;
  let streak = 0;
  while (set.has(key())) {
    streak++;
    day -= DAY_MS;
  }
  return streak;
};

module.exports = { recordActivity, computeStreak, dayKey, lastDays };
