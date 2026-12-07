// SalonFlow API — Node.js + Express REST API (Phase 3 prototype).
// Endpoints match the approved architecture doc. Role checks: staff vs owner.
// Staff see only their own shifts and pay data; owners see everything.
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const pool = require('./db');
const { signToken, authenticate, requireOwner } = require('./auth');

const app = express();
// CORS_ORIGIN = comma-separated list of allowed frontend URLs (e.g. the Vercel
// URL). Left empty, any origin is allowed, which is fine for local demos.
const allowedOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
app.use(cors(allowedOrigins.length ? { origin: allowedOrigins } : undefined));
app.use(express.json());

const PORT = process.env.PORT || 5000;

// The salon's time zone. Shifts are assigned to pay-period days by the
// salon's local calendar date, not UTC (a 6 pm Calgary shift is already the
// next day in UTC).
// The time zone comes from salon settings (Admin → Salon settings), falling
// back to SALON_TZ, then America/Edmonton.
let salonTz = process.env.SALON_TZ || 'America/Edmonton';
const fmtCache = new Map();
function salonDate(ts) {
  if (!fmtCache.has(salonTz)) {
    fmtCache.set(
      salonTz,
      new Intl.DateTimeFormat('en-CA', { timeZone: salonTz, year: 'numeric', month: '2-digit', day: '2-digit' })
    );
  }
  return fmtCache.get(salonTz).format(new Date(ts)); // 'YYYY-MM-DD'
}
const validTz = (tz) => {
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

const DEFAULT_SETTINGS = {
  salon_name: 'Intshi Hair',
  timezone: salonTz,
  loyalty_points_per_visit: 10,
  rebook_weeks: 3,
  require_clock_code: true,
};
// Internal: includes clock_secret. Never send this object to the browser;
// use publicSettings() instead.
async function getSettings() {
  const { rows } = await pool.query('SELECT * FROM salon_settings WHERE id = 1');
  const s = rows[0] ? { ...DEFAULT_SETTINGS, ...rows[0] } : { ...DEFAULT_SETTINGS };
  delete s.id;
  if (validTz(s.timezone)) salonTz = s.timezone;
  return s;
}
function publicSettings(s) {
  const { clock_secret, ...rest } = s;
  return rest;
}

// ------------------------------------------------------------------ Rotating clock code
// A 6-digit code that changes every CODE_PERIOD seconds (same idea as an
// authenticator app, HMAC-based). The owner shows it on a screen at the salon;
// staff must type it to clock in or out, so they have to be there in person.
const CODE_PERIOD = 60;
const currentWindow = () => Math.floor(Date.now() / 1000 / CODE_PERIOD);

function codeFor(secret, window) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(window));
  const h = crypto.createHmac('sha256', Buffer.from(secret, 'hex')).update(msg).digest();
  const offset = h[h.length - 1] & 0x0f;
  const bin = ((h[offset] & 0x7f) << 24) | (h[offset + 1] << 16) | (h[offset + 2] << 8) | h[offset + 3];
  return String(bin % 1000000).padStart(6, '0');
}

async function clockSecret() {
  const s = await getSettings();
  if (s.clock_secret) return s.clock_secret;
  return rotateClockSecret();
}

async function rotateClockSecret() {
  const secret = crypto.randomBytes(32).toString('hex');
  const exists = (await pool.query('SELECT id FROM salon_settings WHERE id = 1')).rows.length;
  if (exists) {
    await pool.query('UPDATE salon_settings SET clock_secret = $1 WHERE id = 1', [secret]);
  } else {
    await pool.query('INSERT INTO salon_settings (id, clock_secret) VALUES (1, $1)', [secret]);
  }
  // Old codes are dead with the new secret, so the once-per-person check starts fresh.
  await pool.query('UPDATE users SET last_code_window = NULL');
  return secret;
}

// Wrong-code lockout: 5 wrong tries in 5 minutes locks that person for 5 minutes.
const badTries = new Map(); // user id -> [timestamps]
const LOCK_TRIES = 5;
const LOCK_MS = 5 * 60 * 1000;

// Returns null when the code is fine, or { status, error } to send back.
async function checkClockCode(user, code) {
  const settings = await getSettings();
  if (!settings.require_clock_code) return null;
  const now = Date.now();
  const tries = (badTries.get(user.id) || []).filter((t) => now - t < LOCK_MS);
  badTries.set(user.id, tries);
  if (tries.length >= LOCK_TRIES) {
    const wait = Math.ceil((LOCK_MS - (now - tries[0])) / 60000);
    return { status: 429, error: `Too many wrong codes. Try again in ${wait} minute${wait > 1 ? 's' : ''}.` };
  }
  const entered = String(code || '').replace(/\s/g, '');
  if (!entered) {
    return { status: 400, error: 'Enter the clock-in code shown at the salon', code_required: true };
  }
  const secret = await clockSecret();
  const w = currentWindow();
  // Accept the current code and the one just before (covers the changeover).
  const match = [w, w - 1].find((win) => codeFor(secret, win) === entered);
  if (match === undefined) {
    tries.push(now);
    const left = LOCK_TRIES - tries.length;
    return {
      status: 400,
      error: left > 0 ? `Wrong or expired code. ${left} tr${left === 1 ? 'y' : 'ies'} left.` : 'Too many wrong codes. Try again in 5 minutes.',
      code_required: true,
    };
  }
  const { rows } = await pool.query('SELECT last_code_window FROM users WHERE id = $1', [user.id]);
  const last = rows[0]?.last_code_window == null ? null : Number(rows[0].last_code_window);
  if (last !== null && last >= match) {
    return { status: 400, error: 'You already used this code. Wait for the next one.', code_required: true };
  }
  await pool.query('UPDATE users SET last_code_window = $1 WHERE id = $2', [match, user.id]);
  badTries.delete(user.id);
  return null;
}

// Activity log: who changed what. Never lets a logging failure break a request.
async function logActivity(userId, action, details = '') {
  try {
    await pool.query('INSERT INTO activity_log (user_id, action, details) VALUES ($1, $2, $3)', [
      userId,
      action,
      details,
    ]);
  } catch (e) {
    console.error('activity log failed:', e.message);
  }
}

// Add days to a 'YYYY-MM-DD' date.
function addDays(dateString, days) {
  const d = new Date(`${dateString}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// The pay period (if any) a shift falls in, by salon date.
async function periodForShift(clockIn) {
  const day = salonDate(clockIn);
  const { rows } = await pool.query('SELECT * FROM pay_periods');
  return rows.map(periodOut).find((p) => p.start_date <= day && day <= p.end_date) || null;
}

// DATE columns arrive as 'YYYY-MM-DD' strings (Supabase) or as UTC-midnight
// Dates (in-memory demo DB). Normalise both to 'YYYY-MM-DD'.
const dateStr = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v ? String(v).slice(0, 10) : v);
const periodOut = (p) => ({ ...p, start_date: dateStr(p.start_date), end_date: dateStr(p.end_date) });
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

function cleanRate(v) {
  if (v === undefined || v === null || v === '') return { ok: true, value: null };
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return { ok: false };
  return { ok: true, value: Math.round(n * 100) / 100 };
}

// Wrap async handlers so errors reach the error handler (Express 4).
const ah = (fn) => (req, res, next) => fn(req, res, next).catch(next);

// Every :id in a route must be a positive whole number.
app.param('id', (req, res, next, id) =>
  /^\d+$/.test(id) ? next() : res.status(400).json({ error: 'Invalid id' })
);

app.get('/api/health', (req, res) => res.json({ ok: true, service: 'salonflow-api' }));

// ------------------------------------------------------------------ Auth
app.post(
  '/api/auth/login',
  ah(async (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    const { rows } = await pool.query('SELECT * FROM users WHERE LOWER(email) = $1', [
      String(email).trim().toLowerCase(),
    ]);
    const user = rows[0];
    if (!user) return res.status(401).json({ error: 'Invalid email or password' });
    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) return res.status(401).json({ error: 'Invalid email or password' });
    if (!user.active) {
      return res.status(403).json({ error: 'This account has been deactivated. Please contact the salon owner.' });
    }
    await pool.query('UPDATE users SET last_login_at = now() WHERE id = $1', [user.id]);
    const safe = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      hourly_rate: user.hourly_rate,
    };
    res.json({ token: signToken(safe), user: safe });
  })
);

// JWTs are stateless: logout = the frontend deletes the token.
// This endpoint exists so the API matches the spec.
app.post('/api/auth/logout', authenticate, (req, res) => res.json({ ok: true }));

// ------------------------------------------------------------------ Staff (owner only)
app.get(
  '/api/staff',
  authenticate,
  requireOwner,
  ah(async (req, res) => {
    const { rows } = await pool.query(
      'SELECT id, name, email, role, hourly_rate, active, last_login_at FROM users ORDER BY name'
    );
    // Clocked-in-now and last shift, merged in JS (keeps the SQL portable).
    const { rows: shifts } = await pool.query('SELECT user_id, clock_in, clock_out FROM shifts');
    const info = new Map();
    for (const sh of shifts) {
      const i = info.get(sh.user_id) || { last_shift: null, clocked_in_since: null };
      if (!i.last_shift || new Date(sh.clock_in) > new Date(i.last_shift)) i.last_shift = sh.clock_in;
      if (!sh.clock_out) i.clocked_in_since = sh.clock_in;
      info.set(sh.user_id, i);
    }
    res.json(
      rows.map((u) => ({
        ...u,
        last_shift: info.get(u.id)?.last_shift || null,
        clocked_in_since: info.get(u.id)?.clocked_in_since || null,
      }))
    );
  })
);

app.get(
  '/api/staff/:id',
  authenticate,
  requireOwner,
  ah(async (req, res) => {
    const { rows } = await pool.query(
      'SELECT id, name, email, role, hourly_rate, active, last_login_at FROM users WHERE id = $1',
      [req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Staff member not found' });
    const { rows: payroll } = await pool.query(
      'SELECT pe.*, pp.start_date, pp.end_date, pp.status FROM payroll_entries pe ' +
        'JOIN pay_periods pp ON pp.id = pe.pay_period_id WHERE pe.user_id = $1 ORDER BY pp.start_date DESC',
      [req.params.id]
    );
    res.json({ staff: rows[0], payroll: payroll.map(periodOut) });
  })
);

app.post(
  '/api/staff',
  authenticate,
  requireOwner,
  ah(async (req, res) => {
    const { name, email, password, role, hourly_rate } = req.body || {};
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email and password are required' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }
    if (role && !['owner', 'staff'].includes(role)) {
      return res.status(400).json({ error: "Role must be 'owner' or 'staff'" });
    }
    const rate = cleanRate(hourly_rate);
    if (!rate.ok) return res.status(400).json({ error: 'Hourly rate must be a positive number' });
    const hash = await bcrypt.hash(password, 10);
    try {
      const { rows } = await pool.query(
        'INSERT INTO users (name, email, password_hash, role, hourly_rate) VALUES ($1, $2, $3, $4, $5) ' +
          'RETURNING id, name, email, role, hourly_rate',
        [name, String(email).trim().toLowerCase(), hash, role === 'owner' ? 'owner' : 'staff', rate.value]
      );
      await logActivity(req.user.id, 'Added staff member', `${rows[0].name} (${rows[0].role})`);
      res.status(201).json(rows[0]);
    } catch (e) {
      if (String(e.code) === '23505' || /duplicate|unique/i.test(e.message)) {
        return res.status(409).json({ error: 'Email already exists' });
      }
      throw e;
    }
  })
);

app.put(
  '/api/staff/:id',
  authenticate,
  requireOwner,
  ah(async (req, res) => {
    const { name, hourly_rate, role, password, active } = req.body || {};
    if (active !== undefined && typeof active !== 'boolean') {
      return res.status(400).json({ error: 'active must be true or false' });
    }
    if (active === false && String(req.params.id) === String(req.user.id)) {
      return res.status(400).json({ error: 'You cannot deactivate your own account' });
    }
    const before = (
      await pool.query('SELECT name, role, hourly_rate, active FROM users WHERE id = $1', [req.params.id])
    ).rows[0];
    if (!before) return res.status(404).json({ error: 'Staff member not found' });
    if (role && !['owner', 'staff'].includes(role)) {
      return res.status(400).json({ error: "Role must be 'owner' or 'staff'" });
    }
    const rate = cleanRate(hourly_rate);
    if (!rate.ok) return res.status(400).json({ error: 'Hourly rate must be a positive number' });
    if (password && String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }
    // The owner cannot demote themselves (the salon would be left with no owner).
    if (role === 'staff' && String(req.params.id) === String(req.user.id)) {
      return res.status(400).json({ error: 'You cannot remove your own owner role' });
    }
    const { rows } = await pool.query(
      'UPDATE users SET name = COALESCE($1, name), hourly_rate = COALESCE($2, hourly_rate), ' +
        'role = COALESCE($3, role), active = COALESCE($4, active) WHERE id = $5 ' +
        'RETURNING id, name, email, role, hourly_rate, active, last_login_at',
      [name || null, rate.value, role || null, active ?? null, req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Staff member not found' });
    const after = rows[0];
    const changes = [];
    if (before.name !== after.name) changes.push(`name ${before.name} → ${after.name}`);
    if (before.role !== after.role) changes.push(`role ${before.role} → ${after.role}`);
    if (Number(before.hourly_rate) !== Number(after.hourly_rate)) {
      changes.push(`rate $${Number(before.hourly_rate || 0).toFixed(2)} → $${Number(after.hourly_rate || 0).toFixed(2)}`);
    }
    if (before.active !== after.active) {
      await logActivity(req.user.id, after.active ? 'Reactivated staff member' : 'Deactivated staff member', after.name);
    }
    if (changes.length) await logActivity(req.user.id, 'Updated staff member', `${after.name}: ${changes.join(', ')}`);
    // Optional password reset by the owner (used by "Forgot password?").
    if (password) {
      const hash = await bcrypt.hash(password, 10);
      await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, req.params.id]);
      await logActivity(req.user.id, 'Reset password', after.name);
    }
    res.json(rows[0]);
  })
);

// ------------------------------------------------------------------ Shifts (clock in / out)
app.post(
  '/api/shifts/clock-in',
  authenticate,
  ah(async (req, res) => {
    const open0 = await pool.query('SELECT id FROM shifts WHERE user_id = $1 AND clock_out IS NULL', [
      req.user.id,
    ]);
    if (open0.rows.length) return res.status(400).json({ error: 'You are already clocked in' });
    const bad = await checkClockCode(req.user, (req.body || {}).code);
    if (bad) return res.status(bad.status).json(bad);
    const open = await pool.query(
      'SELECT id FROM shifts WHERE user_id = $1 AND clock_out IS NULL',
      [req.user.id]
    );
    if (open.rows.length) {
      return res
        .status(400)
        .json({ error: 'You are already clocked in', shift: open.rows[0] });
    }
    try {
      const { rows } = await pool.query(
        'INSERT INTO shifts (user_id, clock_in) VALUES ($1, now()) RETURNING *',
        [req.user.id]
      );
      res.status(201).json(rows[0]);
    } catch (e) {
      // one_open_shift_per_user index: a second clock-in raced the first.
      if (String(e.code) === '23505') return res.status(400).json({ error: 'You are already clocked in' });
      throw e;
    }
  })
);

app.post(
  '/api/shifts/:id/clock-out',
  authenticate,
  ah(async (req, res) => {
    const { rows } = await pool.query('SELECT * FROM shifts WHERE id = $1', [req.params.id]);
    const shift = rows[0];
    if (!shift) return res.status(404).json({ error: 'Shift not found' });
    if (req.user.role !== 'owner' && shift.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Not your shift' });
    }
    if (shift.clock_out) return res.status(400).json({ error: 'Already clocked out' });
    if (shift.user_id === req.user.id) {
      const bad = await checkClockCode(req.user, (req.body || {}).code);
      if (bad) return res.status(bad.status).json(bad);
    }
    const done = await pool.query(
      'UPDATE shifts SET clock_out = now() WHERE id = $1 RETURNING *',
      [req.params.id]
    );
    if (shift.user_id !== req.user.id) {
      await logActivity(req.user.id, 'Clocked out a staff member', `shift #${shift.id}`);
    }
    res.json(done.rows[0]);
  })
);

// Owner fixes a shift (e.g. a forgotten clock-out). Shifts inside an
// approved or closed pay period are locked.
app.put(
  '/api/shifts/:id',
  authenticate,
  requireOwner,
  ah(async (req, res) => {
    const { clock_in, clock_out } = req.body || {};
    const { rows } = await pool.query(
      'SELECT s.*, u.name AS staff_name FROM shifts s JOIN users u ON u.id = s.user_id WHERE s.id = $1',
      [req.params.id]
    );
    const shift = rows[0];
    if (!shift) return res.status(404).json({ error: 'Shift not found' });
    const newIn = clock_in ? new Date(clock_in) : new Date(shift.clock_in);
    const newOut = clock_out === undefined ? (shift.clock_out ? new Date(shift.clock_out) : null)
      : clock_out ? new Date(clock_out) : null;
    if (isNaN(newIn) || (newOut && isNaN(newOut))) {
      return res.status(400).json({ error: 'Times must be valid dates' });
    }
    if (newOut && newOut <= newIn) return res.status(400).json({ error: 'Clock-out must be after clock-in' });
    if (newIn > new Date() || (newOut && newOut > new Date())) {
      return res.status(400).json({ error: 'Times cannot be in the future' });
    }
    if (!newOut && shift.clock_out) {
      return res.status(400).json({ error: 'A completed shift needs a clock-out time' });
    }
    if (newOut && (newOut - newIn) / 3600000 > 24) {
      return res.status(400).json({ error: 'A shift cannot be longer than 24 hours' });
    }
    for (const t of [shift.clock_in, newIn]) {
      const p = await periodForShift(t);
      if (p && p.status !== 'open') {
        return res.status(409).json({ error: `This shift is in an ${p.status} pay period and is locked` });
      }
    }
    const { rows: done } = await pool.query(
      'UPDATE shifts SET clock_in = $1, clock_out = $2 WHERE id = $3 RETURNING *',
      [newIn.toISOString(), newOut ? newOut.toISOString() : null, req.params.id]
    );
    const fmt = (d) =>
      d ? new Date(d).toLocaleString('en-CA', { timeZone: salonTz, dateStyle: 'medium', timeStyle: 'short' }) : 'open';
    await logActivity(
      req.user.id,
      'Edited shift',
      `${shift.staff_name}: ${fmt(shift.clock_in)}–${fmt(shift.clock_out)} → ${fmt(newIn)}–${fmt(newOut)}`
    );
    res.json(done[0]);
  })
);

app.get(
  '/api/shifts',
  authenticate,
  ah(async (req, res) => {
    const { user, from, to } = req.query;
    if ((from && !isDate(from)) || (to && !isDate(to))) {
      return res.status(400).json({ error: 'from and to must be YYYY-MM-DD' });
    }
    let sql =
      'SELECT s.*, u.name AS staff_name FROM shifts s JOIN users u ON u.id = s.user_id WHERE 1=1';
    const params = [];
    if (req.user.role !== 'owner') {
      params.push(req.user.id);
      sql += ` AND s.user_id = $${params.length}`;
    } else if (user) {
      params.push(user);
      sql += ` AND s.user_id = $${params.length}`;
    }
    sql += ' ORDER BY s.clock_in DESC';
    let { rows } = await pool.query(sql, params);
    // from / to are inclusive salon-calendar dates.
    if (from) rows = rows.filter((s) => salonDate(s.clock_in) >= from);
    if (to) rows = rows.filter((s) => salonDate(s.clock_in) <= to);
    rows = rows.slice(0, 200);

    // Attach each shift's logged tasks (used by My Tasks and Timesheets).
    const byShift = new Map(rows.map((s) => [s.id, { ...s, tasks: [] }]));
    if (rows.length) {
      const ids = rows.map((s) => s.id);
      const placeholders = ids.map((_, i) => `$${i + 1}`).join(', ');
      const { rows: tasks } = await pool.query(
        'SELECT t.*, c.name AS client_name FROM shift_tasks t LEFT JOIN clients c ON c.id = t.client_id ' +
          `WHERE t.shift_id IN (${placeholders}) ORDER BY t.id`,
        ids
      );
      for (const t of tasks) byShift.get(t.shift_id)?.tasks.push(t);
    }
    res.json([...byShift.values()]);
  })
);

app.post(
  '/api/shifts/:id/tasks',
  authenticate,
  ah(async (req, res) => {
    const { description, client_id } = req.body || {};
    if (!description) return res.status(400).json({ error: 'Description is required' });
    const { rows: srows } = await pool.query('SELECT * FROM shifts WHERE id = $1', [
      req.params.id,
    ]);
    const shift = srows[0];
    if (!shift) return res.status(404).json({ error: 'Shift not found' });
    if (req.user.role !== 'owner' && shift.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Not your shift' });
    }
    if (client_id) {
      const c = await pool.query('SELECT id FROM clients WHERE id = $1', [client_id]);
      if (!c.rows[0]) return res.status(400).json({ error: 'Client not found' });
    }
    const { rows } = await pool.query(
      'INSERT INTO shift_tasks (shift_id, client_id, description) VALUES ($1, $2, $3) RETURNING *',
      [req.params.id, client_id || null, description]
    );
    res.status(201).json(rows[0]);
  })
);

// ------------------------------------------------------------------ Pay periods & payroll (owner only)
app.get(
  '/api/pay-periods',
  authenticate,
  requireOwner,
  ah(async (req, res) => {
    const { rows } = await pool.query('SELECT * FROM pay_periods ORDER BY start_date DESC');
    res.json(rows.map(periodOut));
  })
);

app.post(
  '/api/pay-periods',
  authenticate,
  requireOwner,
  ah(async (req, res) => {
    const { start_date, end_date } = req.body || {};
    if (!isDate(start_date) || !isDate(end_date)) {
      return res.status(400).json({ error: 'start_date and end_date are required (YYYY-MM-DD)' });
    }
    if (end_date < start_date) {
      return res.status(400).json({ error: 'End date must be on or after the start date' });
    }
    const { rows } = await pool.query(
      "INSERT INTO pay_periods (start_date, end_date, status) VALUES ($1, $2, 'open') RETURNING *",
      [start_date, end_date]
    );
    await logActivity(req.user.id, 'Opened pay period', `${start_date} to ${end_date}`);
    res.status(201).json(periodOut(rows[0]));
  })
);

// Payroll: hours per staff member in the period, gross pay = hours x rate
// (no commission). Computed in JS (not SQL date math) so it behaves
// identically on Supabase and on the in-memory demo database.
// Only completed shifts count; a shift belongs to the salon-calendar day it
// started on.
async function computeEntries(period) {
  const start = dateStr(period.start_date);
  const end = dateStr(period.end_date);
  // Broad UTC window first, then exact filtering by salon-local date.
  const lo = new Date(`${start}T00:00:00Z`);
  lo.setUTCDate(lo.getUTCDate() - 1);
  const hi = new Date(`${end}T00:00:00Z`);
  hi.setUTCDate(hi.getUTCDate() + 2);
  const { rows: shifts } = await pool.query(
    'SELECT s.user_id, s.clock_in, s.clock_out, u.name, u.hourly_rate ' +
      'FROM shifts s JOIN users u ON u.id = s.user_id ' +
      'WHERE s.clock_out IS NOT NULL AND s.clock_in >= $1 AND s.clock_in < $2',
    [lo.toISOString(), hi.toISOString()]
  );

  const totals = new Map();
  for (const s of shifts) {
    const day = salonDate(s.clock_in);
    if (day < start || day > end) continue;
    const hours = (new Date(s.clock_out) - new Date(s.clock_in)) / 3600000;
    const entry = totals.get(s.user_id) || {
      user_id: s.user_id,
      name: s.name,
      hourly_rate: Number(s.hourly_rate) || 0,
      total_hours: 0,
    };
    entry.total_hours += hours;
    totals.set(s.user_id, entry);
  }

  const entries = [];
  for (const entry of totals.values()) {
    entry.total_hours = Math.round(entry.total_hours * 100) / 100;
    entry.gross_pay = Math.round(entry.total_hours * entry.hourly_rate * 100) / 100;
    const existing = await pool.query(
      'SELECT id FROM payroll_entries WHERE pay_period_id = $1 AND user_id = $2',
      [period.id, entry.user_id]
    );
    const { rows } = existing.rows.length
      ? await pool.query(
          'UPDATE payroll_entries SET total_hours = $1, gross_pay = $2 WHERE id = $3 RETURNING *',
          [entry.total_hours, entry.gross_pay, existing.rows[0].id]
        )
      : await pool.query(
          'INSERT INTO payroll_entries (pay_period_id, user_id, total_hours, gross_pay) ' +
            'VALUES ($1, $2, $3, $4) RETURNING *',
          [period.id, entry.user_id, entry.total_hours, entry.gross_pay]
        );
    entries.push({ ...rows[0], name: entry.name, hourly_rate: entry.hourly_rate });
  }
  return entries;
}

// Saved entries — used once a period is approved, so approved pay is frozen.
async function storedEntries(periodId) {
  const { rows } = await pool.query(
    'SELECT pe.*, u.name, u.hourly_rate FROM payroll_entries pe JOIN users u ON u.id = pe.user_id ' +
      'WHERE pe.pay_period_id = $1 ORDER BY u.name',
    [periodId]
  );
  return rows;
}

async function findPeriod(id) {
  const { rows } = await pool.query('SELECT * FROM pay_periods WHERE id = $1', [id]);
  return rows[0];
}

app.get(
  '/api/pay-periods/:id/summary',
  authenticate,
  requireOwner,
  ah(async (req, res) => {
    const period = await findPeriod(req.params.id);
    if (!period) return res.status(404).json({ error: 'Pay period not found' });
    const entries =
      period.status === 'open' ? await computeEntries(period) : await storedEntries(period.id);
    res.json({ period: periodOut(period), entries });
  })
);

app.post(
  '/api/pay-periods/:id/approve',
  authenticate,
  requireOwner,
  ah(async (req, res) => {
    const period = await findPeriod(req.params.id);
    if (!period) return res.status(404).json({ error: 'Pay period not found' });
    if (period.status !== 'open') {
      return res.status(409).json({ error: `This pay period is already ${period.status}` });
    }
    // Calculate the final figures at the moment of approval, then freeze them.
    await computeEntries(period);
    const { rows } = await pool.query(
      "UPDATE pay_periods SET status = 'approved' WHERE id = $1 RETURNING *",
      [period.id]
    );
    await pool.query('UPDATE payroll_entries SET approved_by = $1 WHERE pay_period_id = $2', [
      req.user.id,
      period.id,
    ]);
    const entries = await storedEntries(period.id);
    const total = entries.reduce((t, e) => t + Number(e.gross_pay), 0);
    await logActivity(
      req.user.id,
      'Approved payroll',
      `${dateStr(period.start_date)} to ${dateStr(period.end_date)} · ${entries.length} staff · $${total.toFixed(2)}`
    );
    res.json({ period: periodOut(rows[0]), entries });
  })
);

// Close an approved pay period (final, read-only).
app.post(
  '/api/pay-periods/:id/close',
  authenticate,
  requireOwner,
  ah(async (req, res) => {
    const period = await findPeriod(req.params.id);
    if (!period) return res.status(404).json({ error: 'Pay period not found' });
    if (period.status !== 'approved') {
      return res.status(409).json({ error: 'Only an approved pay period can be closed' });
    }
    const { rows } = await pool.query("UPDATE pay_periods SET status = 'closed' WHERE id = $1 RETURNING *", [
      period.id,
    ]);
    await logActivity(req.user.id, 'Closed pay period', `${dateStr(period.start_date)} to ${dateStr(period.end_date)}`);
    res.json({ period: periodOut(rows[0]), entries: await storedEntries(period.id) });
  })
);

// ------------------------------------------------------------------ Clients
app.get(
  '/api/clients',
  authenticate,
  ah(async (req, res) => {
    const q = (req.query.q || '').trim();
    if (q) {
      const { rows } = await pool.query(
        'SELECT * FROM clients WHERE LOWER(name) LIKE LOWER($1) OR LOWER(phone) LIKE LOWER($1) ORDER BY name',
        [`%${q}%`]
      );
      return res.json(rows);
    }
    const { rows } = await pool.query('SELECT * FROM clients ORDER BY name');
    res.json(rows);
  })
);

app.post(
  '/api/clients',
  authenticate,
  ah(async (req, res) => {
    const { name, phone, hair_type, allergies, preferences } = req.body || {};
    if (!name) return res.status(400).json({ error: 'Name is required' });
    const { rows } = await pool.query(
      'INSERT INTO clients (name, phone, hair_type, allergies, preferences) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [name, phone || null, hair_type || null, allergies || null, preferences || null]
    );
    // Every client starts with an empty loyalty record.
    await pool.query('INSERT INTO loyalty (client_id, points, visit_count) VALUES ($1, 0, 0)', [
      rows[0].id,
    ]);
    await logActivity(req.user.id, 'Added client', rows[0].name);
    res.status(201).json(rows[0]);
  })
);

app.get(
  '/api/clients/:id',
  authenticate,
  ah(async (req, res) => {
    const { rows } = await pool.query('SELECT * FROM clients WHERE id = $1', [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Client not found' });
    res.json(rows[0]);
  })
);

app.put(
  '/api/clients/:id',
  authenticate,
  ah(async (req, res) => {
    const { name, phone, hair_type, allergies, preferences } = req.body || {};
    const { rows } = await pool.query(
      'UPDATE clients SET name = COALESCE($1, name), phone = COALESCE($2, phone), ' +
        'hair_type = COALESCE($3, hair_type), allergies = COALESCE($4, allergies), ' +
        'preferences = COALESCE($5, preferences) WHERE id = $6 RETURNING *',
      [
        name || null,
        phone ?? null,
        hair_type ?? null,
        allergies ?? null,
        preferences ?? null,
        req.params.id,
      ]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Client not found' });
    await logActivity(req.user.id, 'Updated client', rows[0].name);
    res.json(rows[0]);
  })
);

// ------------------------------------------------------------------ Visits
app.get(
  '/api/clients/:id/visits',
  authenticate,
  ah(async (req, res) => {
    const { rows } = await pool.query(
      'SELECT v.*, u.name AS staff_name FROM visits v JOIN users u ON u.id = v.user_id ' +
        'WHERE v.client_id = $1 ORDER BY v.date DESC',
      [req.params.id]
    );
    res.json(rows.map((v) => ({ ...v, date: dateStr(v.date) })));
  })
);

app.post(
  '/api/clients/:id/visits',
  authenticate,
  ah(async (req, res) => {
    const { date, services, notes } = req.body || {};
    if (date && !isDate(date)) return res.status(400).json({ error: 'date must be YYYY-MM-DD' });
    const client = await pool.query('SELECT id FROM clients WHERE id = $1', [req.params.id]);
    if (!client.rows[0]) return res.status(404).json({ error: 'Client not found' });
    const { rows } = await pool.query(
      'INSERT INTO visits (client_id, user_id, date, services, notes) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [
        req.params.id,
        req.user.id,
        date || salonDate(new Date()),
        services || null,
        notes || null,
      ]
    );
    // A visit earns loyalty points (Salon settings) and bumps the visit count.
    const settings = await getSettings();
    await pool.query(
      'UPDATE loyalty SET visit_count = visit_count + 1, points = points + $1 WHERE client_id = $2',
      [settings.loyalty_points_per_visit, req.params.id]
    );
    // Automatic rebooking reminder: replaces any pending one for this client.
    if (settings.rebook_weeks > 0) {
      await pool.query("UPDATE reminders SET status = 'done' WHERE client_id = $1 AND status = 'pending'", [
        req.params.id,
      ]);
      await pool.query("INSERT INTO reminders (client_id, due_date, status) VALUES ($1, $2, 'pending')", [
        req.params.id,
        addDays(dateStr(rows[0].date), settings.rebook_weeks * 7),
      ]);
    }
    rows[0].date = dateStr(rows[0].date);
    rows[0].points_earned = settings.loyalty_points_per_visit;
    res.status(201).json(rows[0]);
  })
);

// ------------------------------------------------------------------ Loyalty
app.get(
  '/api/clients/:id/loyalty',
  authenticate,
  ah(async (req, res) => {
    const { rows } = await pool.query('SELECT * FROM loyalty WHERE client_id = $1', [
      req.params.id,
    ]);
    if (!rows[0]) return res.status(404).json({ error: 'Loyalty record not found' });
    res.json(rows[0]);
  })
);

app.put(
  '/api/clients/:id/loyalty',
  authenticate,
  ah(async (req, res) => {
    const { points, visit_count } = req.body || {};
    for (const v of [points, visit_count]) {
      if (v !== undefined && v !== null && !(Number.isInteger(Number(v)) && Number(v) >= 0)) {
        return res.status(400).json({ error: 'Points and visit count must be whole numbers, 0 or more' });
      }
    }
    const { rows } = await pool.query(
      'UPDATE loyalty SET points = COALESCE($1, points), visit_count = COALESCE($2, visit_count) ' +
        'WHERE client_id = $3 RETURNING *',
      [points ?? null, visit_count ?? null, req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Loyalty record not found' });
    await logActivity(req.user.id, 'Adjusted loyalty', `client #${req.params.id}: ${rows[0].points} points`);
    res.json(rows[0]);
  })
);

// ------------------------------------------------------------------ Reminders
app.get(
  '/api/reminders',
  authenticate,
  ah(async (req, res) => {
    const { rows } = await pool.query(
      'SELECT r.*, c.name AS client_name FROM reminders r JOIN clients c ON c.id = r.client_id ' +
        "WHERE r.status = 'pending' ORDER BY r.due_date"
    );
    res.json(rows.map((r) => ({ ...r, due_date: dateStr(r.due_date) })));
  })
);

app.put(
  '/api/reminders/:id',
  authenticate,
  ah(async (req, res) => {
    const { status } = req.body || {};
    if (status && !['pending', 'done'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }
    const { rows } = await pool.query(
      'UPDATE reminders SET status = COALESCE($1, status) WHERE id = $2 RETURNING *',
      [status || null, req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Reminder not found' });
    res.json(rows[0]);
  })
);

// ------------------------------------------------------------------ Salon settings
app.get(
  '/api/settings',
  authenticate,
  ah(async (req, res) => res.json(publicSettings(await getSettings())))
);

app.put(
  '/api/settings',
  authenticate,
  requireOwner,
  ah(async (req, res) => {
    const cur = await getSettings();
    const b = req.body || {};
    const next = {
      salon_name: b.salon_name !== undefined ? String(b.salon_name).trim() : cur.salon_name,
      timezone: b.timezone !== undefined ? String(b.timezone).trim() : cur.timezone,
      loyalty_points_per_visit:
        b.loyalty_points_per_visit !== undefined ? Number(b.loyalty_points_per_visit) : cur.loyalty_points_per_visit,
      rebook_weeks: b.rebook_weeks !== undefined ? Number(b.rebook_weeks) : cur.rebook_weeks,
      require_clock_code: b.require_clock_code !== undefined ? b.require_clock_code : cur.require_clock_code,
    };
    if (typeof next.require_clock_code !== 'boolean') {
      return res.status(400).json({ error: 'require_clock_code must be true or false' });
    }
    if (!next.salon_name) return res.status(400).json({ error: 'Salon name is required' });
    if (!validTz(next.timezone)) return res.status(400).json({ error: 'Unknown time zone' });
    if (!Number.isInteger(next.loyalty_points_per_visit) || next.loyalty_points_per_visit < 0 || next.loyalty_points_per_visit > 1000) {
      return res.status(400).json({ error: 'Points per visit must be a whole number from 0 to 1000' });
    }
    if (!Number.isInteger(next.rebook_weeks) || next.rebook_weeks < 0 || next.rebook_weeks > 52) {
      return res.status(400).json({ error: 'Rebook reminder must be 0 to 52 weeks' });
    }
    const exists = (await pool.query('SELECT id FROM salon_settings WHERE id = 1')).rows.length;
    const params = [
      next.salon_name,
      next.timezone,
      next.loyalty_points_per_visit,
      next.rebook_weeks,
      next.require_clock_code,
    ];
    if (exists) {
      await pool.query(
        'UPDATE salon_settings SET salon_name = $1, timezone = $2, loyalty_points_per_visit = $3, rebook_weeks = $4, ' +
          'require_clock_code = $5 WHERE id = 1',
        params
      );
    } else {
      await pool.query(
        'INSERT INTO salon_settings (id, salon_name, timezone, loyalty_points_per_visit, rebook_weeks, require_clock_code) ' +
          'VALUES (1, $1, $2, $3, $4, $5)',
        params
      );
    }
    const changed = Object.keys(next).filter((k) => String(next[k]) !== String(cur[k]));
    if (changed.length) {
      await logActivity(req.user.id, 'Updated salon settings', changed.map((k) => `${k}: ${next[k]}`).join(', '));
    }
    res.json(publicSettings(await getSettings()));
  })
);

// ------------------------------------------------------------------ Clock code (owner)
app.get(
  '/api/clock-code',
  authenticate,
  requireOwner,
  ah(async (req, res) => {
    const secret = await clockSecret();
    const w = currentWindow();
    const expiresIn = (w + 1) * CODE_PERIOD - Math.floor(Date.now() / 1000);
    res.json({ code: codeFor(secret, w), expires_in: expiresIn, period: CODE_PERIOD });
  })
);

// New secret: every earlier code stops working at once (e.g. a code was shared).
app.post(
  '/api/clock-code/regenerate',
  authenticate,
  requireOwner,
  ah(async (req, res) => {
    const secret = await rotateClockSecret();
    await logActivity(req.user.id, 'Regenerated clock-in code', 'Earlier codes no longer work');
    const w = currentWindow();
    res.json({
      code: codeFor(secret, w),
      expires_in: (w + 1) * CODE_PERIOD - Math.floor(Date.now() / 1000),
      period: CODE_PERIOD,
    });
  })
);

// ------------------------------------------------------------------ Activity log (owner)
app.get(
  '/api/activity',
  authenticate,
  requireOwner,
  ah(async (req, res) => {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 1), 1000);
    const { rows } = await pool.query(
      'SELECT a.id, a.action, a.details, a.created_at, a.user_id, u.name AS user_name ' +
        'FROM activity_log a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.created_at DESC, a.id DESC'
    );
    res.json(rows.slice(0, limit));
  })
);

// ------------------------------------------------------------------ Errors & start
app.use((err, req, res, next) => {
  // Bad ids like /clients/abc, or a reference to a row that does not exist.
  if (['22P02', '22007', '22008'].includes(String(err.code))) {
    return res.status(400).json({ error: 'Invalid value in request' });
  }
  if (String(err.code) === '23503') {
    return res.status(400).json({ error: 'Referenced record does not exist' });
  }
  console.error(err);
  res.status(500).json({ error: 'Server error' });
});

getSettings()
  .catch(() => {}) // settings table missing on an old database: defaults are used
  .finally(() =>
    app.listen(PORT, () => {
      console.log(`SalonFlow API running on http://localhost:${PORT}`);
    })
  );
