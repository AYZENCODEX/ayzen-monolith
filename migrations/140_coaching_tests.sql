-- Phase 6: tests, marks, results files and derived topic mastery.

CREATE TABLE IF NOT EXISTS coaching_tests (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  batch_id INTEGER NOT NULL REFERENCES coaching_batches(id) ON DELETE CASCADE,
  topic_id INTEGER REFERENCES coaching_batch_topics(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  test_date TEXT NOT NULL,
  max_marks INTEGER NOT NULL,
  created_by INTEGER NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  ALTER TABLE coaching_tests DROP CONSTRAINT IF EXISTS coaching_tests_max_marks_chk;
  ALTER TABLE coaching_tests ADD CONSTRAINT coaching_tests_max_marks_chk
    CHECK (max_marks BETWEEN 1 AND 1000);
  ALTER TABLE coaching_tests DROP CONSTRAINT IF EXISTS coaching_tests_title_chk;
  ALTER TABLE coaching_tests ADD CONSTRAINT coaching_tests_title_chk
    CHECK (btrim(title) <> '');
END
$$;

CREATE INDEX IF NOT EXISTS coaching_tests_batch_idx
  ON coaching_tests (workspace_id, batch_id, test_date DESC);

CREATE TABLE IF NOT EXISTS coaching_test_results (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  test_id INTEGER NOT NULL REFERENCES coaching_tests(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES coaching_students(id) ON DELETE CASCADE,
  marks NUMERIC(6,2),
  note TEXT,
  file_url TEXT,
  file_name TEXT,
  entered_by INTEGER NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  ALTER TABLE coaching_test_results DROP CONSTRAINT IF EXISTS coaching_test_results_marks_chk;
  ALTER TABLE coaching_test_results ADD CONSTRAINT coaching_test_results_marks_chk
    CHECK (marks IS NULL OR marks >= 0);
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS coaching_test_results_uq
  ON coaching_test_results (test_id, student_id);
CREATE INDEX IF NOT EXISTS coaching_test_results_student_idx
  ON coaching_test_results (workspace_id, student_id);

CREATE TABLE IF NOT EXISTS coaching_topic_mastery (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES coaching_students(id) ON DELETE CASCADE,
  topic_id INTEGER NOT NULL REFERENCES coaching_batch_topics(id) ON DELETE CASCADE,
  mastery_pct INTEGER NOT NULL,
  sample_count INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'tests',
  measured_at TIMESTAMP NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  ALTER TABLE coaching_topic_mastery DROP CONSTRAINT IF EXISTS coaching_topic_mastery_pct_chk;
  ALTER TABLE coaching_topic_mastery ADD CONSTRAINT coaching_topic_mastery_pct_chk
    CHECK (mastery_pct BETWEEN 0 AND 100);
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS coaching_topic_mastery_uq
  ON coaching_topic_mastery (student_id, topic_id);

INSERT INTO service_table_ownership (service_key, table_name) VALUES
  ('coaching', 'coaching_tests'), ('coaching', 'coaching_test_results'), ('coaching', 'coaching_topic_mastery')
ON CONFLICT (service_key, table_name) DO NOTHING;
