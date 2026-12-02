-- 132_coaching_foundation.sql — Coaching app foundation: plans, workspaces (one per teacher) and members (owner/assistant).
-- Idempotent and additive. The same statements run at boot from artifacts/api-server/src/lib/schema-migrations.ts.

CREATE TABLE IF NOT EXISTS coaching_plans (
  key TEXT PRIMARY KEY,
  student_limit INTEGER NOT NULL CHECK (student_limit > 0),
  price_bdt INTEGER NOT NULL CHECK (price_bdt >= 0),
  extra_student_price_bdt INTEGER NOT NULL DEFAULT 20
);
INSERT INTO coaching_plans (key, student_limit, price_bdt, extra_student_price_bdt) VALUES
  ('starter', 50, 800, 20), ('standard', 100, 1500, 20), ('growth', 200, 3000, 20), ('pro', 300, 4500, 20)
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS coaching_workspaces (
  id SERIAL PRIMARY KEY,
  owner_user_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  plan_key TEXT NOT NULL DEFAULT 'starter' REFERENCES coaching_plans(key),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused')),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS coaching_workspaces_owner_idx ON coaching_workspaces(owner_user_id);

CREATE TABLE IF NOT EXISTS coaching_members (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner','assistant')),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS coaching_members_unique_idx ON coaching_members(workspace_id, user_id);
CREATE INDEX IF NOT EXISTS coaching_members_user_idx ON coaching_members(user_id);
