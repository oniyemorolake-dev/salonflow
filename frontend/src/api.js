// Tiny API helper for the SalonFlow backend.
// Base URL comes from VITE_API_URL (see .env.example); defaults to the local backend.
export const BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const TOKEN = 'salonflow_token';
const USER = 'salonflow_user';

// Remember Me: the session is kept in localStorage (survives closing the
// browser). Without it, sessionStorage is used (cleared when the tab closes).
function store() {
  return localStorage.getItem(TOKEN) ? localStorage : sessionStorage;
}

export function getToken() {
  return localStorage.getItem(TOKEN) || sessionStorage.getItem(TOKEN);
}

export function getStoredUser() {
  try {
    return JSON.parse(store().getItem(USER));
  } catch {
    return null;
  }
}

export function isRemembered() {
  return Boolean(localStorage.getItem(TOKEN));
}

export function saveSession(token, user, remember) {
  clearSession();
  const s = remember ? localStorage : sessionStorage;
  s.setItem(TOKEN, token);
  s.setItem(USER, JSON.stringify(user));
}

// Move the current session between "remember" and "this tab only".
export function setRemembered(remember) {
  const token = getToken();
  const user = getStoredUser();
  if (token && user) saveSession(token, user, remember);
}

export function clearSession() {
  for (const s of [localStorage, sessionStorage]) {
    s.removeItem(TOKEN);
    s.removeItem(USER);
  }
}

export async function api(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth) {
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Cannot reach the SalonFlow server. Is the backend running?');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && auth) {
    // Token missing or expired: sign the user out everywhere in the app.
    clearSession();
    window.dispatchEvent(new Event('salonflow:logout'));
  }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

// Hours between two ISO timestamps, rounded to 2 decimals.
export function hoursBetween(start, end) {
  if (!start || !end) return null;
  return Math.round(((new Date(end) - new Date(start)) / 3600000) * 100) / 100;
}

export function money(n) {
  return `$${(Number(n) || 0).toFixed(2)}`;
}

export function fmtDateTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function fmtTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

// Calendar dates ('2026-12-01') are read as local dates; full timestamps as-is. new Date('2026-12-01')
// would read it as UTC midnight and show Nov 30 in Calgary.
export function fmtDate(value) {
  if (!value) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(value);
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

// Local calendar date as 'YYYY-MM-DD'.
export function localDate(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// "5 min ago", "yesterday", "Dec 3".
export function timeAgo(iso) {
  if (!iso) return 'Never';
  const s = (Date.now() - new Date(iso)) / 1000;
  if (s < 60) return 'Just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 172800) return 'Yesterday';
  if (s < 604800) return `${Math.floor(s / 86400)} days ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

// Start of this week (Monday 00:00) and this month, local time.
export function startOfWeek(d = new Date()) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}
export function startOfMonth(d = new Date()) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}
// Completed hours since a date.
export function hoursSince(shifts, since) {
  return shifts
    .filter((s) => s.clock_out && new Date(s.clock_in) >= since)
    .reduce((t, s) => t + hoursBetween(s.clock_in, s.clock_out), 0);
}
