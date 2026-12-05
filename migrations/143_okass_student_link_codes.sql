-- 143_okass_student_link_codes
--
-- Redeem-code linking for the Okass student portal (PR #44 follow-up).
--
-- A teacher generates one code for one coaching student. Only the HMAC-SHA256
-- of the normalized code is stored (code_hash); the raw code is shown once in
-- the API response that created it and is never persisted or logged.
--
-- Additive only: new table, no change to existing rows. Safe to run on BETA 2
-- but NOT run by this migration's author; apply deliberately.

CREATE TABLE IF NOT EXISTS coaching_student_link_codes (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES coaching_students(id) ON DELETE CASCADE,
  -- hex HMAC-SHA256 of the normalized code, keyed with a server-side pepper
  code_hash TEXT NOT NULL,
  created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  consumed_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  revoked_at TIMESTAMPTZ,
  revoked_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  -- how many failed redemption attempts hit this code; never used to widen access
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT coaching_student_link_codes_hash_uq UNIQUE (code_hash)
);

-- At most ONE live code per student: this is what makes regeneration safe even
-- if two teachers click "generate" at the same time.
CREATE UNIQUE INDEX IF NOT EXISTS coaching_student_link_codes_live_uq
  ON coaching_student_link_codes (student_id)
  WHERE consumed_at IS NULL AND revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS coaching_student_link_codes_student_idx
  ON coaching_student_link_codes (student_id, created_at DESC);

CREATE INDEX IF NOT EXISTS coaching_student_link_codes_expiry_idx
  ON coaching_student_link_codes (expires_at);
