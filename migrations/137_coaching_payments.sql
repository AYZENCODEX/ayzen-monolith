-- 137_coaching_payments.sql — Coaching Phase 4A: monthly invoices, payment claims, per-workspace due day.
-- Idempotent and additive. The same statements run at boot from artifacts/api-server/src/lib/schema-migrations.ts.

-- Day of the month invoices fall due (1-28). One row per workspace; no row = the default (10).
CREATE TABLE IF NOT EXISTS coaching_payment_settings (
  workspace_id INTEGER PRIMARY KEY REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  invoice_due_day INTEGER NOT NULL DEFAULT 10 CHECK (invoice_due_day BETWEEN 1 AND 28),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- One invoice per student per batch per month. Amount is a snapshot of the fee when the invoice was created.
-- Stored status: pending / claimed / paid / rejected / void. "Due / overdue" is derived (pending and due_at < today).
CREATE TABLE IF NOT EXISTS coaching_invoices (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  batch_id INTEGER NOT NULL REFERENCES coaching_batches(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES coaching_students(id) ON DELETE CASCADE,
  enrollment_id INTEGER REFERENCES coaching_enrollments(id) ON DELETE SET NULL,
  period TEXT NOT NULL CHECK (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  amount INTEGER NOT NULL CHECK (amount > 0),
  due_at DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','claimed','paid','rejected','void')),
  paid_at TIMESTAMP,
  void_note TEXT CHECK (void_note IS NULL OR char_length(void_note) <= 300),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CHECK ((status = 'paid') = (paid_at IS NOT NULL))
);
-- Makes invoice generation idempotent, even for a student who dropped and re-enrolled in the same month.
CREATE UNIQUE INDEX IF NOT EXISTS coaching_invoices_batch_student_period_idx ON coaching_invoices(batch_id, student_id, period);
CREATE INDEX IF NOT EXISTS coaching_invoices_workspace_status_due_idx ON coaching_invoices(workspace_id, status, due_at);
CREATE INDEX IF NOT EXISTS coaching_invoices_workspace_period_idx ON coaching_invoices(workspace_id, period);
CREATE INDEX IF NOT EXISTS coaching_invoices_student_idx ON coaching_invoices(workspace_id, student_id);

-- A payment attempt on an invoice: a cash claim (verified or rejected by the teacher) or, from Phase 4B, a gateway payment.
CREATE TABLE IF NOT EXISTS coaching_payments (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  invoice_id INTEGER NOT NULL REFERENCES coaching_invoices(id) ON DELETE CASCADE,
  method TEXT NOT NULL CHECK (method IN ('cash','gateway')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL DEFAULT 'claimed' CHECK (status IN ('claimed','verified','rejected')),
  claim_source TEXT NOT NULL DEFAULT 'manual' CHECK (claim_source IN ('manual','whatsapp','gateway')),
  gateway_ref TEXT,
  note TEXT CHECK (note IS NULL OR char_length(note) <= 300),
  reject_reason TEXT CHECK (reject_reason IS NULL OR char_length(reject_reason) <= 300),
  claimed_by INTEGER,
  claimed_at TIMESTAMP NOT NULL DEFAULT NOW(),
  verified_by INTEGER,
  verified_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CHECK (method <> 'gateway' OR gateway_ref IS NOT NULL)
);
-- At most one open claim per invoice.
CREATE UNIQUE INDEX IF NOT EXISTS coaching_payments_one_open_claim_idx ON coaching_payments(invoice_id) WHERE status = 'claimed';
-- Idempotency for gateway webhooks (Phase 4B): the same gateway reference can never be recorded twice.
CREATE UNIQUE INDEX IF NOT EXISTS coaching_payments_gateway_ref_idx ON coaching_payments(method, gateway_ref) WHERE gateway_ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS coaching_payments_workspace_status_idx ON coaching_payments(workspace_id, status, claimed_at);
CREATE INDEX IF NOT EXISTS coaching_payments_invoice_idx ON coaching_payments(invoice_id);

INSERT INTO service_table_ownership (service_key, table_name) VALUES
  ('coaching', 'coaching_payment_settings'), ('coaching', 'coaching_invoices'), ('coaching', 'coaching_payments')
ON CONFLICT (service_key, table_name) DO NOTHING;
