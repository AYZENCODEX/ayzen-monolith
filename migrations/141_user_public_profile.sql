-- Opt-in public profile (Sylo /p/:username). Private by default.
ALTER TABLE users ADD COLUMN IF NOT EXISTS public_profile BOOLEAN NOT NULL DEFAULT false;
