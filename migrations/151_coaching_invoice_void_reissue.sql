-- 151_coaching_invoice_void_reissue.sql: an invoice that was voided must not block the corrected one.
--
-- 137 created UNIQUE (batch_id, student_id, period) over every row. A void invoice still counted, so a teacher who
-- cancelled a wrong invoice could neither create the correct one by hand nor re-run "Generate invoices" for the month
-- (the insert conflicted), and the invoice-gap checker reported the student as invoiced. The uniqueness that matters is
-- "one live invoice per student per batch per month", so the index now skips terminal void rows. Several void rows may
-- pile up for the same month; at most one non-void row can exist.
--
-- Idempotent and safe to run on a live database: the drop and the create are both IF [NOT] EXISTS, no table rewrite, and
-- nothing here touches invoice rows. The same statements run at boot from artifacts/api-server/src/lib/schema-migrations.ts.
DROP INDEX IF EXISTS coaching_invoices_batch_student_period_idx;

CREATE UNIQUE INDEX IF NOT EXISTS coaching_invoices_batch_student_period_active_idx
  ON coaching_invoices(batch_id, student_id, period)
  WHERE status <> 'void';
