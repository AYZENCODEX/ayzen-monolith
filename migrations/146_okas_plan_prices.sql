-- 146: refresh the Okas plan catalog with the prices the owner gave on 2026-12-06.
--
-- Prices are literal monthly BDT amounts; nothing is derived from a multiplier.
-- Capacities are only set where the owner stated one. Go+ / XP+ / Hexa+ and Lite
-- keep NULL where the owner never gave a number, so the UI says "not set"
-- instead of showing a made-up value.
--
-- This only touches the catalog rows. Per-workspace admin overrides live in
-- coaching_plan_overrides and are left alone.

INSERT INTO coaching_plan_tiers (key, name, price_bdt, price_label, student_limit, basis, multiplier_hint, sort_order, note) VALUES
  ('go',         'Okas Go',         1250, '1.25K', 50,   'flat', NULL, 1, 'Owner stated 1.25K and capacity 50.'),
  ('go_plus',    'Okas Go+',        1750, '1.75K', NULL, 'flat', NULL, 2, 'Owner stated 1.75K; capacity not stated.'),
  ('go_premium', 'Okas Go Premium', 3000, '3K',    100,  'flat', NULL, 3, 'Owner stated 3K for 100 students.'),
  ('xp',         'Okas XP',         2500, '2.5K',  200,  'flat', NULL, 4, 'Owner stated 2.5K and capacity 200.'),
  ('xp_plus',    'Okas XP+',        3500, '3.5K',  NULL, 'flat', NULL, 5, 'Owner stated 3.5K; capacity not stated.'),
  ('hexa',       'Okas Hexa',       3750, '3.75K', 300,  'flat', NULL, 6, 'Owner stated 3.75K and capacity 300.'),
  ('hexa_plus',  'Okas Hexa+',      5250, '5.25K', NULL, 'flat', NULL, 7, 'Owner stated 5.25K; capacity not stated.'),
  ('lite',       'Okas Lite',       NULL, NULL,    50,   'per_student', NULL, 8, 'Owner: price depends on something not named yet; capacity 50.')
ON CONFLICT (key) DO UPDATE SET
  name = EXCLUDED.name,
  price_bdt = EXCLUDED.price_bdt,
  price_label = EXCLUDED.price_label,
  student_limit = EXCLUDED.student_limit,
  basis = EXCLUDED.basis,
  multiplier_hint = EXCLUDED.multiplier_hint,
  sort_order = EXCLUDED.sort_order,
  note = EXCLUDED.note,
  updated_at = NOW();
