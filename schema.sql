-- SalonFlow — database schema (PostgreSQL)
-- Run ONCE in the Supabase SQL editor (or any PostgreSQL database).
-- 9 tables, third normal form. Matches the Phase 3 data model / ERD.
-- Safe to re-run: every statement uses IF NOT EXISTS.

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'staff')),
  hourly_rate NUMERIC(10, 2),
  active BOOLEAN NOT NULL DEFAULT TRUE,     -- deactivated staff cannot log in, history is kept
  last_login_at TIMESTAMPTZ,
  last_code_window BIGINT                   -- last clock code used, so a code works once per person
);

CREATE TABLE IF NOT EXISTS clients (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT,
  hair_type TEXT,
  allergies TEXT,
  preferences TEXT
);

CREATE TABLE IF NOT EXISTS shifts (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users (id),
  clock_in TIMESTAMPTZ NOT NULL DEFAULT now(),
  clock_out TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS shift_tasks (
  id SERIAL PRIMARY KEY,
  shift_id INTEGER NOT NULL REFERENCES shifts (id),
  client_id INTEGER REFERENCES clients (id),
  description TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pay_periods (
  id SERIAL PRIMARY KEY,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'approved', 'closed'))
);

CREATE TABLE IF NOT EXISTS payroll_entries (
  id SERIAL PRIMARY KEY,
  pay_period_id INTEGER NOT NULL REFERENCES pay_periods (id),
  user_id INTEGER NOT NULL REFERENCES users (id),
  total_hours NUMERIC(6, 2) NOT NULL DEFAULT 0,
  gross_pay NUMERIC(10, 2) NOT NULL DEFAULT 0,
  approved_by INTEGER REFERENCES users (id),
  UNIQUE (pay_period_id, user_id)
);

CREATE TABLE IF NOT EXISTS visits (
  id SERIAL PRIMARY KEY,
  client_id INTEGER NOT NULL REFERENCES clients (id),
  user_id INTEGER NOT NULL REFERENCES users (id),
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  services TEXT,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS loyalty (
  id SERIAL PRIMARY KEY,
  client_id INTEGER NOT NULL UNIQUE REFERENCES clients (id),
  points INTEGER NOT NULL DEFAULT 0,
  visit_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS reminders (
  id SERIAL PRIMARY KEY,
  client_id INTEGER NOT NULL REFERENCES clients (id),
  due_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done'))
);

-- Added after the original 9-table model (Admin console upgrade):
-- salon settings (one row) and an activity log of owner/staff changes.
CREATE TABLE IF NOT EXISTS salon_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  salon_name TEXT NOT NULL DEFAULT 'Intshi Hair',
  timezone TEXT NOT NULL DEFAULT 'America/Edmonton',
  loyalty_points_per_visit INTEGER NOT NULL DEFAULT 10,
  rebook_weeks INTEGER NOT NULL DEFAULT 3,           -- 0 = no automatic rebooking reminder
  require_clock_code BOOLEAN NOT NULL DEFAULT TRUE,  -- staff must enter the rotating code to clock in/out
  clock_secret TEXT                                  -- secret the rotating code is made from (never sent to the browser)
);

CREATE TABLE IF NOT EXISTS activity_log (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users (id),
  action TEXT NOT NULL,
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- @supabase-only  (everything below is skipped by the in-memory demo database)
-- Business rule: one open shift per staff member. Enforced in the database too,
-- so two clock-in clicks at the same moment cannot both succeed.
CREATE UNIQUE INDEX IF NOT EXISTS one_open_shift_per_user ON shifts (user_id) WHERE clock_out IS NULL;

-- Supabase exposes the public schema through its auto-generated REST API.
-- SalonFlow never uses that API (the Express backend connects to Postgres
-- directly), so turn on Row Level Security with no policies: the public API
-- can read nothing, while the backend's direct connection is unaffected.
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE shift_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE pay_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE payroll_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE loyalty ENABLE ROW LEVEL SECURITY;
ALTER TABLE reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE salon_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_log ENABLE ROW LEVEL SECURITY;

-- For a database created from an earlier version of this file:
ALTER TABLE users ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_code_window BIGINT;
ALTER TABLE salon_settings ADD COLUMN IF NOT EXISTS require_clock_code BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE salon_settings ADD COLUMN IF NOT EXISTS clock_secret TEXT;
