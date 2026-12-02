-- 136_coaching_attendance.sql — Coaching Phase 3A: attendance marks and the guardian alert queue.
-- Idempotent and additive. The same statements run at boot from artifacts/api-server/src/lib/schema-migrations.ts.

-- One mark per student per class session (coaching_class_sessions, migration 135).
CREATE TABLE IF NOT EXISTS coaching_attendance (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  session_id INTEGER NOT NULL REFERENCES coaching_class_sessions(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES coaching_students(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('present','absent','late')),
  minutes_late INTEGER CHECK (minutes_late IS NULL OR minutes_late BETWEEN 1 AND 180),
  marked_by INTEGER NOT NULL,
  marked_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CHECK ((status = 'late') = (minutes_late IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS coaching_attendance_session_student_idx ON coaching_attendance(session_id, student_id);
CREATE INDEX IF NOT EXISTS coaching_attendance_student_idx ON coaching_attendance(workspace_id, student_id);

-- Guardian alerts waiting to be sent. Phase 3A only fills the queue; Phase 5 (outbox + WhatsApp) drains it,
-- resolves the guardian phone and checks whatsapp_opt_in. A row is never deleted: it is cancelled if the mark is corrected
-- before it is sent.
CREATE TABLE IF NOT EXISTS coaching_alert_queue (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  attendance_id INTEGER NOT NULL REFERENCES coaching_attendance(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('absent','late')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','cancelled')),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS coaching_alert_queue_attendance_kind_idx ON coaching_alert_queue(attendance_id, kind);
CREATE INDEX IF NOT EXISTS coaching_alert_queue_status_idx ON coaching_alert_queue(workspace_id, status);

INSERT INTO service_table_ownership (service_key, table_name) VALUES
  ('coaching', 'coaching_attendance'), ('coaching', 'coaching_alert_queue')
ON CONFLICT (service_key, table_name) DO NOTHING;
