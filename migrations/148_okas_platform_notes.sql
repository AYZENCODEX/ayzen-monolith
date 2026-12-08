-- 148: Okas platform admin. Internal notes the Okas team keeps about a customer workspace.
--
-- New table only; nothing existing is touched. Customer management itself reuses coaching_workspaces,
-- coaching_subscriptions, coaching_bills, coaching_subscription_orders, coaching_support_tickets and
-- coaching_audit_log, so no other schema change is needed.

CREATE TABLE IF NOT EXISTS coaching_platform_notes (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  author_user_id INTEGER,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS coaching_platform_notes_ws_idx ON coaching_platform_notes (workspace_id, created_at DESC);

INSERT INTO service_table_ownership (service_key, table_name) VALUES ('coaching', 'coaching_platform_notes')
ON CONFLICT (service_key, table_name) DO NOTHING;
