-- 145_okass_console_ops
--
-- Okas coaching console, batch/student UX round (PR #45 follow-up).
--
-- Additive only: five new tables, no existing row or column touched, nothing
-- dropped, nothing backfilled. Safe to review and apply deliberately; this
-- migration is NOT applied by the author and no live database was touched.
--
-- coaching_plans keeps its existing rows and its NOT NULL columns; the owner's
-- new tier list lives in coaching_plan_tiers, which allows a price or capacity
-- to stay NULL because the owner has not settled those numbers yet.

CREATE TABLE IF NOT EXISTS coaching_absence_requests (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES coaching_students(id) ON DELETE CASCADE,
  batch_id INTEGER REFERENCES coaching_batches(id) ON DELETE SET NULL,
  from_date DATE NOT NULL,
  to_date DATE NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  decided_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  decided_at TIMESTAMPTZ,
  decision_note TEXT,
  created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT coaching_absence_requests_range_chk CHECK (to_date >= from_date),
  CONSTRAINT coaching_absence_requests_status_chk CHECK (status IN ('pending','approved','rejected','cancelled'))
);

CREATE INDEX IF NOT EXISTS coaching_absence_requests_ws_idx
  ON coaching_absence_requests (workspace_id, status, from_date);
CREATE INDEX IF NOT EXISTS coaching_absence_requests_student_idx
  ON coaching_absence_requests (student_id, from_date);
CREATE INDEX IF NOT EXISTS coaching_absence_requests_batch_idx
  ON coaching_absence_requests (batch_id, from_date);

CREATE TABLE IF NOT EXISTS coaching_backup_requests (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES coaching_students(id) ON DELETE CASCADE,
  batch_id INTEGER REFERENCES coaching_batches(id) ON DELETE SET NULL,
  missed_date DATE NOT NULL,
  preferred_date DATE NOT NULL,
  preferred_time TEXT NOT NULL,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  scheduled_session_id INTEGER REFERENCES coaching_class_sessions(id) ON DELETE SET NULL,
  decided_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  decided_at TIMESTAMPTZ,
  decision_note TEXT,
  created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT coaching_backup_requests_status_chk CHECK (status IN ('pending','scheduled','declined','cancelled','completed')),
  CONSTRAINT coaching_backup_requests_time_chk CHECK (preferred_time ~ '^[0-2][0-9]:[0-5][0-9]$')
);

CREATE INDEX IF NOT EXISTS coaching_backup_requests_ws_idx
  ON coaching_backup_requests (workspace_id, status, preferred_date);
CREATE INDEX IF NOT EXISTS coaching_backup_requests_student_idx
  ON coaching_backup_requests (student_id, created_at DESC);

CREATE TABLE IF NOT EXISTS coaching_plan_tiers (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  price_bdt INTEGER,
  price_label TEXT,
  student_limit INTEGER,
  basis TEXT NOT NULL DEFAULT 'flat',
  multiplier_hint TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  active TEXT NOT NULL DEFAULT 'true',
  note TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT coaching_plan_tiers_basis_chk CHECK (basis IN ('flat','ratio','per_student')),
  CONSTRAINT coaching_plan_tiers_price_chk CHECK (price_bdt IS NULL OR price_bdt >= 0),
  CONSTRAINT coaching_plan_tiers_limit_chk CHECK (student_limit IS NULL OR student_limit > 0)
);

INSERT INTO coaching_plan_tiers (key, name, price_bdt, price_label, student_limit, basis, multiplier_hint, sort_order, note) VALUES
  ('go',         'Okas Go',         1250, '1.25K', 50,   'flat', NULL, 1, 'Owner stated 1.25K and capacity 50.'),
  ('go_plus',    'Okas Go+',        1750, '1.75K', NULL, 'flat', NULL, 2, 'Owner stated 1.75K; capacity not stated.'),
  ('go_premium', 'Okas Go Premium', 3000, '3K',    100,  'flat', NULL, 3, 'Owner stated 3K for 100 students.'),
  ('xp',         'Okas XP',         2500, '2.5K',  200,  'flat', NULL, 4, 'Owner stated 2.5K and capacity 200.'),
  ('xp_plus',    'Okas XP+',        3500, '3.5K',  NULL, 'flat', NULL, 5, 'Owner stated 3.5K; capacity not stated.'),
  ('hexa',       'Okas Hexa',       3750, '3.75K', 300,  'flat', NULL, 6, 'Owner stated 3.75K and capacity 300.'),
  ('hexa_plus',  'Okas Hexa+',      5250, '5.25K', NULL, 'flat', NULL, 7, 'Owner stated 5.25K; capacity not stated.'),
  ('lite',       'Okas Lite',       NULL, NULL,    50,   'per_student', NULL, 8, 'Owner: price depends on something not named yet; capacity 50.')
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS coaching_plan_overrides (
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  plan_key TEXT NOT NULL REFERENCES coaching_plan_tiers(key) ON DELETE CASCADE,
  price_bdt INTEGER,
  student_limit INTEGER,
  updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT coaching_plan_overrides_uq UNIQUE (workspace_id, plan_key)
);

CREATE TABLE IF NOT EXISTS coaching_support_tickets (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  priority TEXT NOT NULL DEFAULT 'normal',
  status TEXT NOT NULL DEFAULT 'open',
  resolution TEXT,
  created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  closed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  closed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT coaching_support_tickets_status_chk CHECK (status IN ('open','pending','closed')),
  CONSTRAINT coaching_support_tickets_priority_chk CHECK (priority IN ('low','normal','high'))
);

CREATE INDEX IF NOT EXISTS coaching_support_tickets_ws_idx
  ON coaching_support_tickets (workspace_id, status, created_at DESC);

INSERT INTO service_table_ownership (service_key, table_name) VALUES
  ('coaching', 'coaching_absence_requests'),
  ('coaching', 'coaching_backup_requests'),
  ('coaching', 'coaching_plan_tiers'),
  ('coaching', 'coaching_plan_overrides'),
  ('coaching', 'coaching_support_tickets')
ON CONFLICT (service_key, table_name) DO NOTHING;
