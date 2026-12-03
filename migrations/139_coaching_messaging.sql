-- Phase 5: guardian messaging outbox, inbound replies.
-- One row per message we owe a guardian; dedupe_key makes the sweep idempotent.

CREATE TABLE IF NOT EXISTS coaching_messages (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  student_id INTEGER REFERENCES coaching_students(id) ON DELETE CASCADE,
  guardian_id INTEGER REFERENCES coaching_guardians(id) ON DELETE SET NULL,
  invoice_id INTEGER REFERENCES coaching_invoices(id) ON DELETE SET NULL,
  alert_id INTEGER REFERENCES coaching_alert_queue(id) ON DELETE SET NULL,
  channel TEXT NOT NULL DEFAULT 'whatsapp',
  template TEXT NOT NULL,
  to_phone TEXT,
  body TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'queued',
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMP NOT NULL DEFAULT NOW(),
  last_error TEXT,
  provider_message_id TEXT,
  dedupe_key TEXT,
  sent_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  ALTER TABLE coaching_messages DROP CONSTRAINT IF EXISTS coaching_messages_channel_chk;
  ALTER TABLE coaching_messages ADD CONSTRAINT coaching_messages_channel_chk
    CHECK (channel IN ('whatsapp', 'sms', 'log'));
  ALTER TABLE coaching_messages DROP CONSTRAINT IF EXISTS coaching_messages_status_chk;
  ALTER TABLE coaching_messages ADD CONSTRAINT coaching_messages_status_chk
    CHECK (status IN ('queued', 'sending', 'sent', 'failed', 'skipped'));
  ALTER TABLE coaching_messages DROP CONSTRAINT IF EXISTS coaching_messages_attempts_chk;
  ALTER TABLE coaching_messages ADD CONSTRAINT coaching_messages_attempts_chk
    CHECK (attempts >= 0);
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS coaching_messages_dedupe_uq
  ON coaching_messages (workspace_id, dedupe_key);
CREATE INDEX IF NOT EXISTS coaching_messages_drain_idx
  ON coaching_messages (status, next_attempt_at);
CREATE INDEX IF NOT EXISTS coaching_messages_student_idx
  ON coaching_messages (workspace_id, student_id, created_at DESC);

CREATE TABLE IF NOT EXISTS coaching_whatsapp_inbound (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER REFERENCES coaching_workspaces(id) ON DELETE SET NULL,
  from_phone TEXT NOT NULL,
  body TEXT NOT NULL,
  intent TEXT,
  outcome TEXT,
  provider_message_id TEXT,
  guardian_id INTEGER REFERENCES coaching_guardians(id) ON DELETE SET NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS coaching_inbound_provider_uq
  ON coaching_whatsapp_inbound (provider_message_id);
CREATE INDEX IF NOT EXISTS coaching_inbound_phone_idx
  ON coaching_whatsapp_inbound (from_phone, created_at DESC);

-- Gateway payments (Phase 4b) reuse coaching_payments; migration 137 already owns the (method, gateway_ref)
-- idempotency index, so nothing is added here.

INSERT INTO service_table_ownership (service_key, table_name) VALUES
  ('coaching', 'coaching_messages'), ('coaching', 'coaching_whatsapp_inbound')
ON CONFLICT (service_key, table_name) DO NOTHING;
