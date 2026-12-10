-- 147: one plan catalog for Okas.
--
-- Before this, a workspace's plan lived in two places: the legacy coaching_plans
-- table (starter/standard/growth/pro, used by Subscription) and coaching_plan_tiers
-- (the Okas tiers, used by Plans). The two drifted and showed duplicate, conflicting
-- plans. coaching_plan_tiers is now the only plan table; workspaces and
-- subscriptions reference it.
--
-- 1) Upsert the 12 owner-stated tiers (literal monthly BDT, capacities per tier).
-- 2) Re-point coaching_workspaces.plan_key / coaching_subscriptions.plan_key at the
--    tier table. Retired keys map to the tier with the same entitlements (they all
--    had every alert): starter,standard -> go_plus, growth -> xp_plus, pro -> hexa_plus.
-- 3) coaching_plans is left in place and untouched (no drop), it is simply no longer read.
--
-- Per-workspace overrides in coaching_plan_overrides are not touched.

-- Corpo is a "contact us" plan, so its basis is 'contact'. 145's CHECK predates that value; widen it before the
-- catalog upsert, otherwise this migration dies on coaching_plan_tiers_basis_chk and blocks the deploy.
ALTER TABLE coaching_plan_tiers DROP CONSTRAINT IF EXISTS coaching_plan_tiers_basis_chk;
ALTER TABLE coaching_plan_tiers ADD CONSTRAINT coaching_plan_tiers_basis_chk
  CHECK (basis IN ('flat','ratio','per_student','contact'));

-- Applied exactly once: the api-server boot loop re-runs every statement on each start, and an unguarded
-- `ON CONFLICT DO UPDATE` here would reset price_bdt / student_limit every time an admin edited a tier.
CREATE TABLE IF NOT EXISTS platform_data_migrations (
  key TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$ BEGIN
IF NOT EXISTS (SELECT 1 FROM platform_data_migrations WHERE key = '147_okas_plan_catalog_unify') THEN
INSERT INTO coaching_plan_tiers (key, name, price_bdt, price_label, student_limit, basis, multiplier_hint, sort_order, active, note) VALUES
  ('lite',         'Okas Lite',          700,  '0.7K',  50,   'flat',    NULL, 1,  'true', 'Payment alert. 50 students.'),
  ('lite_plus',    'Okas Lite+',         1000, '1K',    50,   'flat',    NULL, 2,  'true', 'Test, schedule and payment alerts. 50 students.'),
  ('go',           'Okas Go',            1250, '1.25K', 100,  'flat',    NULL, 3,  'true', 'Payment alert. 100 students, then 20 BDT per extra student.'),
  ('go_plus',      'Okas Go+',           1750, '1.75K', 100,  'flat',    NULL, 4,  'true', 'Unlimited payment, schedule, absence and test alerts. 100 students.'),
  ('go_premium',   'Okas Go Premium',    3250, '3.25K', 100,  'flat',    NULL, 5,  'true', 'Personal assistant does app data entry; payment calls. 100 students.'),
  ('xp',           'Okas XP',            2500, '2.5K',  200,  'flat',    NULL, 6,  'true', 'Like Go for 200 students.'),
  ('xp_plus',      'Okas XP+',           3500, '3.5K',  200,  'flat',    NULL, 7,  'true', 'Like Go+ for 200 students.'),
  ('xp_premium',   'Okas XP Premium',    5500, '5.5K',  200,  'flat',    NULL, 8,  'true', 'Like Go Premium for 200 students.'),
  ('hexa',         'Okas Hexa',          3750, '3.75K', 300,  'flat',    NULL, 9,  'true', 'Payment alert. 300 students.'),
  ('hexa_plus',    'Okas Hexa+',         5250, '5.25K', 300,  'flat',    NULL, 10, 'true', 'Unlimited alerts. 300 students.'),
  ('hexa_premium', 'Okas Hexa Premium',  8500, '8.5K',  300,  'flat',    NULL, 11, 'true', 'Personal assistant and payment calls. 300 students.'),
  ('corpo',        'Okas Corpo',         NULL, 'Custom', NULL, 'contact', NULL, 12, 'true', 'Over 300 students. Contact us for a custom plan.')
ON CONFLICT (key) DO UPDATE SET
  name = EXCLUDED.name,
  price_bdt = EXCLUDED.price_bdt,
  price_label = EXCLUDED.price_label,
  student_limit = EXCLUDED.student_limit,
  basis = EXCLUDED.basis,
  multiplier_hint = EXCLUDED.multiplier_hint,
  sort_order = EXCLUDED.sort_order,
  active = EXCLUDED.active,
  note = EXCLUDED.note,
  updated_at = NOW();
  INSERT INTO platform_data_migrations (key) VALUES ('147_okas_plan_catalog_unify');
END IF;
END $$;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'coaching_workspaces_plan_key_fkey'
             AND confrelid = 'coaching_plans'::regclass) THEN
    ALTER TABLE coaching_workspaces DROP CONSTRAINT coaching_workspaces_plan_key_fkey;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'coaching_subscriptions_plan_key_fkey'
             AND confrelid = 'coaching_plans'::regclass) THEN
    ALTER TABLE coaching_subscriptions DROP CONSTRAINT coaching_subscriptions_plan_key_fkey;
  END IF;
END $$;

UPDATE coaching_workspaces SET plan_key = CASE plan_key
    WHEN 'starter' THEN 'go_plus' WHEN 'standard' THEN 'go_plus'
    WHEN 'growth'  THEN 'xp_plus' WHEN 'pro'      THEN 'hexa_plus' END
  WHERE plan_key IN ('starter', 'standard', 'growth', 'pro');

UPDATE coaching_subscriptions SET plan_key = CASE plan_key
    WHEN 'starter' THEN 'go_plus' WHEN 'standard' THEN 'go_plus'
    WHEN 'growth'  THEN 'xp_plus' WHEN 'pro'      THEN 'hexa_plus' END
  WHERE plan_key IN ('starter', 'standard', 'growth', 'pro');

ALTER TABLE coaching_workspaces ALTER COLUMN plan_key SET DEFAULT 'go';

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'coaching_workspaces_plan_key_fkey') THEN
    ALTER TABLE coaching_workspaces
      ADD CONSTRAINT coaching_workspaces_plan_key_fkey FOREIGN KEY (plan_key) REFERENCES coaching_plan_tiers(key);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'coaching_subscriptions_plan_key_fkey') THEN
    ALTER TABLE coaching_subscriptions
      ADD CONSTRAINT coaching_subscriptions_plan_key_fkey FOREIGN KEY (plan_key) REFERENCES coaching_plan_tiers(key);
  END IF;
END $$;

-- Duplicate guard for subscription orders. A double click (or a retry) used to create
-- several identical pending orders for the same teacher and plan. Keep the newest
-- pending order per (workspace, teacher, plan), cancel the older copies, then make the
-- database refuse new duplicates. Nothing is deleted and paid orders are never touched.
UPDATE coaching_subscription_orders o
   SET status = 'cancelled',
       note = COALESCE(NULLIF(o.note, '') || ' | ', '') || 'auto-cancelled: duplicate pending order (147)'
 WHERE o.status = 'pending'
   AND o.id NOT IN (
     SELECT max(id) FROM coaching_subscription_orders
      WHERE status = 'pending'
      GROUP BY workspace_id, COALESCE(teacher_id, 0), plan_key
   );

CREATE UNIQUE INDEX IF NOT EXISTS coaching_sub_orders_pending_uq
  ON coaching_subscription_orders (workspace_id, COALESCE(teacher_id, 0), plan_key)
  WHERE status = 'pending';
