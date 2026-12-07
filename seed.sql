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
