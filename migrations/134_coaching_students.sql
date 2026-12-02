-- 134_coaching_students.sql — Coaching Phase 1B: students, guardians, enrollments.
-- Idempotent and additive. The same statements run at boot from artifacts/api-server/src/lib/schema-migrations.ts.

CREATE TABLE IF NOT EXISTS coaching_students (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  nickname TEXT,
  school_college TEXT,
  curriculum TEXT,
  father_name TEXT,
  mother_name TEXT,
  address TEXT,
  residential_address TEXT,
  created_by INTEGER NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS coaching_students_workspace_name_idx ON coaching_students(workspace_id, lower(full_name));

-- whatsapp_opt_in stays FALSE until the guardian actually consents (Phase 5 / 9); enrolling never sets it.
CREATE TABLE IF NOT EXISTS coaching_guardians (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES coaching_students(id) ON DELETE CASCADE,
  name TEXT,
  phone TEXT NOT NULL CHECK (phone ~ '^[+]8801[3-9][0-9]{8}$'),
  relation TEXT NOT NULL DEFAULT 'father' CHECK (relation IN ('father','mother','other')),
  whatsapp_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
  opted_in_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS coaching_guardians_student_idx ON coaching_guardians(student_id);
CREATE INDEX IF NOT EXISTS coaching_guardians_phone_idx ON coaching_guardians(workspace_id, phone);

CREATE TABLE IF NOT EXISTS coaching_enrollments (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  batch_id INTEGER NOT NULL REFERENCES coaching_batches(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES coaching_students(id) ON DELETE CASCADE,
  fee_override INTEGER CHECK (fee_override IS NULL OR fee_override >= 0),
  joined_at DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','dropped')),
  left_at TIMESTAMP,
  created_by INTEGER NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
-- A student can be in a batch once at a time; dropping and re-enrolling creates a new row (history kept).
CREATE UNIQUE INDEX IF NOT EXISTS coaching_enrollments_active_idx ON coaching_enrollments(batch_id, student_id) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS coaching_enrollments_batch_idx ON coaching_enrollments(batch_id, status);
CREATE INDEX IF NOT EXISTS coaching_enrollments_student_idx ON coaching_enrollments(workspace_id, student_id);

INSERT INTO service_table_ownership (service_key, table_name) VALUES
  ('coaching', 'coaching_students'), ('coaching', 'coaching_guardians'), ('coaching', 'coaching_enrollments')
ON CONFLICT (service_key, table_name) DO NOTHING;
