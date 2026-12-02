-- 135_coaching_syllabus.sql — Coaching Phase 2: batch topics (syllabus) and class sessions (daily target / taught).
-- Idempotent and additive. The same statements run at boot from artifacts/api-server/src/lib/schema-migrations.ts.

CREATE TABLE IF NOT EXISTS coaching_batch_topics (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  batch_id INTEGER NOT NULL REFERENCES coaching_batches(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 160),
  position INTEGER NOT NULL CHECK (position >= 1),
  planned_classes INTEGER NOT NULL DEFAULT 1 CHECK (planned_classes BETWEEN 1 AND 60),
  planned_start DATE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','in_progress','done')),
  completed_at TIMESTAMP,
  created_by INTEGER NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CHECK ((status = 'done') = (completed_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS coaching_batch_topics_batch_idx ON coaching_batch_topics(batch_id, position);

-- One row per batch per date. target = what the teacher plans to cover, taught = what was actually covered.
-- A held class with no taught topic is allowed (test day, doubt class, revision).
-- Deleting a topic never deletes history: the API refuses to delete a topic that was taught, and an untaught
-- topic that is only a target simply loses the target (ON DELETE SET NULL).
CREATE TABLE IF NOT EXISTS coaching_class_sessions (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  batch_id INTEGER NOT NULL REFERENCES coaching_batches(id) ON DELETE CASCADE,
  session_date DATE NOT NULL,
  target_topic_id INTEGER REFERENCES coaching_batch_topics(id) ON DELETE SET NULL,
  taught_topic_id INTEGER REFERENCES coaching_batch_topics(id) ON DELETE SET NULL,
  topic_completed BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','held','cancelled')),
  note TEXT CHECK (note IS NULL OR char_length(note) <= 500),
  held_at TIMESTAMP,
  created_by INTEGER NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS coaching_class_sessions_batch_date_idx ON coaching_class_sessions(batch_id, session_date);
CREATE INDEX IF NOT EXISTS coaching_class_sessions_taught_idx ON coaching_class_sessions(taught_topic_id) WHERE taught_topic_id IS NOT NULL;

INSERT INTO service_table_ownership (service_key, table_name) VALUES
  ('coaching', 'coaching_batch_topics'), ('coaching', 'coaching_class_sessions')
ON CONFLICT (service_key, table_name) DO NOTHING;
