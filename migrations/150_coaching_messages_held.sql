-- Phase 5 fix: `held` is a real message status.
--
-- enqueueMessage() writes a message as `held` when the workspace is over its monthly message cap or its subscription has
-- lapsed, and messageUsage() counts held rows, but the CHECK added in 139 never allowed the value. The insert therefore
-- failed with a constraint violation, enqueueMessage swallowed it as `enqueue_failed`, no message row was written, and the
-- guardian (and the alert queue) had no way to know an alert had been paused. Widening the CHECK makes the hold visible so
-- the sweep can send it after the cap resets or the subscription renews.

DO $$
BEGIN
  ALTER TABLE coaching_messages DROP CONSTRAINT IF EXISTS coaching_messages_status_chk;
  ALTER TABLE coaching_messages ADD CONSTRAINT coaching_messages_status_chk
    CHECK (status IN ('queued', 'sending', 'sent', 'failed', 'skipped', 'held'));
END
$$;

CREATE INDEX IF NOT EXISTS coaching_messages_held_idx ON coaching_messages (workspace_id, dedupe_key) WHERE status = 'held';
