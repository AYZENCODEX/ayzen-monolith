-- 149_nexta_notifications.sql — the Nexta inbox.
-- One row per event that needs a specific person's attention (an approval moved,
-- a proof-of-work log was reviewed, a task was handed to someone). Rows are
-- scoped to a workspace and addressed to a person, so the inbox query is always
-- (workspace_id, person_id) and stays on one index.

CREATE TABLE IF NOT EXISTS nexta_notifications (
  id serial PRIMARY KEY,
  workspace_id integer NOT NULL,
  person_id integer NOT NULL,
  kind text NOT NULL DEFAULT 'info',
  title text NOT NULL,
  body text,
  href text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS nexta_notifications_inbox_idx
  ON nexta_notifications (workspace_id, person_id, created_at);
