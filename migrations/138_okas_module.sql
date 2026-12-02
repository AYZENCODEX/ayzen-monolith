-- OKAS module: sequence, uid prefix (OKS) and module CHECK lists.
CREATE SEQUENCE IF NOT EXISTS module_uid_seq_okas;

CREATE OR REPLACE FUNCTION ayzen_provision_module_account(p_user_id INTEGER, p_module TEXT, p_source TEXT DEFAULT 'signup')
RETURNS module_accounts
LANGUAGE plpgsql AS $$
DECLARE
  v_prefix TEXT;
  v_seq BIGINT;
  v_row module_accounts;
BEGIN
  v_prefix := CASE p_module
    WHEN 'sylo' THEN 'SYL' WHEN 'ryft' THEN 'RFT' WHEN 'fyra' THEN 'FYR' WHEN 'verve' THEN 'VRV'
    WHEN 'skarn' THEN 'SKR' WHEN 'warde' THEN 'WRD' WHEN 'wisp' THEN 'WSP' WHEN 'zynth' THEN 'ZYN' WHEN 'okas' THEN 'OKS'
    ELSE NULL END;
  IF v_prefix IS NULL THEN
    RAISE EXCEPTION 'unknown module: %', p_module USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_row FROM module_accounts WHERE user_id = p_user_id AND module = p_module;
  IF FOUND THEN
    RETURN v_row;
  END IF;

  v_seq := nextval(format('module_uid_seq_%s', p_module)::regclass);
  INSERT INTO module_accounts (user_id, module, module_uid, seq, source)
  VALUES (p_user_id, p_module, ayzen_format_module_uid(v_prefix, v_seq), v_seq, p_source)
  ON CONFLICT (user_id, module) DO NOTHING
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    -- Lost a race with a concurrent provision for the same (user, module): return the winner.
    SELECT * INTO v_row FROM module_accounts WHERE user_id = p_user_id AND module = p_module;
  END IF;
  RETURN v_row;
END
$$;

ALTER TABLE module_accounts DROP CONSTRAINT IF EXISTS module_accounts_module_chk;

ALTER TABLE module_accounts ADD CONSTRAINT module_accounts_module_chk CHECK (module IN ('sylo','ryft','fyra','verve','skarn','warde','wisp','zynth','okas'));

ALTER TABLE module_auth_events DROP CONSTRAINT IF EXISTS module_auth_events_module_chk;

ALTER TABLE module_auth_events ADD CONSTRAINT module_auth_events_module_chk CHECK (module IN ('sylo','ryft','fyra','verve','skarn','warde','wisp','zynth','okas'));

ALTER TABLE module_external_identities DROP CONSTRAINT IF EXISTS module_external_identities_module_chk;

ALTER TABLE module_external_identities ADD CONSTRAINT module_external_identities_module_chk CHECK (module IN ('sylo','ryft','fyra','verve','skarn','warde','wisp','zynth','okas'));

ALTER TABLE module_otps DROP CONSTRAINT IF EXISTS module_otps_module_chk;

ALTER TABLE module_otps ADD CONSTRAINT module_otps_module_chk CHECK (module IN ('sylo','ryft','fyra','verve','skarn','warde','wisp','zynth','okas'));

ALTER TABLE user_sessions DROP CONSTRAINT IF EXISTS user_sessions_module_chk;

ALTER TABLE user_sessions ADD CONSTRAINT user_sessions_module_chk CHECK ((module IS NULL AND module_account_id IS NULL) OR (module IS NOT NULL AND module_account_id IS NOT NULL AND module IN ('sylo','ryft','fyra','verve','skarn','warde','wisp','zynth','okas')));
