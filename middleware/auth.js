const { initFirebase } = require('../config/firebase');

/** The browser's IANA time zone, or UTC if missing or not a real zone. */
const parseTimeZone = (timeZone) => {
  if (!timeZone) return 'UTC';
  try {
    return new Intl.DateTimeFormat('en', { timeZone }).resolvedOptions().timeZone;
  } catch {
    return 'UTC';
  }
};

const protect = async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Not authorized — no token' });
  }

  const firebase = initFirebase();
  if (!firebase) {
    return res.status(503).json({ message: 'Auth service not configured' });
  }

  try {
    const decoded = await firebase.auth().verifyIdToken(header.slice(7).trim());
    req.user = {
      uid:         decoded.uid,
      email:       decoded.email || '',
      displayName: decoded.name || '',
      photoURL:    decoded.picture || '',
      timeZone:    parseTimeZone(req.headers['x-timezone']),
    };
  } catch (err) {
    const expired = err?.code === 'auth/id-token-expired';
    return res.status(401).json({ message: expired ? 'Session expired — please sign in again' : 'Not authorized — invalid token' });
  }
  return next();
};

module.exports = { protect };
