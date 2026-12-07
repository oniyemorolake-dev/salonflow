-- SalonFlow — demo seed data. Run ONCE, after schema.sql.
-- DEMO LOGINS (change the passwords before any real use):
--   Owner: ruth@intshi.ca / owner123
--   Staff: morolake@intshi.ca / staff123
-- Password hashes below are bcrypt hashes of those passwords.

INSERT INTO users (name, email, password_hash, role, hourly_rate) VALUES
  ('Ruth Mabintshi', 'ruth@intshi.ca', '$2a$10$Vc1HsDCmIziOI8GLcK74Wu71l.Y8sM1c7J3Aq.3jdZ6aHLgCLqM/y', 'owner', NULL),
  ('Morolake Oniye', 'morolake@intshi.ca', '$2a$10$5QeLV1/1zn23cysXCT7vduVVVDtsPA2MWG/rfq9sODzCgq2jcy6ji', 'staff', 20.00)
ON CONFLICT (email) DO NOTHING;

INSERT INTO clients (name, phone, hair_type, allergies, preferences) VALUES
  ('Amara Okafor', '403-555-0101', '4C coils', 'None', 'Prefers Saturday mornings'),
  ('Zara Bello', '403-555-0102', '3B curls', 'Sensitive scalp - no strong chemicals', 'Loves silk press'),
  ('Tolu Adeyemi', '403-555-0103', '4A curls', 'None', 'Knotless braids, medium length');

INSERT INTO pay_periods (start_date, end_date, status) VALUES
  ('2026-12-01', '2026-12-14', 'open');

INSERT INTO loyalty (client_id, points, visit_count) VALUES
  (1, 10, 1),
  (2, 10, 1),
  (3, 0, 0);

INSERT INTO visits (client_id, user_id, date, services, notes) VALUES
  (1, 2, '2026-12-03', 'Knotless braids', 'Medium length, rebook in 3 weeks'),
  (2, 2, '2026-12-04', 'Silk press', 'Low heat only - sensitive scalp');

INSERT INTO reminders (client_id, due_date, status) VALUES
  (1, '2026-12-24', 'pending'),
  (2, '2027-01-04', 'pending');

INSERT INTO salon_settings (id, salon_name, timezone, loyalty_points_per_visit, rebook_weeks) VALUES
  (1, 'Intshi Hair', 'America/Edmonton', 10, 3)
ON CONFLICT (id) DO NOTHING;

-- Demo shifts for Morolake so Estimated Pay (week / month) and Payroll show
-- real numbers in the demo. Times are Calgary time (UTC-6 in Dec 2026).
INSERT INTO shifts (user_id, clock_in, clock_out) VALUES
  (2, '2026-12-02 09:00:00-06', '2026-12-02 15:30:00-06'),
  (2, '2026-12-04 10:00:00-06', '2026-12-04 17:00:00-06'),
  (2, '2026-12-05 09:30:00-06', '2026-12-05 14:00:00-06'),
  (2, '2026-12-07 09:00:00-06', '2026-12-07 12:00:00-06');

-- ---------------------------------------------------------------- More demo data
-- Extra stylists (password staff123 for both).
INSERT INTO users (name, email, password_hash, role, hourly_rate) VALUES
  ('Chioma Eze', 'chioma@intshi.ca', '$2a$10$USk8LBnbhvNnaj5ixY9WKOgWQe9zNdRzSydeQkKJH8bboNii1XkhW', 'staff', 22.00),
  ('Sade Bakare', 'sade@intshi.ca', '$2a$10$USk8LBnbhvNnaj5ixY9WKOgWQe9zNdRzSydeQkKJH8bboNii1XkhW', 'staff', 18.50)
ON CONFLICT (email) DO NOTHING;

INSERT INTO clients (name, phone, hair_type, allergies, preferences) VALUES
  ('Funmi Ogunleye', '403-555-0104', '4C coils', 'None', 'Box braids, waist length'),
  ('Grace Mensah', '403-555-0105', '4B coils', 'Latex', 'Cornrows with beads'),
  ('Nadia Hussein', '403-555-0106', '3C curls', 'None', 'Wash and go, deep condition'),
  ('Keisha Brown', '403-555-0107', '4A curls', 'Fragrance-free products only', 'Goddess locs'),
  ('Ifeoma Nwosu', '403-555-0108', '4C coils', 'None', 'Passion twists, weekday evenings');

INSERT INTO loyalty (client_id, points, visit_count) VALUES
  (4, 30, 3), (5, 10, 1), (6, 20, 2), (7, 0, 0), (8, 10, 1);

INSERT INTO visits (client_id, user_id, date, services, notes) VALUES
  (4, 3, '2026-11-20', 'Box braids', 'Waist length, 6 hours'),
  (4, 3, '2026-11-27', 'Braid touch-up', 'Edges redone'),
  (4, 2, '2026-12-05', 'Box braids takedown + wash', 'Scalp healthy'),
  (5, 4, '2026-12-02', 'Cornrows with beads', 'Used latex-free gloves'),
  (6, 3, '2026-11-25', 'Silk press', 'Low heat'),
  (6, 3, '2026-12-04', 'Deep condition + trim', 'Ends healthy'),
  (8, 4, '2026-12-03', 'Passion twists', 'Medium, shoulder length'),
  (3, 2, '2026-12-07', 'Knotless braids consultation', 'Booked for Saturday');

INSERT INTO reminders (client_id, due_date, status) VALUES
  (4, '2026-12-26', 'pending'),
  (5, '2026-12-23', 'pending'),
  (8, '2026-12-31', 'pending');

-- Shifts for the other stylists: last pay period (Nov 17-30) and this one.
INSERT INTO shifts (user_id, clock_in, clock_out) VALUES
  (3, '2026-11-20 09:00:00-06', '2026-11-20 17:00:00-06'),
  (3, '2026-11-25 10:00:00-06', '2026-11-25 16:00:00-06'),
  (3, '2026-11-27 09:00:00-06', '2026-11-27 13:30:00-06'),
  (4, '2026-11-22 11:00:00-06', '2026-11-22 18:00:00-06'),
  (2, '2026-11-24 09:00:00-06', '2026-11-24 15:00:00-06'),
  (3, '2026-12-03 09:00:00-06', '2026-12-03 16:30:00-06'),
  (3, '2026-12-04 09:00:00-06', '2026-12-04 15:00:00-06'),
  (4, '2026-12-02 10:00:00-06', '2026-12-02 16:00:00-06'),
  (4, '2026-12-03 12:00:00-06', '2026-12-03 19:00:00-06'),
  (4, '2026-12-07 10:00:00-06', '2026-12-07 13:00:00-06');

-- Tasks logged on shifts (shift ids follow insert order: 1-4 Morolake Dec, then the list above).
INSERT INTO shift_tasks (shift_id, client_id, description) VALUES
  (1, 1, 'Knotless braids for Amara'),
  (2, 2, 'Silk press for Zara'),
  (2, NULL, 'Restocked products and cleaned stations'),
  (3, 4, 'Box braids takedown + wash'),
  (4, 3, 'Consultation with Tolu'),
  (5, 4, 'Box braids, waist length'),
  (10, 6, 'Deep condition + trim'),
  (12, 5, 'Cornrows with beads'),
  (13, 8, 'Passion twists');

-- Last pay period, already approved by the owner (with payroll entries).
INSERT INTO pay_periods (start_date, end_date, status) VALUES
  ('2026-11-17', '2026-11-30', 'approved');
INSERT INTO payroll_entries (pay_period_id, user_id, total_hours, gross_pay, approved_by) VALUES
  (2, 3, 18.50, 407.00, 1),
  (2, 4, 7.00, 129.50, 1),
  (2, 2, 6.00, 120.00, 1);

INSERT INTO activity_log (user_id, action, details, created_at) VALUES
  (1, 'Added staff member', 'Chioma Eze (staff)', '2026-11-15 10:00:00-06'),
  (1, 'Added staff member', 'Sade Bakare (staff)', '2026-11-15 10:05:00-06'),
  (1, 'Opened pay period', '2026-11-17 to 2026-11-30', '2026-11-17 08:00:00-06'),
  (1, 'Edited shift', 'Sade Bakare: forgot to clock out, set to 6:00 p.m.', '2026-11-22 19:30:00-06'),
  (1, 'Approved payroll', '2026-11-17 to 2026-11-30 · 3 staff · $656.50', '2026-12-01 09:00:00-06'),
  (1, 'Opened pay period', '2026-12-01 to 2026-12-14', '2026-12-01 09:05:00-06'),
  (2, 'Added client', 'Ifeoma Nwosu', '2026-12-03 11:00:00-06'),
  (1, 'Updated salon settings', 'rebook_weeks: 3', '2026-12-04 08:30:00-06');
