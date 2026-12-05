-- 144_okass_student_invites
--
-- One-time INVITE LINK linking for the Okass student portal (PR #45 follow-up).
--
-- A teacher/admin generates one link for one coaching student. Only the
-- HMAC-SHA256 of the normalized token is stored (token_hash); the raw token is
-- returned exactly once, in the API response that created it, and is never
-- persisted or logged. The student opens the link, types their own email and
-- password, and the account is created and bound in one transaction.
--
-- Additive only: one new table, no existing row touched. Safe to run on BETA 2
-- but NOT run by this migration's author; apply deliberately.

CREATE TABLE IF NOT EXISTS coaching_student_invites (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES coaching_students(id) ON DELETE CASCADE,
  -- hex HMAC-SHA256 of the normalized token, keyed with a server-side pepper
  token_hash TEXT NOT NULL,
  created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  consumed_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  -- what the student typed at claim time; never a pre-set address
  claimed_email TEXT,
  revoked_at TIMESTAMPTZ,
  revoked_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT coaching_student_invites_hash_uq UNIQUE (token_hash)
);

-- At most ONE live invite per student: regeneration revokes the previous one
-- in the same transaction, and a concurrent second create loses on this index.
CREATE UNIQUE INDEX IF NOT EXISTS coaching_student_invites_live_uq
  ON coaching_student_invites (student_id)
  WHERE consumed_at IS NULL AND revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS coaching_student_invites_student_idx
  ON coaching_student_invites (student_id, created_at DESC);

CREATE INDEX IF NOT EXISTS coaching_student_invites_expiry_idx
  ON coaching_student_invites (expires_at);
