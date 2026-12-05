-- 142: Okass student portal (student-facing read access)
--
-- Additive only: two nullable/backfilled-safe columns and indexes. No table is
-- dropped, no column is dropped, no data is rewritten, and every statement is
-- idempotent so a re-run is a no-op.
--
-- What this buys:
--   coaching_students.portal_user_id  the single AYZEN account allowed to see
--                                     this student's portal. NULL = no access,
--                                     which is the default for all existing rows.
--   coaching_notes.visibility         'private' (teacher/office only) or
--                                     'student' (published to the portal).
--                                     Default 'private', so every existing note
--                                     stays hidden until someone publishes it.
--   coaching_notes.title              optional heading for a note; the portal
--                                     derives one when it is absent.
--
-- Guarded with to_regclass because coaching_notes is created by the runtime
-- schema bootstrap (schema-migrations.ts), not by an earlier migration file, so
-- this file must not assume it exists on a fresh database.

DO $$
BEGIN
  IF to_regclass('public.coaching_students') IS NOT NULL THEN
    ALTER TABLE coaching_students
      ADD COLUMN IF NOT EXISTS portal_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;

    -- One account, one student record.
    CREATE UNIQUE INDEX IF NOT EXISTS coaching_students_portal_user_uq
      ON coaching_students(portal_user_id)
      WHERE portal_user_id IS NOT NULL;
  END IF;
END $$;

DO $$
BEGIN
  IF to_regclass('public.coaching_notes') IS NOT NULL THEN
    ALTER TABLE coaching_notes
      ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'private';
    ALTER TABLE coaching_notes
      ADD COLUMN IF NOT EXISTS title TEXT;

    ALTER TABLE coaching_notes DROP CONSTRAINT IF EXISTS coaching_notes_visibility_chk;
    ALTER TABLE coaching_notes ADD CONSTRAINT coaching_notes_visibility_chk
      CHECK (visibility IN ('private', 'student'));

    CREATE INDEX IF NOT EXISTS coaching_notes_student_visibility_idx
      ON coaching_notes(student_id, visibility);
  END IF;
END $$;
