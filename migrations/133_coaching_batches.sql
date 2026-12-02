-- 133_coaching_batches.sql — Coaching Phase 1A: batches (one row per class group a teacher runs).
-- Idempotent and additive. The same statements run at boot from artifacts/api-server/src/lib/schema-migrations.ts.

CREATE TABLE IF NOT EXISTS coaching_batches (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  subject TEXT NOT NULL,
  class_level TEXT NOT NULL,
  class_days TEXT[] NOT NULL,
  start_time TEXT NOT NULL CHECK (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  end_time TEXT NOT NULL CHECK (end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  location TEXT,
  capacity INTEGER NOT NULL CHECK (capacity BETWEEN 1 AND 500),
  monthly_fee INTEGER NOT NULL DEFAULT 0 CHECK (monthly_fee >= 0),
  institution_type TEXT NOT NULL DEFAULT 'mixed' CHECK (institution_type IN ('specific','mixed')),
  institution_names TEXT[] NOT NULL DEFAULT '{}',
  curriculum_type TEXT NOT NULL DEFAULT 'mixed' CHECK (curriculum_type IN ('specific','mixed')),
  curriculum_values TEXT[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  archived_at TIMESTAMP,
  created_by INTEGER NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CHECK (end_time > start_time),
  CHECK (cardinality(class_days) >= 1),
  CHECK (class_days <@ ARRAY['sat','sun','mon','tue','wed','thu','fri']::text[])
);
CREATE INDEX IF NOT EXISTS coaching_batches_workspace_idx ON coaching_batches(workspace_id, status);
-- One ACTIVE batch name per workspace (case-insensitive); archived batches free the name.
CREATE UNIQUE INDEX IF NOT EXISTS coaching_batches_active_name_idx
  ON coaching_batches(workspace_id, lower(name)) WHERE status = 'active';

INSERT INTO service_table_ownership (service_key, table_name) VALUES
  ('coaching', 'coaching_plans'), ('coaching', 'coaching_workspaces'),
  ('coaching', 'coaching_members'), ('coaching', 'coaching_batches')
ON CONFLICT (service_key, table_name) DO NOTHING;
