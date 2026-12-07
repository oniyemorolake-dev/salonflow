// SalonFlow auth: bcrypt password hashing + JWT sessions, all inside the API.
// No external auth service (per the approved architecture: JWT over server sessions).
const jwt = require('jsonwebtoken');
const pool = require('./db');

if (!process.env.JWT_SECRET && process.env.NODE_ENV === 'production') {
  // Never run a deployed API with a guessable signing key.
  throw new Error('JWT_SECRET must be set when NODE_ENV=production');
}
const JWT_SECRET = process.env.JWT_SECRET || 'salonflow-dev-secret';
if (!process.env.JWT_SECRET) {
  console.warn(
    'AUTH: JWT_SECRET is not set — using a dev default. Demo only: set a real secret for real use.'
  );
}

function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, name: user.name },
    JWT_SECRET,
    { expiresIn: '12h' }
  );
}

// Require a valid Bearer token on protected routes. The account is re-read
// from the database on every request, so a deactivated account or a role
// change takes effect immediately, not when the 12-hour token expires.
async function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Missing token' });
  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch (e) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
  try {
    const { rows } = await pool.query(
      'SELECT id, name, email, role, hourly_rate, active FROM users WHERE id = $1',
      [payload.id]
    );
    const user = rows[0];
    if (!user || !user.active) {
      return res.status(401).json({ error: 'This account is no longer active' });
    }
    req.user = user;
    next();
  } catch (e) {
    next(e);
  }
}

// Owner-only routes (staff management, payroll).
function requireOwner(req, res, next) {
  if (req.user.role !== 'owner') return res.status(403).json({ error: 'Owner only' });
  next();
}

module.exports = { signToken, authenticate, requireOwner };
