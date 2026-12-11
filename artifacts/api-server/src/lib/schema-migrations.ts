/**
 * lib/schema-migrations.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * The full, ordered list of startup migration statements — extracted
 * verbatim out of index.ts (where it lived inline as a local `const
 * MIGRATIONS`) so it has one canonical export both:
 *   - index.ts's waitForDbThenMigrate() can run at boot against the real
 *     `public` schema (unchanged behavior — same statements, same order),
 *     and
 *   - lib/dr-test-db.ts (DR Evidence Collector Phase 2) can re-run against
 *     an isolated `dr_test_<run_id>` schema to stand up a throwaway restore
 *     target, per dr-evidence-collector-design.md §1: none of these CREATE
 *     TABLE statements schema-qualify their table names, so running this
 *     same array again against a session with `search_path` pointed at an
 *     isolated schema recreates the whole table set there automatically —
 *     no separate migration script to maintain.
 *
 * No statement text changed in this move — this is a pure extraction.
 */
export const MIGRATIONS = [
  // Bootstrap: on a fresh database (e.g. a new Supabase project) the central
  // `users` table does not exist yet and every later FK-to-users statement
  // below would be skipped. Idempotent; a no-op on existing databases.
  `CREATE TABLE IF NOT EXISTS users (id SERIAL PRIMARY KEY, username TEXT NOT NULL, email TEXT NOT NULL, password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'user', status TEXT NOT NULL DEFAULT 'active', avatar_url TEXT, ayzen_email TEXT, ayzen_email_verified BOOLEAN NOT NULL DEFAULT FALSE, ayzen_email_forward_to TEXT, ayzen_email_cf_rule_id TEXT, ayzen_email_cf_address_id TEXT, ayzen_email_mode TEXT NOT NULL DEFAULT 'forward', ayzen_mailbox_signature TEXT, ayzen_mailbox_signature_enabled BOOLEAN NOT NULL DEFAULT TRUE, two_fa_enabled BOOLEAN NOT NULL DEFAULT FALSE, two_fa_secret TEXT, email_verified BOOLEAN NOT NULL DEFAULT FALSE, total_roi REAL NOT NULL DEFAULT 0, wallet_count INTEGER NOT NULL DEFAULT 0, streak INTEGER NOT NULL DEFAULT 0, longest_streak INTEGER NOT NULL DEFAULT 0, bio TEXT, twitter_handle TEXT, discord_handle TEXT, website_url TEXT, telegram_handle TEXT, telegram_chat_id TEXT, telegram_username TEXT, whatsapp_number TEXT, facebook_url TEXT, location TEXT, kyc_level INTEGER NOT NULL DEFAULT 0, kyc_verified BOOLEAN NOT NULL DEFAULT FALSE, kyc_status TEXT NOT NULL DEFAULT 'none', kyc_submitted_at TIMESTAMP, kyc_reviewed_at TIMESTAMP, kyc_reviewed_by INTEGER, kyc_rejection_reason TEXT, referral_code TEXT, referred_by INTEGER, recovery_email TEXT, digest_frequency TEXT NOT NULL DEFAULT 'daily', last_digest_sent_at TIMESTAMP, mail_undo_send_window_ms INTEGER NOT NULL DEFAULT 8000, finance_last_digest_sent_at TIMESTAMP, last_active_at TIMESTAMP, finance_invoice_logo_url TEXT, finance_invoice_theme_color TEXT NOT NULL DEFAULT '#00a89f', finance_invoice_business_name TEXT, finance_invoice_business_address TEXT, finance_invoice_footer_note TEXT, finance_invoice_tax_id TEXT, finance_invoice_business_email TEXT, finance_invoice_business_phone TEXT, finance_invoice_website TEXT, finance_invoice_terms TEXT, finance_invoice_number_prefix TEXT NOT NULL DEFAULT 'INV', finance_sms_webhook_token TEXT UNIQUE, created_at TIMESTAMP NOT NULL DEFAULT NOW(), color_tag TEXT DEFAULT '#22d3ee', totp_secret TEXT, totp_enabled BOOLEAN NOT NULL DEFAULT FALSE, display_name TEXT, public_profile BOOLEAN NOT NULL DEFAULT FALSE)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS users_username_unique ON users(username)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users(email)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS users_referral_code_unique ON users(referral_code)`,
  // Central schema completion (tables previously only created by drizzle push). Idempotent.
  `CREATE TABLE IF NOT EXISTS approval_audit_log (id serial,actor_id integer,request_id integer,action text,before jsonb,after jsonb,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS approval_requests (id serial,initiator_user_id integer,resource_type text,resource_id text,action text,organization_id integer,reason text,state text NOT NULL DEFAULT 'PENDING'::text,expires_at timestamp without time zone,created_at timestamp without time zone NOT NULL DEFAULT now(),decided_by integer,decided_at timestamp without time zone,decision_reason text)`,
  `CREATE TABLE IF NOT EXISTS authorization_audit_log (id serial,decision_id text,request_id text,subject_user_id integer,subject_role text,subject_auth_type text,subject_organization_id integer,product text,resource_type text,resource_id text,action text,decision text,reason_code text,policy_id text,policy_version integer,risk text,assurance_methods jsonb,required_assurance text,timestamp timestamp without time zone,latency_ms integer,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS ayzen_contacts (id serial,user_id integer,email text,name text,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS ayzen_mailbox_attachments (id serial,message_id integer,filename text,content_type text,size_bytes integer,resend_attachment_id text,encrypted_content text,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS ayzen_mailbox_folders (id serial,user_id integer,name text,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS ayzen_mailbox_labels (id serial,user_id integer,name text,color text NOT NULL DEFAULT 'sky'::text,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS ayzen_mailbox_message_labels (message_id integer,label_id integer,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS ayzen_mailbox_messages (id serial,user_id integer,direction text NOT NULL DEFAULT 'inbound'::text,folder text NOT NULL DEFAULT 'inbox'::text,folder_id integer,is_draft boolean NOT NULL DEFAULT false,resend_email_id text,message_id text,in_reply_to text,references_header text,thread_id text,from_addr text,to_addr text,cc_addr text,bcc_addr text,subject text,text_body text,html_body text,has_attachments boolean NOT NULL DEFAULT false,is_read boolean NOT NULL DEFAULT false,is_starred boolean NOT NULL DEFAULT false,snoozed_until timestamp without time zone,forwarded_to text,deleted_at timestamp without time zone,scheduled_send_at timestamp without time zone,schedule_attempts integer NOT NULL DEFAULT 0,delivery_status text,delivery_status_at timestamp without time zone,bounce_reason text,complained_at timestamp without time zone,undo_expires_at timestamp without time zone,idempotency_key text,received_at timestamp without time zone,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS ayzen_mailbox_recipient_reputation (id serial,user_id integer,email text,status text NOT NULL DEFAULT 'ok'::text,bounce_count integer NOT NULL DEFAULT 0,consecutive_bounces integer NOT NULL DEFAULT 0,complaint_count integer NOT NULL DEFAULT 0,last_bounce_at timestamp without time zone,last_complaint_at timestamp without time zone,last_delivered_at timestamp without time zone,flagged_at timestamp without time zone,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS ayzen_mailbox_rules (id serial,user_id integer,name text,enabled boolean NOT NULL DEFAULT true,field text NOT NULL DEFAULT 'from'::text,match_type text NOT NULL DEFAULT 'contains'::text,value text,action_label_id integer,action_folder text,action_folder_id integer,action_mark_read boolean NOT NULL DEFAULT false,action_star boolean NOT NULL DEFAULT false,position integer NOT NULL DEFAULT 0,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS ayzen_mailbox_send_queue (id serial,message_id integer,status text NOT NULL DEFAULT 'pending'::text,attempts integer NOT NULL DEFAULT 0,next_attempt_at timestamp without time zone NOT NULL DEFAULT now(),locked_at timestamp without time zone,locked_by text,last_error text,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS ayzen_mailbox_sender_reputation (id serial,user_id integer,email text,status text NOT NULL DEFAULT 'neutral'::text,spam_reports integer NOT NULL DEFAULT 0,received_in_window integer NOT NULL DEFAULT 0,window_started_at timestamp without time zone,last_received_at timestamp without time zone,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS ayzen_mailbox_sending_config (id integer NOT NULL DEFAULT 1,bounce_flag_threshold integer NOT NULL DEFAULT 3,window_days integer NOT NULL DEFAULT 30,min_sample_size integer NOT NULL DEFAULT 20,warning_bounce_rate_bp integer NOT NULL DEFAULT 500,pause_bounce_rate_bp integer NOT NULL DEFAULT 1000,pause_complaint_rate_bp integer NOT NULL DEFAULT 50,complaint_hard_cap integer NOT NULL DEFAULT 5,digest_trigger_count integer NOT NULL DEFAULT 5,digest_burst_minutes integer NOT NULL DEFAULT 15,updated_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS ayzen_mailbox_sending_health (id serial,user_id integer,window_started_at timestamp without time zone NOT NULL DEFAULT now(),sent_in_window integer NOT NULL DEFAULT 0,bounced_in_window integer NOT NULL DEFAULT 0,complained_in_window integer NOT NULL DEFAULT 0,total_sent integer NOT NULL DEFAULT 0,total_bounced integer NOT NULL DEFAULT 0,total_complained integer NOT NULL DEFAULT 0,status text NOT NULL DEFAULT 'healthy'::text,paused_at timestamp without time zone,paused_reason text,burst_notif_count integer NOT NULL DEFAULT 0,burst_window_started_at timestamp without time zone,digest_pending_bounces integer NOT NULL DEFAULT 0,digest_pending_complaints integer NOT NULL DEFAULT 0,last_digest_sent_at timestamp without time zone,updated_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS ayzen_mailbox_templates (id serial,user_id integer,name text,subject text,body_html text,created_at timestamp without time zone NOT NULL DEFAULT now(),updated_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS ayzen_project_templates (id serial,name text,description text,data text,created_by integer,folder text,usage_count integer NOT NULL DEFAULT 0,default_for_project_type text,created_at timestamp without time zone NOT NULL DEFAULT now(),updated_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS bag_items (id bigint GENERATED BY DEFAULT AS IDENTITY,product_id text,product_name text,quantity integer NOT NULL DEFAULT 1,created_at timestamp with time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS broadcasts (id serial,title text,message text,channel text NOT NULL DEFAULT 'email'::text,recipient_filter text NOT NULL DEFAULT 'all'::text,recipient_count integer NOT NULL DEFAULT 0,status text NOT NULL DEFAULT 'sent'::text,scheduled_at timestamp without time zone,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS config_entries (id serial,domain text,data jsonb,sort_order integer NOT NULL DEFAULT 0,enabled boolean NOT NULL DEFAULT true,is_seed boolean NOT NULL DEFAULT false,created_at timestamp without time zone NOT NULL DEFAULT now(),updated_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS contact_messages (id bigint GENERATED BY DEFAULT AS IDENTITY,name text,email text,message text,created_at timestamp with time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS credit_action_pricing (id serial,action_key text,cost integer,enabled boolean NOT NULL DEFAULT true,updated_by integer,created_at timestamp without time zone NOT NULL DEFAULT now(),updated_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS dr_test_reports (id serial,test_id text,triggered_by text NOT NULL DEFAULT 'manual'::text,snapshot_id integer,encryption_mode text NOT NULL DEFAULT 'envelope'::text,key_version integer,backup_checksum text,started_at timestamp without time zone NOT NULL DEFAULT now(),completed_at timestamp without time zone,checksum_result text,decryption_result text,isolated_schema_name text,restore_result text,records_expected jsonb,records_restored jsonb,rto_ms integer,overall_result text,failure_stage text,failure_reason text,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS event_dead_letter (id serial,event_id text,event_type text,consumer text,envelope jsonb,attempt_count integer,last_error text,status text NOT NULL DEFAULT 'PENDING'::text,failed_at timestamp without time zone NOT NULL DEFAULT now(),resolved_at timestamp without time zone)`,
  `CREATE TABLE IF NOT EXISTS event_outbox (id text,event_type text,event_version integer NOT NULL DEFAULT 1,occurred_at timestamp without time zone NOT NULL DEFAULT now(),published_at timestamp without time zone,actor jsonb,trace_id text,correlation_id text,causation_id text,aggregate_type text,aggregate_id text,payload jsonb,metadata jsonb,status text NOT NULL DEFAULT 'PENDING'::text,attempt_count integer NOT NULL DEFAULT 0,last_error text,next_attempt_at timestamp without time zone NOT NULL DEFAULT now(),locked_by text,locked_at timestamp without time zone,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS event_processed (id serial,event_id text,consumer text,processed_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS jwt_signing_keys (id serial,kid text,public_key text,algorithm text NOT NULL DEFAULT 'RS256'::text,status text NOT NULL DEFAULT 'active'::text,retiring_at timestamp without time zone,retired_at timestamp without time zone,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS notification_preferences (id serial,user_id integer,category text,in_app boolean NOT NULL DEFAULT true,telegram boolean NOT NULL DEFAULT true,email boolean NOT NULL DEFAULT true,astra boolean NOT NULL DEFAULT true,created_at timestamp without time zone NOT NULL DEFAULT now(),updated_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS oidc_client_rollout_flags (id serial,app_id text,oidc_enabled boolean NOT NULL DEFAULT false,created_at timestamp without time zone NOT NULL DEFAULT now(),updated_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS oidc_clients (id serial,client_id text,client_secret_hash text,redirect_uris jsonb NOT NULL DEFAULT '[]'::jsonb,post_logout_redirect_uris jsonb NOT NULL DEFAULT '[]'::jsonb,backchannel_logout_uri text,allowed_scopes jsonb NOT NULL DEFAULT '[]'::jsonb,is_first_party boolean NOT NULL DEFAULT false,created_at timestamp without time zone NOT NULL DEFAULT now(),updated_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS organization_extension_policies (organization_id integer,disable_seed_reveal boolean NOT NULL DEFAULT false,require_domain_allowlist boolean NOT NULL DEFAULT false,allowed_domains text NOT NULL DEFAULT '[]'::text,updated_by integer,updated_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS organization_members (id serial,organization_id integer,user_id integer,role text NOT NULL DEFAULT 'member'::text,status text NOT NULL DEFAULT 'pending'::text,invited_by integer,created_at timestamp without time zone NOT NULL DEFAULT now(),updated_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS organization_vault_shares (id serial,organization_id integer,entity_type text,entity_id integer,shared_by integer,field_permissions text,is_active boolean NOT NULL DEFAULT true,created_at timestamp without time zone NOT NULL DEFAULT now(),revoked_at timestamp without time zone)`,
  `CREATE TABLE IF NOT EXISTS organizations (id serial,name text,slug text,owner_id integer,created_at timestamp without time zone NOT NULL DEFAULT now(),updated_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS page_layouts (id serial,page_key text,section_key text,sort_order integer NOT NULL DEFAULT 0,visible boolean NOT NULL DEFAULT true,updated_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS permissions (id serial,key text,description text,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS plugins (id serial,slug text,name text,enabled boolean NOT NULL DEFAULT true,config text,updated_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS policies (id serial,policy_id text,version integer,name text,description text,application text,resource text,action text,rule_kind text,rules text,effect text,priority integer NOT NULL DEFAULT 0,status text NOT NULL DEFAULT 'DRAFT'::text,created_by integer,approved_by integer,created_at timestamp without time zone NOT NULL DEFAULT now(),updated_at timestamp without time zone NOT NULL DEFAULT now(),approved_at timestamp without time zone)`,
  `CREATE TABLE IF NOT EXISTS policy_admin_audit_log (id serial,actor_id integer,policy_id text,version integer,policy_row_id integer,action text,before jsonb,after jsonb,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS products (id text,name text,description text,price numeric(10,2),season text,image_url text,in_stock boolean NOT NULL DEFAULT true)`,
  `CREATE TABLE IF NOT EXISTS project_enrollments (id serial,user_id integer,project_id integer,vault_entry_id integer,status text NOT NULL DEFAULT 'active'::text,account_data text,kyc_entry_id integer,data_entity_id integer,enrolled_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS project_ratings (id serial,user_id integer,project_id integer,rating integer,comment text,created_at timestamp without time zone NOT NULL DEFAULT now(),updated_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS projects (id serial,name text,description text,xp_name text,xp_price real NOT NULL DEFAULT 0.01,twitter_handle text,discord_url text,website_url text,tutorial_link text,experience_level text NOT NULL DEFAULT 'Beginner'::text,tier text NOT NULL DEFAULT '1'::text,funding_amount real NOT NULL DEFAULT 0,reward_estimate real NOT NULL DEFAULT 0,thumbnail_url text,banner_url text,tutorial_steps text,badges text,total_roi_distributed real NOT NULL DEFAULT 0,project_type text,exchange_sub_type text,account_category text,project_status text NOT NULL DEFAULT 'active'::text,created_at timestamp without time zone NOT NULL DEFAULT now(),duration_type text DEFAULT 'long'::text,difficulty text DEFAULT 'average'::text,cost_type text DEFAULT 'free'::text,tutorial_notes text,team_id integer,type text DEFAULT 'airdrop'::text,account_type_filter text,deadline timestamp without time zone,started_at timestamp without time zone,status text DEFAULT 'active'::text,category text DEFAULT 'Other'::text,completion_pct real DEFAULT 0,exchange_custom_categories text)`,
  `CREATE TABLE IF NOT EXISTS rbac_admin_audit_log (id serial,actor_id integer,action text,subject_key text,before jsonb,after jsonb,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS relationships (id serial,subject_user_id integer,relation text,resource_type text,resource_id text,granted_by integer,reason text,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS resend_webhook_events (event_id text,event_type text,received_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS resource_admin_audit_log (id serial,actor_id integer,action text,subject_key text,before jsonb,after jsonb,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS resource_grants (id serial,subject_user_id integer,resource_type text,resource_id text,action text,effect text,granted_by integer,reason text,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS role_permissions (id serial,role_id integer,permission_key text,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS roles (id serial,key text,name text,description text,parent_role_key text,is_system boolean NOT NULL DEFAULT false,created_at timestamp without time zone NOT NULL DEFAULT now(),updated_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS scheduled_job (id text,job_type text,run_at timestamp without time zone,cron text,timezone text,interval_ms bigint,misfire_policy text NOT NULL DEFAULT 'RUN_ONCE'::text,status text NOT NULL DEFAULT 'SCHEDULED'::text,pause_reason text,payload jsonb,idempotency_key text,trace_id text,correlation_id text,causation_id text,attempts integer NOT NULL DEFAULT 0,max_attempts integer NOT NULL DEFAULT 5,last_error text,locked_until timestamp without time zone,locked_by text,heartbeat_at timestamp without time zone,created_at timestamp without time zone NOT NULL DEFAULT now(),updated_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS scheduled_job_attempt (id serial,job_id text,attempt_number integer,status text,started_at timestamp without time zone NOT NULL DEFAULT now(),finished_at timestamp without time zone,error text)`,
  `CREATE TABLE IF NOT EXISTS scheduled_job_dead_letter (id serial,job_id text,job_type text,payload jsonb,attempts integer,last_error text,status text NOT NULL DEFAULT 'PENDING'::text,failed_at timestamp without time zone NOT NULL DEFAULT now(),resolved_at timestamp without time zone)`,
  `CREATE TABLE IF NOT EXISTS settings (id serial,platform_name text NOT NULL DEFAULT 'AYZEN'::text,logo_url text,primary_color text NOT NULL DEFAULT '#06b6d4'::text,smtp_host text,smtp_port integer,smtp_user text,smtp_password text,smtp_from text,telegram_bot_username text,telegram_webhook_url text,custom_domain text,two_fa_issuer_name text NOT NULL DEFAULT 'AYZEN'::text,bkash_number text,nagad_number text,usdt_address text,usdt_network text DEFAULT 'TRC20'::text,updated_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS support_messages (id serial,ticket_id integer,author_id integer,author_role text NOT NULL DEFAULT 'user'::text,content text,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS support_tickets (id serial,user_id integer,title text,category text NOT NULL DEFAULT 'general'::text,status text NOT NULL DEFAULT 'open'::text,priority text NOT NULL DEFAULT 'medium'::text,created_at timestamp without time zone NOT NULL DEFAULT now(),updated_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS task_submissions (id serial,task_id integer,user_id integer,status text NOT NULL DEFAULT 'pending'::text,proof_url text,notes text,rejection_reason text,submitted_at timestamp without time zone NOT NULL DEFAULT now(),reviewed_at timestamp without time zone,cost real,profit real,roi real,entity_id integer,entity_ids text,cost_category text,profit_category text,cost_entries text,receipt_token text,project_id integer)`,
  `CREATE TABLE IF NOT EXISTS tasks (id serial,project_id integer,name text,description text,reward_amount real,xp_amount real NOT NULL DEFAULT 0,verification_type text NOT NULL DEFAULT 'manual'::text,task_type text NOT NULL DEFAULT 'One-time'::text,completion_count integer NOT NULL DEFAULT 0,created_at timestamp without time zone NOT NULL DEFAULT now(),steps text,task_link text,cost real DEFAULT 0,profit real DEFAULT 0,category text DEFAULT 'Social'::text,deadline timestamp without time zone,time_limit_minutes integer,task_category text DEFAULT 'B1'::text,priority text DEFAULT 'normal'::text,difficulty_level text DEFAULT 'medium'::text,estimated_cost real DEFAULT 0,estimated_profit real DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS temporary_access_grants (id serial,subject_user_id integer,resource_type text,resource_id text,action text,scope text,organization_id integer,starts_at timestamp without time zone,expires_at timestamp without time zone,granted_by integer,reason text,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS user_projects (id serial,user_id integer,project_id integer,joined_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS user_roles (id serial,user_id integer,role_id integer,granted_by integer,reason text,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS user_watchlist (id serial,user_id integer,project_id integer,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS vault_backup_audit_log (id serial,owner_user_id integer,actor_user_id integer,actor_kind text NOT NULL DEFAULT 'user'::text,event_type text,snapshot_id integer,key_version integer,ip text,user_agent text,detail jsonb,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS vault_backup_cloud_connections (id serial,user_id integer,provider text,access_token text,refresh_token text,expires_at timestamp without time zone,account_label text,folder_id text,created_at timestamp without time zone NOT NULL DEFAULT now(),updated_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS vault_backup_deliveries (id serial,user_id integer,snapshot_id integer,destination text,target text,status text,error text,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS vault_backup_schedules (id serial,user_id integer,enabled boolean NOT NULL DEFAULT false,frequency text NOT NULL DEFAULT 'weekly'::text,day_of_week integer NOT NULL DEFAULT 0,day_of_month integer NOT NULL DEFAULT 1,hour_of_day integer NOT NULL DEFAULT 3,include_attachments boolean NOT NULL DEFAULT false,destination text NOT NULL DEFAULT 'store'::text,destination_email text,webhook_url text,webhook_secret text,last_run_at timestamp without time zone,last_run_status text,last_run_error text,next_run_at timestamp without time zone,running_since timestamp without time zone,created_at timestamp without time zone NOT NULL DEFAULT now(),updated_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS vault_entries (id serial,user_id integer,entity_serial text,category text,project_name text,data_entity_id integer,username text,account_password text,email text,email_password text,email_2fa text,email_backup_code text,email_recovery text,email_recovery_password text,account_2fa text,account_backup_code text,recovery_2fa text,recovery_backup_code text,last_login_at timestamp without time zone,buy_date timestamp without time zone,create_date timestamp without time zone,followers integer NOT NULL DEFAULT 0,drive_wallet_label text,drive_wallet_address text,drive_wallet_note text,drive_wallet_set_at timestamp without time zone,twitter_username text,twitter_password text,twitter_email text,twitter_email_password text,twitter_followers text,twitter_2fa text,twitter_email_recovery text,twitter_email_recovery_password text,twitter_age text,twitter_worth text,twitter_buy_value text,twitter_last_login_at timestamp without time zone,twitter_buy_date timestamp without time zone,twitter_create_date timestamp without time zone,twitter_notes text,twitter_account_backup_code text,twitter_email_2fa text,twitter_email_backup_code text,twitter_recovery_2fa text,twitter_recovery_backup_code text,discord_username text,discord_password text,discord_email text,discord_email_password text,discord_2fa text,discord_email_recovery text,discord_email_recovery_password text,discord_followers text,discord_age text,discord_worth text,discord_buy_value text,discord_last_login_at timestamp without time zone,discord_buy_date timestamp without time zone,discord_create_date timestamp without time zone,discord_notes text,discord_account_backup_code text,discord_email_2fa text,discord_email_backup_code text,discord_recovery_2fa text,discord_recovery_backup_code text,telegram_username text,telegram_password text,telegram_phone text,telegram_2fa text,telegram_linked_email text,telegram_linked_email_password text,telegram_age text,telegram_worth text,telegram_buy_value text,telegram_followers text,telegram_last_login_at timestamp without time zone,telegram_buy_date timestamp without time zone,telegram_create_date timestamp without time zone,telegram_notes text,telegram_account_backup_code text,telegram_email_2fa text,telegram_email_backup_code text,telegram_recovery_2fa text,telegram_recovery_backup_code text,wallet_addresses text,backup_codes text,tags text,notes text,other_accounts text,current_value real NOT NULL DEFAULT 0,current_buy_value real NOT NULL DEFAULT 0,wallet_worth_usd real NOT NULL DEFAULT 0,wallet_worth_synced_at timestamp without time zone,encrypted_seed_phrase text,status text NOT NULL DEFAULT 'active'::text,twitter_banned boolean NOT NULL DEFAULT false,discord_banned boolean NOT NULL DEFAULT false,telegram_banned boolean NOT NULL DEFAULT false,score integer NOT NULL DEFAULT 5,last_activity_at timestamp without time zone,last_health_alert_at timestamp without time zone,last_health_flags text,deleted_at timestamp without time zone,receipt_token text,created_at timestamp without time zone NOT NULL DEFAULT now(),updated_at timestamp without time zone NOT NULL DEFAULT now(),team_id integer,encryption_version integer)`,
  `CREATE TABLE IF NOT EXISTS vault_snapshots (id serial,user_id integer,label text,blob text,size_bytes integer,includes_attachments boolean NOT NULL DEFAULT false,entries_count integer NOT NULL DEFAULT 0,wallets_count integer NOT NULL DEFAULT 0,mailbox_count integer NOT NULL DEFAULT 0,projects_count integer NOT NULL DEFAULT 0,tasks_count integer NOT NULL DEFAULT 0,finance_count integer NOT NULL DEFAULT 0,wallet_hub_count integer NOT NULL DEFAULT 0,activity_count integer NOT NULL DEFAULT 0,entity_coverage_count integer NOT NULL DEFAULT 0,emergency_access_count integer NOT NULL DEFAULT 0,account_extras_count integer NOT NULL DEFAULT 0,team_count integer NOT NULL DEFAULT 0,earning_count integer NOT NULL DEFAULT 0,backup_system_count integer NOT NULL DEFAULT 0,email_accounts_count integer NOT NULL DEFAULT 0,mailbox_reputation_count integer NOT NULL DEFAULT 0,external_mail_count integer NOT NULL DEFAULT 0,checksum text,source text NOT NULL DEFAULT 'manual'::text,encryption_mode text NOT NULL DEFAULT 'password'::text,encryption_version integer,deleted_at timestamp without time zone,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS workflow_checkpoint (id serial,run_id text,step_id text,state jsonb,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS workflow_definition (id serial,workflow_id text,version integer,name text,trigger jsonb,steps jsonb,max_runtime_ms bigint,metadata jsonb,status text NOT NULL DEFAULT 'ACTIVE'::text,created_at timestamp without time zone NOT NULL DEFAULT now(),updated_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS workflow_run (id text,definition_id text,definition_version integer,status text NOT NULL DEFAULT 'PENDING'::text,current_step_id text,context jsonb NOT NULL DEFAULT '{}'::jsonb,trace_id text,correlation_id text,causation_id text,max_runtime_ms bigint,last_error text,cancellation_reason text,cancellation_actor_user_id integer,started_at timestamp without time zone,completed_at timestamp without time zone,next_resume_at timestamp without time zone,compensation_state jsonb,compensation_attempts integer NOT NULL DEFAULT 0,max_compensation_attempts integer NOT NULL DEFAULT 3,execution_owner text,execution_lease_until timestamp without time zone,execution_version integer NOT NULL DEFAULT 0,created_at timestamp without time zone NOT NULL DEFAULT now(),updated_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS workflow_step_run (id serial,run_id text,step_id text,attempt integer NOT NULL DEFAULT 1,status text NOT NULL DEFAULT 'PENDING'::text,input jsonb,output jsonb,error text,idempotency_key text,started_at timestamp without time zone,finished_at timestamp without time zone,created_at timestamp without time zone NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS workflow_variable (id serial,run_id text,key text,value jsonb,updated_at timestamp without time zone NOT NULL DEFAULT now())`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='approval_audit_log'::regclass AND contype='p') THEN ALTER TABLE approval_audit_log ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='approval_requests'::regclass AND contype='p') THEN ALTER TABLE approval_requests ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='authorization_audit_log'::regclass AND contype='p') THEN ALTER TABLE authorization_audit_log ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='ayzen_contacts'::regclass AND contype='p') THEN ALTER TABLE ayzen_contacts ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='ayzen_mailbox_attachments'::regclass AND contype='p') THEN ALTER TABLE ayzen_mailbox_attachments ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='ayzen_mailbox_folders'::regclass AND contype='p') THEN ALTER TABLE ayzen_mailbox_folders ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='ayzen_mailbox_labels'::regclass AND contype='p') THEN ALTER TABLE ayzen_mailbox_labels ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='ayzen_mailbox_messages'::regclass AND contype='p') THEN ALTER TABLE ayzen_mailbox_messages ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='ayzen_mailbox_recipient_reputation'::regclass AND contype='p') THEN ALTER TABLE ayzen_mailbox_recipient_reputation ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='ayzen_mailbox_rules'::regclass AND contype='p') THEN ALTER TABLE ayzen_mailbox_rules ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='ayzen_mailbox_send_queue'::regclass AND contype='p') THEN ALTER TABLE ayzen_mailbox_send_queue ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='ayzen_mailbox_sender_reputation'::regclass AND contype='p') THEN ALTER TABLE ayzen_mailbox_sender_reputation ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='ayzen_mailbox_sending_config'::regclass AND contype='p') THEN ALTER TABLE ayzen_mailbox_sending_config ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='ayzen_mailbox_sending_health'::regclass AND contype='p') THEN ALTER TABLE ayzen_mailbox_sending_health ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='ayzen_mailbox_templates'::regclass AND contype='p') THEN ALTER TABLE ayzen_mailbox_templates ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='ayzen_project_templates'::regclass AND contype='p') THEN ALTER TABLE ayzen_project_templates ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='bag_items'::regclass AND contype='p') THEN ALTER TABLE bag_items ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='broadcasts'::regclass AND contype='p') THEN ALTER TABLE broadcasts ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='config_entries'::regclass AND contype='p') THEN ALTER TABLE config_entries ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='contact_messages'::regclass AND contype='p') THEN ALTER TABLE contact_messages ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='credit_action_pricing'::regclass AND contype='p') THEN ALTER TABLE credit_action_pricing ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='dr_test_reports'::regclass AND contype='p') THEN ALTER TABLE dr_test_reports ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='event_dead_letter'::regclass AND contype='p') THEN ALTER TABLE event_dead_letter ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='event_outbox'::regclass AND contype='p') THEN ALTER TABLE event_outbox ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='event_processed'::regclass AND contype='p') THEN ALTER TABLE event_processed ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='jwt_signing_keys'::regclass AND contype='p') THEN ALTER TABLE jwt_signing_keys ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='notification_preferences'::regclass AND contype='p') THEN ALTER TABLE notification_preferences ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='oidc_client_rollout_flags'::regclass AND contype='p') THEN ALTER TABLE oidc_client_rollout_flags ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='oidc_clients'::regclass AND contype='p') THEN ALTER TABLE oidc_clients ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='organization_extension_policies'::regclass AND contype='p') THEN ALTER TABLE organization_extension_policies ADD PRIMARY KEY (organization_id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='organization_members'::regclass AND contype='p') THEN ALTER TABLE organization_members ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='organization_vault_shares'::regclass AND contype='p') THEN ALTER TABLE organization_vault_shares ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='organizations'::regclass AND contype='p') THEN ALTER TABLE organizations ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='page_layouts'::regclass AND contype='p') THEN ALTER TABLE page_layouts ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='permissions'::regclass AND contype='p') THEN ALTER TABLE permissions ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='plugins'::regclass AND contype='p') THEN ALTER TABLE plugins ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='policies'::regclass AND contype='p') THEN ALTER TABLE policies ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='policy_admin_audit_log'::regclass AND contype='p') THEN ALTER TABLE policy_admin_audit_log ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='products'::regclass AND contype='p') THEN ALTER TABLE products ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='project_enrollments'::regclass AND contype='p') THEN ALTER TABLE project_enrollments ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='project_ratings'::regclass AND contype='p') THEN ALTER TABLE project_ratings ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='projects'::regclass AND contype='p') THEN ALTER TABLE projects ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='rbac_admin_audit_log'::regclass AND contype='p') THEN ALTER TABLE rbac_admin_audit_log ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='relationships'::regclass AND contype='p') THEN ALTER TABLE relationships ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='resend_webhook_events'::regclass AND contype='p') THEN ALTER TABLE resend_webhook_events ADD PRIMARY KEY (event_id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='resource_admin_audit_log'::regclass AND contype='p') THEN ALTER TABLE resource_admin_audit_log ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='resource_grants'::regclass AND contype='p') THEN ALTER TABLE resource_grants ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='role_permissions'::regclass AND contype='p') THEN ALTER TABLE role_permissions ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='roles'::regclass AND contype='p') THEN ALTER TABLE roles ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='scheduled_job'::regclass AND contype='p') THEN ALTER TABLE scheduled_job ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='scheduled_job_attempt'::regclass AND contype='p') THEN ALTER TABLE scheduled_job_attempt ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='scheduled_job_dead_letter'::regclass AND contype='p') THEN ALTER TABLE scheduled_job_dead_letter ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='settings'::regclass AND contype='p') THEN ALTER TABLE settings ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='support_messages'::regclass AND contype='p') THEN ALTER TABLE support_messages ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='support_tickets'::regclass AND contype='p') THEN ALTER TABLE support_tickets ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='task_submissions'::regclass AND contype='p') THEN ALTER TABLE task_submissions ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='tasks'::regclass AND contype='p') THEN ALTER TABLE tasks ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='temporary_access_grants'::regclass AND contype='p') THEN ALTER TABLE temporary_access_grants ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='user_projects'::regclass AND contype='p') THEN ALTER TABLE user_projects ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='user_roles'::regclass AND contype='p') THEN ALTER TABLE user_roles ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='user_watchlist'::regclass AND contype='p') THEN ALTER TABLE user_watchlist ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='vault_backup_audit_log'::regclass AND contype='p') THEN ALTER TABLE vault_backup_audit_log ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='vault_backup_cloud_connections'::regclass AND contype='p') THEN ALTER TABLE vault_backup_cloud_connections ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='vault_backup_deliveries'::regclass AND contype='p') THEN ALTER TABLE vault_backup_deliveries ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='vault_backup_schedules'::regclass AND contype='p') THEN ALTER TABLE vault_backup_schedules ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='vault_entries'::regclass AND contype='p') THEN ALTER TABLE vault_entries ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='vault_snapshots'::regclass AND contype='p') THEN ALTER TABLE vault_snapshots ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='workflow_checkpoint'::regclass AND contype='p') THEN ALTER TABLE workflow_checkpoint ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='workflow_definition'::regclass AND contype='p') THEN ALTER TABLE workflow_definition ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='workflow_run'::regclass AND contype='p') THEN ALTER TABLE workflow_run ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='workflow_step_run'::regclass AND contype='p') THEN ALTER TABLE workflow_step_run ADD PRIMARY KEY (id); END IF; END $$`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='workflow_variable'::regclass AND contype='p') THEN ALTER TABLE workflow_variable ADD PRIMARY KEY (id); END IF; END $$`,
  `CREATE UNIQUE INDEX IF NOT EXISTS vault_backup_cloud_connections_user_id_provider_unique ON vault_backup_cloud_connections(user_id, provider)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS vault_backup_schedules_user_id_unique ON vault_backup_schedules(user_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS vault_entries_receipt_token_unique ON vault_entries(receipt_token)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS event_dead_letter_event_id_consumer_unique ON event_dead_letter(event_id, consumer)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS organization_members_organization_id_user_id_unique ON organization_members(organization_id, user_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS permissions_key_unique ON permissions(key)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS organizations_slug_unique ON organizations(slug)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS event_processed_event_id_consumer_unique ON event_processed(event_id, consumer)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS credit_action_pricing_action_key_unique ON credit_action_pricing(action_key)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS organization_vault_shares_org_entity_unique ON organization_vault_shares(organization_id, entity_type, entity_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS notification_preferences_user_id_category_unique ON notification_preferences(user_id, category)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS plugins_slug_unique ON plugins(slug)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS user_watchlist_user_id_project_id_key ON user_watchlist(user_id, project_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS roles_key_unique ON roles(key)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS ayzen_mailbox_sending_health_user_id_unique ON ayzen_mailbox_sending_health(user_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS workflow_step_run_run_id_step_id_attempt_unique ON workflow_step_run(run_id, step_id, attempt)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS workflow_variable_run_id_key_unique ON workflow_variable(run_id, key)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS workflow_definition_workflow_id_version_unique ON workflow_definition(workflow_id, version)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS oidc_client_rollout_flags_app_id_unique ON oidc_client_rollout_flags(app_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS dr_test_reports_test_id_unique ON dr_test_reports(test_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS scheduled_job_dead_letter_job_id_unique ON scheduled_job_dead_letter(job_id)`,
  `CREATE INDEX IF NOT EXISTS task_submissions_project_idx ON task_submissions(project_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS task_submissions_receipt_token_idx ON task_submissions(receipt_token) WHERE receipt_token IS NOT NULL`,
  `CREATE UNIQUE INDEX IF NOT EXISTS project_ratings_user_project_idx ON project_ratings(user_id, project_id)`,
  `CREATE INDEX IF NOT EXISTS project_ratings_project_idx ON project_ratings(project_id)`,
  `CREATE INDEX IF NOT EXISTS vault_entries_deleted_at_idx ON vault_entries(deleted_at)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS vault_entries_receipt_token_idx ON vault_entries(receipt_token) WHERE receipt_token IS NOT NULL`,
  `CREATE UNIQUE INDEX IF NOT EXISTS page_layouts_page_section_idx ON page_layouts(page_key, section_key)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS jwt_signing_keys_kid_idx ON jwt_signing_keys(kid)`,
  `CREATE INDEX IF NOT EXISTS jwt_signing_keys_status_idx ON jwt_signing_keys(status)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS oidc_clients_client_id_idx ON oidc_clients(client_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS permissions_key_idx ON permissions(key)`,
  `CREATE INDEX IF NOT EXISTS role_permissions_role_id_idx ON role_permissions(role_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS role_permissions_role_id_permission_key_idx ON role_permissions(role_id, permission_key)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS roles_key_idx ON roles(key)`,
  `CREATE INDEX IF NOT EXISTS user_roles_user_id_idx ON user_roles(user_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS user_roles_user_id_role_id_idx ON user_roles(user_id, role_id)`,
  `CREATE INDEX IF NOT EXISTS resource_grants_subject_idx ON resource_grants(subject_user_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS resource_grants_subject_resource_action_idx ON resource_grants(subject_user_id, resource_type, resource_id, action)`,
  `CREATE INDEX IF NOT EXISTS relationships_subject_idx ON relationships(subject_user_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS relationships_subject_resource_relation_idx ON relationships(subject_user_id, resource_type, resource_id, relation)`,
  `CREATE INDEX IF NOT EXISTS policies_policy_id_idx ON policies(policy_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS policies_policy_id_version_idx ON policies(policy_id, version)`,
  `CREATE INDEX IF NOT EXISTS policies_status_idx ON policies(status)`,
  `CREATE INDEX IF NOT EXISTS temporary_access_grants_subject_idx ON temporary_access_grants(subject_user_id, resource_type, action)`,
  `CREATE INDEX IF NOT EXISTS approval_requests_state_idx ON approval_requests(state)`,
  `CREATE INDEX IF NOT EXISTS authorization_audit_log_created_at_idx ON authorization_audit_log(created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_event_outbox_claim ON event_outbox(status, next_attempt_at)`,
  `CREATE INDEX IF NOT EXISTS idx_event_outbox_aggregate ON event_outbox(aggregate_type, aggregate_id)`,
  `CREATE INDEX IF NOT EXISTS idx_event_processed_event ON event_processed(event_id)`,
  `CREATE INDEX IF NOT EXISTS idx_scheduled_job_claim ON scheduled_job(status, run_at)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS scheduled_job_idempotency_key_idx ON scheduled_job(idempotency_key) WHERE idempotency_key IS NOT NULL`,
  `CREATE INDEX IF NOT EXISTS idx_scheduled_job_attempt_job ON scheduled_job_attempt(job_id)`,
  `CREATE INDEX IF NOT EXISTS idx_workflow_run_status ON workflow_run(status)`,
  `CREATE INDEX IF NOT EXISTS idx_workflow_run_wake ON workflow_run(status, next_resume_at)`,
  `CREATE INDEX IF NOT EXISTS idx_workflow_step_run_run ON workflow_step_run(run_id)`,
  `CREATE INDEX IF NOT EXISTS idx_workflow_variable_run ON workflow_variable(run_id)`,
  `CREATE INDEX IF NOT EXISTS idx_watchlist_user ON user_watchlist(user_id)`,
  `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='user_watchlist_project_id_fkey') THEN ALTER TABLE user_watchlist ADD CONSTRAINT user_watchlist_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE; END IF; END $$`,
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS display_name TEXT",
  "CREATE TABLE IF NOT EXISTS local_accounts (id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL, category TEXT NOT NULL DEFAULT 'Other', label TEXT, username TEXT, email TEXT, password TEXT, recovery_email TEXT, recovery_email_password TEXT, backup_codes TEXT, twofa TEXT, recovery_email_twofa TEXT, followers TEXT, account_worth REAL DEFAULT 0, buy_price REAL DEFAULT 0, account_create_date TIMESTAMP, account_buy_date TIMESTAMP, account_last_login_date TIMESTAMP, notes TEXT, created_at TIMESTAMP NOT NULL DEFAULT NOW(), updated_at TIMESTAMP NOT NULL DEFAULT NOW())",
  "CREATE TABLE IF NOT EXISTS local_account_categories (id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL, name TEXT NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT NOW())",
  // KYC entities — same shape as local_accounts (fixed category list, not
  // user-managed) plus KYC Info (nid/name/father/birthdate) and Seller
  // (platform, buy price, location, connection, contact, buy date, paid,
  // seller name, social account) fields. See config/vault-kyc.ts and
  // config/fields/kyc-create.ts on the frontend.
  "CREATE TABLE IF NOT EXISTS kyc_entries (id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL, category TEXT NOT NULL DEFAULT 'Other', username TEXT, account_password TEXT, notes TEXT, email TEXT, email_password TEXT, email_2fa TEXT, email_backup_code TEXT, nid_number TEXT, name TEXT, father_name TEXT, birth_date TIMESTAMP, platform TEXT, buy_price REAL DEFAULT 0, location TEXT, connection TEXT, contact_number TEXT, buy_date TIMESTAMP, paid BOOLEAN NOT NULL DEFAULT FALSE, seller_name TEXT, social_account TEXT, created_at TIMESTAMP NOT NULL DEFAULT NOW(), updated_at TIMESTAMP NOT NULL DEFAULT NOW())",
  // KYC · Info photo pair (front/back ID photos), stored as data-URLs — see
  // config/fields/kyc-create.ts photo1Url/photo2Url (type: "image").
  "ALTER TABLE kyc_entries ADD COLUMN IF NOT EXISTS photo1_url TEXT",
  "ALTER TABLE kyc_entries ADD COLUMN IF NOT EXISTS photo2_url TEXT",
  // KYC balances held on the exchange account — JSON text [{asset, amount, usd}]
  "ALTER TABLE kyc_entries ADD COLUMN IF NOT EXISTS balances TEXT",
  // Game vault entities — same shape as kyc_entries (fixed category list)
  // but with an Info tab (rank/level/account age/tags) instead of KYC/Seller
  // fields. See config/vault-game.ts and config/fields/game-create.ts.
  "CREATE TABLE IF NOT EXISTS game_entries (id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL, category TEXT NOT NULL DEFAULT 'Other', username TEXT, account_password TEXT, notes TEXT, email TEXT, email_password TEXT, email_2fa TEXT, email_backup_code TEXT, rank TEXT, level TEXT, account_age TEXT, tags JSONB NOT NULL DEFAULT '[]'::jsonb, created_at TIMESTAMP NOT NULL DEFAULT NOW(), updated_at TIMESTAMP NOT NULL DEFAULT NOW())",
  // Game account in-game info (weapons, skins, region…) — JSON text
  "ALTER TABLE game_entries ADD COLUMN IF NOT EXISTS game_info TEXT",
  // Developer API keys (routes/api-keys.ts, lib/db/src/schema/api-keys.ts) —
  // the route/middleware/crypto code already existed but this table was
  // never created, so every /api/api-keys call 500'd. Matches the drizzle
  // schema exactly (see api-keys.ts: keyPrefix/keyHash/type/scopes/etc).
  `CREATE TABLE IF NOT EXISTS api_keys (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    key_prefix TEXT NOT NULL,
    key_hash TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'full',
    scopes JSONB NOT NULL DEFAULT '[]'::jsonb,
    last_used_at TIMESTAMP,
    last_used_ip TEXT,
    expires_at TIMESTAMP,
    revoked_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS api_keys_user_id_idx ON api_keys(user_id)",
  "CREATE UNIQUE INDEX IF NOT EXISTS api_keys_key_hash_idx ON api_keys(key_hash)",
  "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS cost REAL DEFAULT 0",
  "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS profit REAL DEFAULT 0",
  "ALTER TABLE task_submissions ADD COLUMN IF NOT EXISTS cost REAL DEFAULT 0",
  "ALTER TABLE task_submissions ADD COLUMN IF NOT EXISTS profit REAL DEFAULT 0",
  "CREATE TABLE IF NOT EXISTS subscriptions (id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL UNIQUE, plan TEXT NOT NULL DEFAULT 'free', status TEXT NOT NULL DEFAULT 'active', coingate_order_id TEXT, coingate_payment_url TEXT, expires_at TIMESTAMP, cancelled_at TIMESTAMP, is_lifetime BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMP NOT NULL DEFAULT NOW(), updated_at TIMESTAMP NOT NULL DEFAULT NOW())",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS other_accounts TEXT",
  // Global, app-wide unique entity number (1,2,3… in creation order). The column default pulls from a
  // sequence, so every insert path (create, import, snapshot restore) gets one automatically and
  // existing rows are backfilled by the ALTER itself.
  "CREATE SEQUENCE IF NOT EXISTS vault_entity_no_seq",
  // First run only: number existing entities 1..N in creation order, then hand the sequence on from N+1.
  `DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'vault_entries' AND column_name = 'entity_no') THEN
      ALTER TABLE vault_entries ADD COLUMN entity_no INTEGER;
      UPDATE vault_entries v SET entity_no = r.rn FROM (SELECT id, row_number() OVER (ORDER BY id) AS rn FROM vault_entries) r WHERE r.id = v.id;
      PERFORM setval('vault_entity_no_seq', COALESCE((SELECT MAX(entity_no) FROM vault_entries), 0) + 1, false);
      ALTER TABLE vault_entries ALTER COLUMN entity_no SET DEFAULT nextval('vault_entity_no_seq');
    END IF;
  END $$`,
  "CREATE UNIQUE INDEX IF NOT EXISTS vault_entries_entity_no_idx ON vault_entries(entity_no)",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS seller_name TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS seller_connection TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS seller_platform TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS seller_address TEXT",
  "ALTER TABLE projects ADD COLUMN IF NOT EXISTS xp_name TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS email_recovery TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS email_recovery_password TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS twitter_email TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS twitter_email_password TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS twitter_followers TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS twitter_2fa TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS twitter_email_recovery TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS twitter_email_recovery_password TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS discord_email TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS discord_email_password TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS discord_2fa TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS discord_email_recovery TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS discord_email_recovery_password TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS telegram_phone TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS telegram_2fa TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS telegram_linked_email TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS telegram_linked_email_password TEXT",
  `CREATE TABLE IF NOT EXISTS wallets (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    label TEXT NOT NULL DEFAULT 'My Wallet',
    address TEXT NOT NULL,
    chain TEXT NOT NULL DEFAULT 'ETH',
    chain_id INTEGER,
    balance REAL NOT NULL DEFAULT 0,
    balance_usd REAL NOT NULL DEFAULT 0,
    token_count INTEGER NOT NULL DEFAULT 0,
    nft_count INTEGER NOT NULL DEFAULT 0,
    tx_count INTEGER NOT NULL DEFAULT 0,
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    last_synced_at TIMESTAMP,
    notes TEXT,
    encrypted_phrase TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "ALTER TABLE wallets ADD COLUMN IF NOT EXISTS encrypted_phrase TEXT",
  "CREATE TABLE IF NOT EXISTS credits (id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL UNIQUE, balance INTEGER NOT NULL DEFAULT 0, azn_balance REAL NOT NULL DEFAULT 0, total_purchased INTEGER NOT NULL DEFAULT 0, total_spent INTEGER NOT NULL DEFAULT 0, created_at TIMESTAMP NOT NULL DEFAULT NOW(), updated_at TIMESTAMP NOT NULL DEFAULT NOW())",
  "CREATE TABLE IF NOT EXISTS credit_transactions (id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL, type TEXT NOT NULL, method TEXT, credits INTEGER NOT NULL DEFAULT 0, azn_amount REAL NOT NULL DEFAULT 0, amount_bdt REAL, amount_usdt REAL, reference_id TEXT, status TEXT NOT NULL DEFAULT 'pending', notes TEXT, admin_note TEXT, approved_at TIMESTAMP, created_at TIMESTAMP NOT NULL DEFAULT NOW(), updated_at TIMESTAMP NOT NULL DEFAULT NOW())",
  "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'Social'",
  "ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS payment_method TEXT",
  "ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS sender_number TEXT",
  "ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS rejection_reason TEXT",
  // Timer columns for projects
  "ALTER TABLE projects ADD COLUMN IF NOT EXISTS deadline TIMESTAMP",
  "ALTER TABLE projects ADD COLUMN IF NOT EXISTS started_at TIMESTAMP",
  "ALTER TABLE projects ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'active'",
  // Timer columns for tasks
  "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS deadline TIMESTAMP",
  "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS time_limit_minutes INTEGER",
  // User-to-user messages
  `CREATE TABLE IF NOT EXISTS messages (
    id SERIAL PRIMARY KEY,
    from_user_id INTEGER NOT NULL,
    to_user_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  // ROI tracking on submissions
  "ALTER TABLE task_submissions ADD COLUMN IF NOT EXISTS roi REAL DEFAULT 0",
  // Task category using A/B1/B2/C system
  "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS task_category TEXT DEFAULT 'B1'",
  // User total ROI field
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS total_roi REAL DEFAULT 0",
  // XP on tasks + project XP price
  "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS xp_amount REAL DEFAULT 0",
  "ALTER TABLE tasks ALTER COLUMN project_id DROP NOT NULL",
  "ALTER TABLE projects ADD COLUMN IF NOT EXISTS xp_price REAL DEFAULT 0.01",
  // Notifications table
  `CREATE TABLE IF NOT EXISTS notifications (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    type TEXT NOT NULL DEFAULT 'system',
    title TEXT NOT NULL,
    message TEXT,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    data TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  // Rejection reason on task_submissions
  "ALTER TABLE task_submissions ADD COLUMN IF NOT EXISTS rejection_reason TEXT",
  // Project category (DeFi, NFT, GameFi, Layer2, Testnet, CEX, Social, Other)
  "ALTER TABLE projects ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'Other'",
  // Entity IDs on task submissions (JSON array)
  "ALTER TABLE task_submissions ADD COLUMN IF NOT EXISTS entity_ids TEXT",
  // User activity log
  `CREATE TABLE IF NOT EXISTS user_activity (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    action TEXT NOT NULL,
    entity_type TEXT,
    entity_id INTEGER,
    entity_name TEXT,
    meta TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_user_activity_user_id ON user_activity(user_id)",
  "CREATE INDEX IF NOT EXISTS idx_user_activity_created_at ON user_activity(created_at DESC)",
  // Earn links for link-click AZN income
  `CREATE TABLE IF NOT EXISTS earn_links (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL DEFAULT 'My Link',
    target_url TEXT NOT NULL,
    code TEXT NOT NULL UNIQUE,
    azn_per_click REAL NOT NULL DEFAULT 0.005,
    click_count INTEGER NOT NULL DEFAULT 0,
    earned_azn REAL NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_earn_links_user_id ON earn_links(user_id)",
  "CREATE INDEX IF NOT EXISTS idx_earn_links_code ON earn_links(code)",
  // Task priority field
  "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS priority TEXT DEFAULT 'normal'",
  // Task submission: cost_category and profit_category
  "ALTER TABLE task_submissions ADD COLUMN IF NOT EXISTS cost_category TEXT",
  "ALTER TABLE task_submissions ADD COLUMN IF NOT EXISTS profit_category TEXT",
  // Project completion percentage (cached)
  "ALTER TABLE projects ADD COLUMN IF NOT EXISTS completion_pct REAL DEFAULT 0",
  // User display color tag
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS color_tag TEXT DEFAULT '#22d3ee'",
  // ── Marketplace wallets (dedicated per market_type: azn | nft | vault | game) ──
  `CREATE TABLE IF NOT EXISTS marketplace_wallets (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    market_type TEXT NOT NULL,
    balance REAL NOT NULL DEFAULT 0,
    locked_balance REAL NOT NULL DEFAULT 0,
    address TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, market_type)
  )`,
  "CREATE INDEX IF NOT EXISTS idx_mw_user ON marketplace_wallets(user_id)",
  // ── Spot trading engine (order book) — internal AZN/USDT & AZN/BDT pairs ──────
  "ALTER TABLE builtin_wallet_tokens ADD COLUMN IF NOT EXISTS locked_amount REAL NOT NULL DEFAULT 0",
  `CREATE TABLE IF NOT EXISTS spot_orders (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    pair TEXT NOT NULL DEFAULT 'AZN/USDT',
    side TEXT NOT NULL,
    order_type TEXT NOT NULL DEFAULT 'limit',
    price REAL NOT NULL DEFAULT 0,
    qty REAL NOT NULL,
    filled_qty REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'open',
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_spot_orders_pair_status ON spot_orders(pair, status)",
  "CREATE INDEX IF NOT EXISTS idx_spot_orders_user ON spot_orders(user_id)",
  `CREATE TABLE IF NOT EXISTS spot_trades (
    id SERIAL PRIMARY KEY,
    pair TEXT NOT NULL DEFAULT 'AZN/USDT',
    buy_order_id INTEGER NOT NULL REFERENCES spot_orders(id),
    sell_order_id INTEGER NOT NULL REFERENCES spot_orders(id),
    buyer_id INTEGER NOT NULL REFERENCES users(id),
    seller_id INTEGER NOT NULL REFERENCES users(id),
    price REAL NOT NULL,
    qty REAL NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_spot_trades_pair_time ON spot_trades(pair, created_at)",
  `CREATE TABLE IF NOT EXISTS staking_pools (
    id SERIAL PRIMARY KEY,
    symbol TEXT NOT NULL UNIQUE,
    label TEXT NOT NULL,
    apy REAL NOT NULL,
    min_lock_days INTEGER NOT NULL DEFAULT 7,
    min_amount REAL NOT NULL DEFAULT 10,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS staking_positions (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    pool_id INTEGER NOT NULL REFERENCES staking_pools(id),
    amount REAL NOT NULL,
    apy REAL NOT NULL,
    started_at TIMESTAMP NOT NULL DEFAULT NOW(),
    unlock_at TIMESTAMP NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    reward_paid REAL NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_staking_positions_user ON staking_positions(user_id)",
  `INSERT INTO staking_pools (symbol, label, apy, min_lock_days, min_amount) VALUES
    ('AZN-FLEX', 'AZN Flexible', 4.5, 0, 10),
    ('AZN-30D',  'AZN 30-Day Locked', 12, 30, 50),
    ('AZN-90D',  'AZN 90-Day Locked', 22, 90, 100),
    ('USDT-FLEX','USDT Flexible', 3, 0, 10)
   ON CONFLICT (symbol) DO NOTHING`,
  // ── AZN marketplace listings ─────────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS azn_listings (
    id SERIAL PRIMARY KEY,
    seller_id INTEGER NOT NULL REFERENCES users(id),
    amount REAL NOT NULL,
    price_per_unit REAL NOT NULL,
    total_price REAL NOT NULL,
    currency TEXT NOT NULL DEFAULT 'USDT',
    min_buy REAL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    buyer_id INTEGER,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    sold_at TIMESTAMP
  )`,
  "CREATE INDEX IF NOT EXISTS idx_azn_listings_status ON azn_listings(status)",
  // ── NFT marketplace listings (independent) ───────────────────────────────────
  `CREATE TABLE IF NOT EXISTS nft_market_listings (
    id SERIAL PRIMARY KEY,
    seller_id INTEGER NOT NULL REFERENCES users(id),
    name TEXT NOT NULL,
    description TEXT,
    image_url TEXT,
    price REAL NOT NULL,
    currency TEXT NOT NULL DEFAULT 'AZN',
    category TEXT DEFAULT 'collectible',
    rarity TEXT DEFAULT 'common',
    collection TEXT,
    edition INTEGER DEFAULT 1,
    total_supply INTEGER DEFAULT 1,
    traits TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    buyer_id INTEGER,
    views INTEGER DEFAULT 0,
    likes INTEGER DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    sold_at TIMESTAMP
  )`,
  "CREATE INDEX IF NOT EXISTS idx_nft_market_status ON nft_market_listings(status)",
  // ── Vault marketplace listings ────────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS vault_market_listings (
    id SERIAL PRIMARY KEY,
    seller_id INTEGER NOT NULL REFERENCES users(id),
    vault_entry_id INTEGER,
    title TEXT NOT NULL,
    description TEXT,
    price REAL NOT NULL,
    currency TEXT NOT NULL DEFAULT 'AZN',
    category TEXT DEFAULT 'Social',
    tier TEXT DEFAULT 'basic',
    preview_data TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    buyer_id INTEGER,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    sold_at TIMESTAMP
  )`,
  "CREATE INDEX IF NOT EXISTS idx_vault_market_status ON vault_market_listings(status)",
  // ── Game marketplace listings (game account sales) ────────────────────────────
  `CREATE TABLE IF NOT EXISTS game_market_listings (
    id SERIAL PRIMARY KEY,
    seller_id INTEGER NOT NULL REFERENCES users(id),
    game_name TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    price REAL NOT NULL,
    platform TEXT,
    photos TEXT,
    details TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    buyer_id INTEGER,
    views INTEGER DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    sold_at TIMESTAMP
  )`,
  "CREATE INDEX IF NOT EXISTS idx_game_market_status ON game_market_listings(status)",
  "CREATE INDEX IF NOT EXISTS idx_game_market_game_name ON game_market_listings(game_name)",
  // ── Marketplace transactions log ──────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS marketplace_transactions (
    id SERIAL PRIMARY KEY,
    market_type TEXT NOT NULL,
    listing_id INTEGER NOT NULL,
    buyer_id INTEGER NOT NULL REFERENCES users(id),
    seller_id INTEGER NOT NULL REFERENCES users(id),
    amount REAL NOT NULL,
    fee REAL NOT NULL DEFAULT 0,
    net_amount REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'completed',
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_mktx_buyer ON marketplace_transactions(buyer_id)",
  "CREATE INDEX IF NOT EXISTS idx_mktx_seller ON marketplace_transactions(seller_id)",
  // ── AI Agent settings (single row) ───────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS ai_agent_settings (
    id INTEGER PRIMARY KEY DEFAULT 1,
    router TEXT NOT NULL DEFAULT 'groq',
    model TEXT NOT NULL DEFAULT 'llama-3.3-70b-versatile',
    system_prompt TEXT DEFAULT 'You are AYZEN AI, an autonomous agent with access to the database, shell, and logs. Help the admin manage and develop the AYZEN platform.',
    temperature REAL DEFAULT 0.7,
    max_tokens INTEGER DEFAULT 4096,
    tools_enabled TEXT DEFAULT '{"shell":true,"database":true,"console":true}',
    workflow TEXT DEFAULT '{}',
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "INSERT INTO ai_agent_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING",
  "ALTER TABLE ai_agent_settings ADD COLUMN IF NOT EXISTS agent_mode TEXT DEFAULT 'single'",
  "ALTER TABLE ai_agent_settings ADD COLUMN IF NOT EXISTS context_window INTEGER DEFAULT 32000",
  // OpenAI/GPT retired as a provider — move any settings still pointing at it over to Groq.
  "UPDATE ai_agent_settings SET router='groq', model='llama-3.3-70b-versatile' WHERE router='openai'",
  // ── AI Agent chat sessions ────────────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS ai_agent_messages (
    id SERIAL PRIMARY KEY,
    session_id TEXT NOT NULL DEFAULT 'default',
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    tool_name TEXT,
    tool_input TEXT,
    tool_output TEXT,
    tokens_used INTEGER DEFAULT 0,
    agent_name TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_ai_msgs_session ON ai_agent_messages(session_id, created_at DESC)",
  "ALTER TABLE ai_agent_messages ADD COLUMN IF NOT EXISTS agent_name TEXT",
  // ── AI Agent roster (multi-agent pipeline members) ───────────────────────────
  `CREATE TABLE IF NOT EXISTS ai_agents (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    description TEXT DEFAULT '',
    router TEXT NOT NULL DEFAULT 'groq',
    model TEXT NOT NULL DEFAULT 'llama-3.3-70b-versatile',
    system_prompt TEXT NOT NULL DEFAULT '',
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  `INSERT INTO ai_agents (name, role, description, model, system_prompt, sort_order)
   SELECT * FROM (VALUES
     ('Planner', 'planner', 'Decodes intent and breaks the request into an actionable plan', 'llama-3.3-70b-versatile', 'You are the PLANNER agent of AYZEN AI Agent. Decode the user''s intent, expand it into clear requirements, and produce a numbered implementation plan. List the exact target files you expect to touch. Do not write code yet.', 1),
     ('Architect', 'architect', 'Locates and reads existing code relevant to the plan', 'llama-3.3-70b-versatile', 'You are the ARCHITECT agent of AYZEN AI Agent. Given a plan, use list_files and read_file to inspect the current codebase, confirm the exact files to change, and summarize the relevant existing code and conventions the Coder must follow.', 2),
     ('Coder', 'coder', 'Generates and applies code changes', 'llama-3.3-70b-versatile', 'You are the CODER agent of AYZEN AI Agent. Using the plan and the architecture notes, generate the necessary code and apply it with the write_file tool. Keep changes minimal, consistent with existing style, and scoped to the plan.', 3),
     ('QA', 'qa', 'Typechecks and fixes bugs', 'llama-3.3-70b-versatile', 'You are the QA agent of AYZEN AI Agent. Run run_typecheck after code changes. If it fails, read the errors, fix the offending files with write_file, and re-run typecheck until it passes or you determine it cannot be fixed automatically.', 4),
     ('DevOps', 'devops', 'Commits verified changes and can roll back on failure', 'llama-3.3-70b-versatile', 'You are the DEVOPS agent of AYZEN AI Agent. If QA reports a passing typecheck, use git_commit to save the verified changes with a clear commit message. If QA reports failure, use rollback_file to restore the original file contents and report that the change was rolled back.', 5)
   ) AS v(name, role, description, model, system_prompt, sort_order)
   WHERE NOT EXISTS (SELECT 1 FROM ai_agents)`,
  // OpenAI/GPT retired as a provider — move any roster rows still pointing at it over to Groq.
  "UPDATE ai_agents SET router='groq', model='llama-3.3-70b-versatile' WHERE router='openai'",
  // ── AI Model catalog (user-editable) ─────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS ai_model_catalog (
    id SERIAL PRIMARY KEY,
    provider TEXT NOT NULL,
    model_id TEXT NOT NULL,
    label TEXT NOT NULL,
    ctx INTEGER NOT NULL DEFAULT 32000,
    is_custom BOOLEAN NOT NULL DEFAULT FALSE,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  `INSERT INTO ai_model_catalog (provider, model_id, label, ctx, is_custom)
   SELECT * FROM (VALUES
     ('groq', 'llama-3.3-70b-versatile', 'LLaMA 3.3 70B', 131072, FALSE),
     ('groq', 'llama-3.1-8b-instant', 'LLaMA 3.1 8B Instant', 131072, FALSE),
     ('groq', 'mixtral-8x7b-32768', 'Mixtral 8x7B', 32768, FALSE),
     ('groq', 'gemma2-9b-it', 'Gemma 2 9B', 8192, FALSE),
     ('openrouter', 'anthropic/claude-3.5-sonnet', 'Claude 3.5 Sonnet', 200000, FALSE),
     ('openrouter', 'anthropic/claude-3-haiku', 'Claude 3 Haiku', 200000, FALSE),
     ('openrouter', 'google/gemini-pro-1.5', 'Gemini Pro 1.5', 2000000, FALSE),
     ('openrouter', 'meta-llama/llama-3.2-90b-vision-instruct', 'LLaMA 3.2 90B Vision', 131072, FALSE),
     ('openrouter', 'deepseek/deepseek-r1', 'DeepSeek R1', 65536, FALSE),
     ('openrouter', 'mistralai/mistral-large', 'Mistral Large', 131072, FALSE),
     ('openrouter', 'x-ai/grok-beta', 'Grok Beta', 131072, FALSE)
   ) AS v(provider, model_id, label, ctx, is_custom)
   WHERE NOT EXISTS (SELECT 1 FROM ai_model_catalog)`,
  // OpenAI/GPT retired as a provider — drop any previously-seeded catalog rows.
  "DELETE FROM ai_model_catalog WHERE provider='openai'",
  // ── AI Agent file backups (for write_file / rollback) ────────────────────────
  `CREATE TABLE IF NOT EXISTS ai_agent_file_backups (
    id SERIAL PRIMARY KEY,
    session_id TEXT NOT NULL DEFAULT 'default',
    file_path TEXT NOT NULL,
    original_content TEXT,
    existed BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_ai_backups_path ON ai_agent_file_backups(session_id, file_path, created_at DESC)",
  // ── NFT listings: liked_by JSON array ────────────────────────────────────────
  "ALTER TABLE nft_market_listings ADD COLUMN IF NOT EXISTS liked_by TEXT DEFAULT '[]'",
  // Task steps guide (JSON array of {title, description})
  "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS steps TEXT",
  // Cost entries JSON array on submissions (multiple line items)
  "ALTER TABLE task_submissions ADD COLUMN IF NOT EXISTS cost_entries TEXT",
  // Project meta fields
  "ALTER TABLE projects ADD COLUMN IF NOT EXISTS duration_type TEXT DEFAULT 'long'",
  "ALTER TABLE projects ADD COLUMN IF NOT EXISTS difficulty TEXT DEFAULT 'average'",
  "ALTER TABLE projects ADD COLUMN IF NOT EXISTS cost_type TEXT DEFAULT 'free'",
  "ALTER TABLE projects ADD COLUMN IF NOT EXISTS tutorial_notes TEXT",
  `CREATE TABLE IF NOT EXISTS local_account_points (
    id SERIAL PRIMARY KEY,
    account_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    amount REAL NOT NULL DEFAULT 0,
    notes TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_local_account_points_account_id ON local_account_points(account_id)",
  "CREATE INDEX IF NOT EXISTS idx_local_account_points_user_id ON local_account_points(user_id)",
  // Task external link for in-app link completion flow
  "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS task_link TEXT",
  // Track link visits per user/task
  `CREATE TABLE IF NOT EXISTS task_link_visits (
    id SERIAL PRIMARY KEY,
    task_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    visited_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE(task_id, user_id)
  )`,
  // ── Phase 5: request_metrics — real telemetry ────────────────────────────
  `CREATE TABLE IF NOT EXISTS request_metrics (
    id SERIAL PRIMARY KEY,
    route TEXT NOT NULL,
    method TEXT NOT NULL DEFAULT 'GET',
    status_code INTEGER NOT NULL DEFAULT 200,
    duration_ms REAL NOT NULL DEFAULT 0,
    user_id INTEGER,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_request_metrics_route ON request_metrics(route)",
  "CREATE INDEX IF NOT EXISTS idx_request_metrics_created_at ON request_metrics(created_at DESC)",
  // ── Phase 0: auth error_logs table (already defined in Drizzle schema) ───
  "CREATE TABLE IF NOT EXISTS error_logs (id SERIAL PRIMARY KEY, level TEXT NOT NULL DEFAULT 'ERROR', message TEXT NOT NULL, endpoint TEXT, stack TEXT, timestamp TIMESTAMP NOT NULL DEFAULT NOW())",
  "CREATE INDEX IF NOT EXISTS idx_error_logs_timestamp ON error_logs(timestamp DESC)",
  // ── Phase 1: categories + category_templates ─────────────────────────────
  `CREATE TABLE IF NOT EXISTS categories (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'task',
    parent_id INTEGER REFERENCES categories(id) ON DELETE CASCADE,
    is_custom BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS category_templates (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'task',
    sub_categories JSONB NOT NULL DEFAULT '[]',
    created_by INTEGER,
    is_global BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  // ── Phase 2: data integrity — entity_project_roi + health_rules ──────────
  `CREATE TABLE IF NOT EXISTS entity_project_roi (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    vault_entry_id INTEGER NOT NULL,
    project_id INTEGER NOT NULL,
    total_cost REAL NOT NULL DEFAULT 0,
    total_profit REAL NOT NULL DEFAULT 0,
    roi REAL GENERATED ALWAYS AS (total_profit - total_cost) STORED,
    recorded_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE(vault_entry_id, project_id)
  )`,
  `CREATE TABLE IF NOT EXISTS health_rules (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    rule_type TEXT NOT NULL DEFAULT 'wallet',
    condition JSONB NOT NULL DEFAULT '{}',
    severity TEXT NOT NULL DEFAULT 'warning',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by INTEGER,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  // ── Phase 3: vault hub additions ─────────────────────────────────────────
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'active'",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS last_activity_at TIMESTAMP",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS encrypted_seed_phrase TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS current_value REAL NOT NULL DEFAULT 0",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS current_buy_value REAL NOT NULL DEFAULT 0",
  `CREATE TABLE IF NOT EXISTS other_two_factor_codes (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    vault_entry_id INTEGER,
    service_name TEXT NOT NULL,
    totp_secret TEXT,
    backup_codes TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  // ── Phase 6: teams ────────────────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS teams (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    owner_id INTEGER NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS team_members (
    id SERIAL PRIMARY KEY,
    team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL,
    role TEXT NOT NULL DEFAULT 'member',
    joined_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE(team_id, user_id)
  )`,
  `CREATE TABLE IF NOT EXISTS team_messages (
    id SERIAL PRIMARY KEY,
    team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL,
    message TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_team_messages_team_id ON team_messages(team_id)",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS team_id INTEGER",
  "ALTER TABLE projects ADD COLUMN IF NOT EXISTS team_id INTEGER",
  // ── Phase 7: content / AI generation ─────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS project_memory (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL,
    content_type TEXT NOT NULL DEFAULT 'context',
    content TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_project_memory_project_id ON project_memory(project_id)",
  `CREATE TABLE IF NOT EXISTS generated_content (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL,
    type TEXT NOT NULL DEFAULT 'post',
    prompt_used TEXT,
    output TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_generated_content_project_id ON generated_content(project_id)",
  // ── Phase 8: plan limits ──────────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS plan_limits (
    id SERIAL PRIMARY KEY,
    plan TEXT NOT NULL UNIQUE,
    max_projects INTEGER NOT NULL DEFAULT 5,
    max_entities INTEGER NOT NULL DEFAULT 10,
    max_content_gen_per_day INTEGER NOT NULL DEFAULT 5,
    max_team_size INTEGER NOT NULL DEFAULT 3,
    max_vault_entries INTEGER NOT NULL DEFAULT 20,
    can_use_ai BOOLEAN NOT NULL DEFAULT FALSE,
    can_use_teams BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "INSERT INTO plan_limits (plan, max_projects, max_entities, max_content_gen_per_day, max_team_size, max_vault_entries, can_use_ai, can_use_teams) VALUES ('free', 3, 5, 2, 2, 10, false, false) ON CONFLICT (plan) DO NOTHING",
  "INSERT INTO plan_limits (plan, max_projects, max_entities, max_content_gen_per_day, max_team_size, max_vault_entries, can_use_ai, can_use_teams) VALUES ('starter', 10, 25, 15, 5, 50, true, false) ON CONFLICT (plan) DO NOTHING",
  "INSERT INTO plan_limits (plan, max_projects, max_entities, max_content_gen_per_day, max_team_size, max_vault_entries, can_use_ai, can_use_teams) VALUES ('pro', 50, 100, 100, 20, 200, true, true) ON CONFLICT (plan) DO NOTHING",
  "INSERT INTO plan_limits (plan, max_projects, max_entities, max_content_gen_per_day, max_team_size, max_vault_entries, can_use_ai, can_use_teams) VALUES ('unlimited', 9999, 9999, 9999, 9999, 9999, true, true) ON CONFLICT (plan) DO NOTHING",
  // Extra project meta fields needed by teams / content modules
  "ALTER TABLE projects ADD COLUMN IF NOT EXISTS type TEXT DEFAULT 'airdrop'",
  "ALTER TABLE projects ADD COLUMN IF NOT EXISTS account_type_filter TEXT",
  // Networks table (DB-driven, replaces hardcoded NETWORKS array in tools.ts)
  `CREATE TABLE IF NOT EXISTS networks (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    network_id TEXT,
    chain TEXT NOT NULL,
    symbol TEXT,
    coingecko_id TEXT,
    rpc_url TEXT,
    gas_oracle_url TEXT,
    enabled BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  // Seed default networks
  "INSERT INTO networks (name, network_id, chain, symbol, coingecko_id, rpc_url, enabled) VALUES ('Ethereum', '1', 'ETH', 'ETH', 'ethereum', 'https://eth.llamarpc.com', true) ON CONFLICT (name) DO NOTHING",
  "INSERT INTO networks (name, network_id, chain, symbol, coingecko_id, rpc_url, enabled) VALUES ('BNB Chain', '56', 'BSC', 'BNB', 'binancecoin', 'https://bsc-dataseed.binance.org', true) ON CONFLICT (name) DO NOTHING",
  "INSERT INTO networks (name, network_id, chain, symbol, coingecko_id, rpc_url, enabled) VALUES ('Polygon', '137', 'MATIC', 'MATIC', 'matic-network', 'https://polygon-rpc.com', true) ON CONFLICT (name) DO NOTHING",
  "INSERT INTO networks (name, network_id, chain, symbol, coingecko_id, rpc_url, enabled) VALUES ('Arbitrum One', '42161', 'ARB', 'ETH', 'ethereum', 'https://arb1.arbitrum.io/rpc', true) ON CONFLICT (name) DO NOTHING",
  "INSERT INTO networks (name, network_id, chain, symbol, coingecko_id, rpc_url, enabled) VALUES ('Optimism', '10', 'OP', 'ETH', 'optimism', 'https://mainnet.optimism.io', true) ON CONFLICT (name) DO NOTHING",
  "INSERT INTO networks (name, network_id, chain, symbol, coingecko_id, rpc_url, enabled) VALUES ('Avalanche', '43114', 'AVAX', 'AVAX', 'avalanche-2', 'https://api.avax.network/ext/bc/C/rpc', true) ON CONFLICT (name) DO NOTHING",
  "INSERT INTO networks (name, network_id, chain, symbol, coingecko_id, rpc_url, enabled) VALUES ('Base', '8453', 'BASE', 'ETH', 'ethereum', 'https://mainnet.base.org', true) ON CONFLICT (name) DO NOTHING",
  "INSERT INTO networks (name, network_id, chain, symbol, coingecko_id, rpc_url, enabled) VALUES ('zkSync Era', '324', 'ZK', 'ETH', 'ethereum', 'https://mainnet.era.zksync.io', true) ON CONFLICT (name) DO NOTHING",
  "INSERT INTO networks (name, network_id, chain, symbol, coingecko_id, rpc_url, enabled) VALUES ('Scroll', '534352', 'SCROLL', 'ETH', 'ethereum', 'https://rpc.scroll.io', true) ON CONFLICT (name) DO NOTHING",
  "INSERT INTO networks (name, network_id, chain, symbol, coingecko_id, rpc_url, enabled) VALUES ('Linea', '59144', 'LINEA', 'ETH', 'ethereum', 'https://rpc.linea.build', true) ON CONFLICT (name) DO NOTHING",
  // Local account snapshots (progress tracking over time)
  `CREATE TABLE IF NOT EXISTS local_account_snapshots (
    id SERIAL PRIMARY KEY,
    local_account_id INTEGER NOT NULL,
    metric_value REAL NOT NULL DEFAULT 0,
    metric_type TEXT NOT NULL DEFAULT 'followers',
    captured_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  // request_metrics already created above — skip duplicate definition
  // Seed default health rules — use correct column names matching schema
  "CREATE UNIQUE INDEX IF NOT EXISTS health_rules_name_idx ON health_rules(name)",
  "INSERT INTO health_rules (name, description, rule_type, condition, severity, is_active) VALUES ('Missing 2FA', 'Entity does not have 2FA configured', 'entity', '{\"check\":\"missing_2fa\"}', 'warning', true) ON CONFLICT (name) DO NOTHING",
  "INSERT INTO health_rules (name, description, rule_type, condition, severity, is_active) VALUES ('Missing Wallet', 'Entity has no wallet address linked', 'entity', '{\"check\":\"missing_wallet\"}', 'warning', true) ON CONFLICT (name) DO NOTHING",
  "INSERT INTO health_rules (name, description, rule_type, condition, severity, is_active) VALUES ('Inactive 30 Days', 'Entity has not been active for 30+ days', 'entity', '{\"check\":\"inactive_days\",\"threshold\":30}', 'critical', true) ON CONFLICT (name) DO NOTHING",
  "INSERT INTO health_rules (name, description, rule_type, condition, severity, is_active) VALUES ('Missing Email', 'Entity has no email configured', 'entity', '{\"check\":\"missing_email\"}', 'warning', true) ON CONFLICT (name) DO NOTHING",
   // ── Phase 9: built-in wallet tokens ──────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS builtin_wallet_tokens (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    symbol TEXT NOT NULL DEFAULT 'USDT',
    name TEXT NOT NULL DEFAULT 'Tether USD',
    amount REAL NOT NULL DEFAULT 0,
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE UNIQUE INDEX IF NOT EXISTS builtin_wallet_tokens_user_symbol ON builtin_wallet_tokens(user_id, symbol)",
  // ── Phase 7: referrals ──────────────────────────────────────────────────
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS referral_code TEXT",
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS referred_by INTEGER",
  "CREATE UNIQUE INDEX IF NOT EXISTS users_referral_code_idx ON users(referral_code) WHERE referral_code IS NOT NULL",
  `CREATE TABLE IF NOT EXISTS referrals (
    id SERIAL PRIMARY KEY,
    referrer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    referred_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code_used TEXT NOT NULL,
    reward_amount REAL NOT NULL DEFAULT 10,
    reward_paid BOOLEAN NOT NULL DEFAULT FALSE,
    paid_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "ALTER TABLE teams ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active'",
  "ALTER TABLE teams ADD COLUMN IF NOT EXISTS description TEXT",
  "ALTER TABLE teams ADD COLUMN IF NOT EXISTS slug TEXT",
  "ALTER TABLE teams ADD COLUMN IF NOT EXISTS invite_code TEXT",
  "ALTER TABLE team_members ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active'",
  `CREATE TABLE IF NOT EXISTS team_missions (
    id SERIAL PRIMARY KEY,
    team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    target_value INTEGER DEFAULT 100,
    current_value INTEGER DEFAULT 0,
    reward_amount NUMERIC(12,2) DEFAULT 0,
    deadline TIMESTAMP,
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS reward_links (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    url TEXT NOT NULL,
    reward_amount NUMERIC(12,2) DEFAULT 0,
    is_published BOOLEAN NOT NULL DEFAULT false,
    view_duration_seconds INTEGER DEFAULT 10,
    max_completions INTEGER DEFAULT 0,
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS link_completions (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    link_id INTEGER NOT NULL REFERENCES reward_links(id) ON DELETE CASCADE,
    completed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, link_id)
  )`,
  `CREATE TABLE IF NOT EXISTS ad_tasks (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    ad_url TEXT NOT NULL,
    ad_image_url TEXT,
    reward_amount NUMERIC(12,2) DEFAULT 0,
    view_duration_seconds INTEGER DEFAULT 15,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS ad_completions (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ad_task_id INTEGER NOT NULL REFERENCES ad_tasks(id) ON DELETE CASCADE,
    completed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, ad_task_id)
  )`,
  // ── Phase 10: AYZEN Wallet — token balances + internal transfers ──────────
  "ALTER TABLE credits ADD COLUMN IF NOT EXISTS usdt_balance REAL NOT NULL DEFAULT 0",
  "ALTER TABLE credits ADD COLUMN IF NOT EXISTS bdt_balance REAL NOT NULL DEFAULT 0",
  "ALTER TABLE credits ADD COLUMN IF NOT EXISTS xp_balance REAL NOT NULL DEFAULT 0",
  `CREATE TABLE IF NOT EXISTS wallet_transfers (
    id SERIAL PRIMARY KEY,
    from_user_id INTEGER NOT NULL REFERENCES users(id),
    to_user_id INTEGER NOT NULL REFERENCES users(id),
    currency TEXT NOT NULL DEFAULT 'AZN',
    amount REAL NOT NULL,
    note TEXT,
    status TEXT NOT NULL DEFAULT 'completed',
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_wallet_transfers_from ON wallet_transfers(from_user_id)",
  "CREATE INDEX IF NOT EXISTS idx_wallet_transfers_to ON wallet_transfers(to_user_id)",
  // ── Phase 11: AYZEN built-in Mail ─────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS ayzen_mail (
    id SERIAL PRIMARY KEY,
    from_user_id INTEGER NOT NULL REFERENCES users(id),
    to_user_id INTEGER NOT NULL REFERENCES users(id),
    subject TEXT NOT NULL DEFAULT '(no subject)',
    body TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by_sender BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_by_receiver BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_ayzen_mail_to ON ayzen_mail(to_user_id)",
  "CREATE INDEX IF NOT EXISTS idx_ayzen_mail_from ON ayzen_mail(from_user_id)",
  // ── Phase 12: Project types ───────────────────────────────────────────────
  "ALTER TABLE projects ADD COLUMN IF NOT EXISTS project_type TEXT DEFAULT 'protocol'",
  "ALTER TABLE projects ADD COLUMN IF NOT EXISTS exchange_sub_type TEXT DEFAULT 'candydrop'",
  "ALTER TABLE projects ADD COLUMN IF NOT EXISTS account_category TEXT DEFAULT 'both'",
  "ALTER TABLE projects ADD COLUMN IF NOT EXISTS exchange_custom_categories TEXT",
  // ── Phase 13: Email accounts (per-email IMAP/SMTP vault) ──────────────────
  `CREATE TABLE IF NOT EXISTS email_accounts (
    id          SERIAL PRIMARY KEY,
    user_id     INTEGER NOT NULL,
    label       TEXT NOT NULL,
    email_address TEXT NOT NULL,
    protocol    TEXT NOT NULL DEFAULT 'IMAP',
    imap_host   TEXT,
    imap_port   INTEGER DEFAULT 993,
    smtp_host   TEXT,
    smtp_port   INTEGER DEFAULT 587,
    username    TEXT,
    password    TEXT,
    use_ssl     BOOLEAN NOT NULL DEFAULT TRUE,
    is_default  BOOLEAN NOT NULL DEFAULT FALSE,
    notes       TEXT,
    tags        TEXT,
    created_at  TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_email_accounts_user ON email_accounts(user_id)",
  "ALTER TABLE email_accounts ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'custom'",
  "ALTER TABLE email_accounts ADD COLUMN IF NOT EXISTS auth_key TEXT",
  "ALTER TABLE email_accounts ADD COLUMN IF NOT EXISTS session_pooler TEXT",
  `CREATE TABLE IF NOT EXISTS value_history (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    source_type TEXT NOT NULL,
    source_id INTEGER NOT NULL,
    target TEXT NOT NULL DEFAULT 'account',
    label TEXT,
    metric TEXT NOT NULL DEFAULT 'value',
    value REAL NOT NULL,
    buy_value REAL NOT NULL DEFAULT 0,
    note TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_value_history_owner ON value_history(user_id, source_type, source_id, created_at DESC)",
  // ── Follower tracking reuses value_history via metric='follower' ──────────
  "ALTER TABLE value_history ADD COLUMN IF NOT EXISTS metric TEXT NOT NULL DEFAULT 'value'",
  // ── Phase 14: Task admin fields ───────────────────────────────────────────
  "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS difficulty_level TEXT DEFAULT 'medium'",
  "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS estimated_cost REAL DEFAULT 0",
  "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS estimated_profit REAL DEFAULT 0",
  // ── Phase 15: NFT Subscription system ─────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS nft_subscriptions (
    id SERIAL PRIMARY KEY,
    token_id TEXT NOT NULL UNIQUE,
    owner_id INTEGER NOT NULL REFERENCES users(id),
    original_owner_id INTEGER NOT NULL REFERENCES users(id),
    plan TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}',
    expires_at TIMESTAMP NOT NULL,
    is_listed BOOLEAN NOT NULL DEFAULT FALSE,
    list_price REAL,
    transfer_count INTEGER NOT NULL DEFAULT 0,
    is_burned BOOLEAN NOT NULL DEFAULT FALSE,
    minted_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_nft_subscriptions_owner ON nft_subscriptions(owner_id)",
  "CREATE INDEX IF NOT EXISTS idx_nft_subscriptions_listed ON nft_subscriptions(is_listed) WHERE is_listed = TRUE",
  // ── Phase 16: P2P Marketplace ─────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS marketplace_listings (
    id SERIAL PRIMARY KEY,
    seller_id INTEGER NOT NULL REFERENCES users(id),
    listing_type TEXT NOT NULL DEFAULT 'entity',
    item_id INTEGER,
    title TEXT NOT NULL,
    description TEXT,
    price_azn REAL NOT NULL DEFAULT 0,
    metadata JSONB NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'active',
    buyer_id INTEGER REFERENCES users(id),
    sold_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_marketplace_listings_status ON marketplace_listings(status)",
  "CREATE INDEX IF NOT EXISTS idx_marketplace_listings_seller ON marketplace_listings(seller_id)",
  `CREATE TABLE IF NOT EXISTS marketplace_orders (
    id SERIAL PRIMARY KEY,
    listing_id INTEGER NOT NULL REFERENCES marketplace_listings(id),
    buyer_id INTEGER NOT NULL REFERENCES users(id),
    seller_id INTEGER NOT NULL REFERENCES users(id),
    price_azn REAL NOT NULL,
    fee_pct REAL NOT NULL DEFAULT 5,
    fee_azn REAL,
    seller_receives REAL,
    status TEXT NOT NULL DEFAULT 'pending',
    message TEXT,
    admin_note TEXT,
    resolved_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_marketplace_orders_status ON marketplace_orders(status)",
  "CREATE INDEX IF NOT EXISTS idx_marketplace_orders_buyer ON marketplace_orders(buyer_id)",
  "CREATE INDEX IF NOT EXISTS idx_marketplace_orders_seller ON marketplace_orders(seller_id)",
  `CREATE TABLE IF NOT EXISTS marketplace_settings (
    id INTEGER PRIMARY KEY DEFAULT 1,
    fee_pct REAL NOT NULL DEFAULT 5,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  // ── Phase 17: Security / 2FA codes ────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS user_backup_codes (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    code TEXT NOT NULL,
    is_used BOOLEAN NOT NULL DEFAULT FALSE,
    used_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_backup_codes_user ON user_backup_codes(user_id)",
  `CREATE TABLE IF NOT EXISTS user_magic_codes (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    code TEXT NOT NULL UNIQUE,
    label TEXT,
    is_used BOOLEAN NOT NULL DEFAULT FALSE,
    used_at TIMESTAMP,
    expires_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_magic_codes_code ON user_magic_codes(code)",
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_secret TEXT",
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_enabled BOOLEAN NOT NULL DEFAULT FALSE",
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS two_fa_secret TEXT",
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS two_fa_enabled BOOLEAN NOT NULL DEFAULT FALSE",
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS recovery_email TEXT",
  "ALTER TABLE credit_transactions ADD COLUMN IF NOT EXISTS azn_amount REAL DEFAULT 0",
  // ── Phase 18: Daily Check-in ──────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS user_checkins (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    checked_in_date DATE NOT NULL,
    streak_day INTEGER NOT NULL DEFAULT 1,
    xp_earned INTEGER NOT NULL DEFAULT 10,
    azn_earned REAL NOT NULL DEFAULT 0.1,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, checked_in_date)
  )`,
  "CREATE INDEX IF NOT EXISTS idx_checkins_user ON user_checkins(user_id, checked_in_date DESC)",
  // ── Phase 18: Project Watchlist ───────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS user_watchlist (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, project_id)
  )`,
  "CREATE INDEX IF NOT EXISTS idx_watchlist_user ON user_watchlist(user_id)",
  // ── Phase 19: NFT extended columns ────────────────────────────────────────
  "ALTER TABLE nft_subscriptions ADD COLUMN IF NOT EXISTS nft_type TEXT DEFAULT 'subscription'",
  "ALTER TABLE nft_subscriptions ADD COLUMN IF NOT EXISTS image_url TEXT",
  "ALTER TABLE nft_subscriptions ADD COLUMN IF NOT EXISTS nft_category TEXT DEFAULT 'pass'",
  "ALTER TABLE nft_subscriptions ADD COLUMN IF NOT EXISTS badge_name TEXT",
  // ── Phase 19: Marketplace extended columns ────────────────────────────────
  "ALTER TABLE marketplace_listings ADD COLUMN IF NOT EXISTS image_url TEXT",
  "ALTER TABLE marketplace_listings ADD COLUMN IF NOT EXISTS condition TEXT DEFAULT 'good'",
  "ALTER TABLE marketplace_listings ADD COLUMN IF NOT EXISTS tags TEXT",
  // ── Phase 19: Marketplace Activity Log ────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS marketplace_activity_log (
    id SERIAL PRIMARY KEY,
    event_type TEXT NOT NULL,
    actor_id INTEGER,
    actor_username TEXT,
    target_id INTEGER,
    target_type TEXT,
    title TEXT NOT NULL,
    details TEXT,
    amount_azn REAL,
    status TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_mkt_activity_created ON marketplace_activity_log(created_at DESC)",
  "CREATE INDEX IF NOT EXISTS idx_mkt_activity_event ON marketplace_activity_log(event_type)",
  // ── Phase 20: Marketplace listing expiry ──────────────────────────────────
  "ALTER TABLE marketplace_listings ADD COLUMN IF NOT EXISTS listing_expires_at TIMESTAMP",
  // ── Phase 21: Robin API Key Manager ───────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS robin_api_keys (
    id SERIAL PRIMARY KEY,
    provider TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    slot INTEGER NOT NULL DEFAULT 1,
    key_value TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE(provider, slot)
  )`,
  "CREATE INDEX IF NOT EXISTS idx_robin_keys_provider ON robin_api_keys(provider, is_active)",
  // ── Phase 25: Entity per-platform age + worth (vault worth calculator) ────
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS twitter_age TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS twitter_worth TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS discord_followers TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS discord_age TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS discord_worth TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS telegram_age TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS telegram_worth TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS twitter_buy_value TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS discord_buy_value TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS telegram_buy_value TEXT",
  // ── Demo accounts for all roles (idempotent) ───────────────────────────────
  // Demo accounts — SHA-256(password + "ayzen_salt"), pre-computed from hashPassword() in auth.ts.
  // All four accounts use the same hash so a clean DB has all role init buttons working.
  `INSERT INTO users (username, email, password_hash, role, status, email_verified, two_fa_enabled, referral_code)
   SELECT 'demoadmin', 'demoadmin@ayzen.io',
     '32c9156337d663748c1b0122abbcbe288929ea52352250854325d61d786ae292',
     'admin', 'active', true, false, 'AYZN-ADMIN1'
   WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = 'demoadmin@ayzen.io')`,
  `INSERT INTO users (username, email, password_hash, role, status, email_verified, two_fa_enabled, referral_code)
   SELECT 'demodev', 'demodev@ayzen.io',
     '32c9156337d663748c1b0122abbcbe288929ea52352250854325d61d786ae292',
     'dev', 'active', true, false, 'AYZN-DEV001'
   WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = 'demodev@ayzen.io')`,
  `INSERT INTO users (username, email, password_hash, role, status, email_verified, two_fa_enabled, referral_code)
   SELECT 'demomod', 'demomod@ayzen.io',
     '32c9156337d663748c1b0122abbcbe288929ea52352250854325d61d786ae292',
     'moderator', 'active', true, false, 'AYZN-MOD001'
   WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = 'demomod@ayzen.io')`,
  `INSERT INTO users (username, email, password_hash, role, status, email_verified, two_fa_enabled, referral_code)
   SELECT 'demoteam', 'demoteam@ayzen.io',
     '32c9156337d663748c1b0122abbcbe288929ea52352250854325d61d786ae292',
     'teamleader', 'active', true, false, 'AYZN-TL001'
   WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = 'demoteam@ayzen.io')`,
  // ── Phase 22: AZN Market buy/sell order types + payment methods ───────────
  "ALTER TABLE azn_listings ADD COLUMN IF NOT EXISTS order_type TEXT DEFAULT 'sell'",
  "ALTER TABLE azn_listings ADD COLUMN IF NOT EXISTS payment_method TEXT DEFAULT 'binance'",
  "ALTER TABLE azn_listings ADD COLUMN IF NOT EXISTS payment_details TEXT",
  // ── Phase 23: NFT Market dynamic categories ────────────────────────────────
  `CREATE TABLE IF NOT EXISTS nft_market_categories (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    label TEXT NOT NULL,
    color TEXT DEFAULT 'text-primary',
    icon TEXT DEFAULT 'gem',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by INTEGER,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "INSERT INTO nft_market_categories (name, label, color, icon) VALUES ('username', 'Username NFT', 'text-cyan-400', 'user') ON CONFLICT (name) DO NOTHING",
  "INSERT INTO nft_market_categories (name, label, color, icon) VALUES ('lifetime_pass', 'Lifetime Pass', 'text-teal-400', 'infinity') ON CONFLICT (name) DO NOTHING",
  "INSERT INTO nft_market_categories (name, label, color, icon) VALUES ('regular_pass', 'Regular Pass', 'text-violet-400', 'zap') ON CONFLICT (name) DO NOTHING",
  "INSERT INTO nft_market_categories (name, label, color, icon) VALUES ('achievement_pass', 'Achievement Pass', 'text-amber-400', 'award') ON CONFLICT (name) DO NOTHING",
  "ALTER TABLE nft_subscriptions ADD COLUMN IF NOT EXISTS market_payment_method TEXT DEFAULT 'azn'",
  "ALTER TABLE nft_subscriptions ADD COLUMN IF NOT EXISTS market_payment_details TEXT",
  // ── Phase 24: Vault Market extended fields ─────────────────────────────────
  "ALTER TABLE vault_market_listings ADD COLUMN IF NOT EXISTS order_type TEXT DEFAULT 'sell'",
  "ALTER TABLE vault_market_listings ADD COLUMN IF NOT EXISTS account_type TEXT",
  "ALTER TABLE vault_market_listings ADD COLUMN IF NOT EXISTS account_details TEXT",
  "ALTER TABLE vault_market_listings ADD COLUMN IF NOT EXISTS vault_type TEXT DEFAULT 'entity'",
  "ALTER TABLE vault_market_listings ADD COLUMN IF NOT EXISTS price_min REAL",
  "ALTER TABLE vault_market_listings ADD COLUMN IF NOT EXISTS price_max REAL",
  // ── Phase 26: Projects/Vault function pass — project status, ratings, vault activity log ──
  "ALTER TABLE projects ADD COLUMN IF NOT EXISTS project_status TEXT DEFAULT 'active' NOT NULL",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'active' NOT NULL",
  "ALTER TABLE task_submissions ADD COLUMN IF NOT EXISTS project_id INTEGER",
  `UPDATE task_submissions ts SET project_id = t.project_id
     FROM tasks t WHERE t.id = ts.task_id AND ts.project_id IS NULL`,
  "CREATE INDEX IF NOT EXISTS task_submissions_project_idx ON task_submissions (project_id)",
  `CREATE TABLE IF NOT EXISTS project_ratings (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    rating INTEGER NOT NULL,
    comment TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE UNIQUE INDEX IF NOT EXISTS project_ratings_user_project_idx ON project_ratings (user_id, project_id)",
  "CREATE INDEX IF NOT EXISTS project_ratings_project_idx ON project_ratings (project_id)",
  // vault_entry_id intentionally has NO foreign key / cascade — this is an audit
  // log and must outlive the vault entry it describes (e.g. the "deleted" event).
  `CREATE TABLE IF NOT EXISTS vault_activity_log (
    id SERIAL PRIMARY KEY,
    vault_entry_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    action TEXT NOT NULL,
    detail TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS vault_activity_log_entry_idx ON vault_activity_log (vault_entry_id)",
  // ── Phase 27: Marketplace cart / per-platform pricing / favorites / order lifecycle ──
  "ALTER TABLE marketplace_listings ADD COLUMN IF NOT EXISTS is_featured BOOLEAN NOT NULL DEFAULT FALSE",
  "ALTER TABLE marketplace_orders ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMP",
  "ALTER TABLE marketplace_orders ADD COLUMN IF NOT EXISTS dispute_reason TEXT",
  "ALTER TABLE marketplace_orders ADD COLUMN IF NOT EXISTS disputed_at TIMESTAMP",
  `CREATE TABLE IF NOT EXISTS marketplace_favorites (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    listing_id INTEGER NOT NULL REFERENCES marketplace_listings(id) ON DELETE CASCADE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, listing_id)
  )`,
  "CREATE INDEX IF NOT EXISTS idx_mkt_favorites_user ON marketplace_favorites(user_id)",
  `CREATE TABLE IF NOT EXISTS marketplace_listing_platform_pricing (
    id SERIAL PRIMARY KEY,
    listing_id INTEGER NOT NULL REFERENCES marketplace_listings(id) ON DELETE CASCADE,
    platform TEXT NOT NULL,
    price_azn REAL NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE(listing_id, platform)
  )`,
  "CREATE INDEX IF NOT EXISTS idx_mkt_platform_pricing_listing ON marketplace_listing_platform_pricing(listing_id)",
  // ── Phase 28: Marketplace cart ─────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS marketplace_cart_items (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    listing_id INTEGER NOT NULL REFERENCES marketplace_listings(id) ON DELETE CASCADE,
    platform TEXT,
    price_azn REAL NOT NULL,
    added_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, listing_id, platform)
  )`,
  "CREATE INDEX IF NOT EXISTS idx_mkt_cart_user ON marketplace_cart_items(user_id)",
  // ── Phase 29: Marketplace 50-function expansion (reviews/offers/coupons/reports/bundles/alerts) ──
  "ALTER TABLE marketplace_cart_items ADD COLUMN IF NOT EXISTS saved BOOLEAN NOT NULL DEFAULT FALSE",
  "ALTER TABLE marketplace_listings ADD COLUMN IF NOT EXISTS view_count INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE marketplace_orders ADD COLUMN IF NOT EXISTS bundle_id INTEGER",
  `CREATE TABLE IF NOT EXISTS marketplace_reviews (
    id SERIAL PRIMARY KEY,
    order_id INTEGER NOT NULL UNIQUE REFERENCES marketplace_orders(id) ON DELETE CASCADE,
    listing_id INTEGER NOT NULL REFERENCES marketplace_listings(id) ON DELETE CASCADE,
    buyer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    seller_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    rating INTEGER NOT NULL,
    comment TEXT,
    seller_response TEXT,
    seller_response_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_mkt_reviews_seller ON marketplace_reviews(seller_id)",
  "CREATE INDEX IF NOT EXISTS idx_mkt_reviews_buyer ON marketplace_reviews(buyer_id)",
  `CREATE TABLE IF NOT EXISTS marketplace_offers (
    id SERIAL PRIMARY KEY,
    listing_id INTEGER NOT NULL REFERENCES marketplace_listings(id) ON DELETE CASCADE,
    buyer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    seller_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    offer_price_azn REAL NOT NULL,
    counter_price_azn REAL,
    counter_message TEXT,
    message TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_mkt_offers_listing ON marketplace_offers(listing_id)",
  "CREATE INDEX IF NOT EXISTS idx_mkt_offers_buyer ON marketplace_offers(buyer_id)",
  "CREATE INDEX IF NOT EXISTS idx_mkt_offers_seller ON marketplace_offers(seller_id)",
  `CREATE TABLE IF NOT EXISTS marketplace_coupons (
    id SERIAL PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    discount_type TEXT NOT NULL DEFAULT 'percent',
    discount_value REAL NOT NULL,
    max_uses INTEGER,
    used_count INTEGER NOT NULL DEFAULT 0,
    min_purchase_azn REAL NOT NULL DEFAULT 0,
    expires_at TIMESTAMP,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS marketplace_coupon_usage (
    id SERIAL PRIMARY KEY,
    coupon_id INTEGER NOT NULL REFERENCES marketplace_coupons(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    used_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE(coupon_id, user_id)
  )`,
  `CREATE TABLE IF NOT EXISTS marketplace_reports (
    id SERIAL PRIMARY KEY,
    listing_id INTEGER REFERENCES marketplace_listings(id) ON DELETE CASCADE,
    reported_user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reason TEXT NOT NULL,
    details TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    admin_note TEXT,
    resolved_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_mkt_reports_status ON marketplace_reports(status)",
  `CREATE TABLE IF NOT EXISTS marketplace_bundles (
    id SERIAL PRIMARY KEY,
    seller_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    listing_ids INTEGER[] NOT NULL,
    bundle_price_azn REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_mkt_bundles_seller ON marketplace_bundles(seller_id)",
  `CREATE TABLE IF NOT EXISTS marketplace_alerts (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    keyword TEXT,
    listing_type TEXT,
    max_price_azn REAL,
    platform TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_mkt_alerts_user ON marketplace_alerts(user_id)",
  `CREATE TABLE IF NOT EXISTS marketplace_saved_searches (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    filters JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_mkt_saved_searches_user ON marketplace_saved_searches(user_id)",
  // ── Phase 14: Team module extensions (30 new team functions) ──────────────
  "ALTER TABLE teams ADD COLUMN IF NOT EXISTS avatar_url TEXT",
  "ALTER TABLE teams ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'public'",
  "ALTER TABLE team_members ADD COLUMN IF NOT EXISTS note TEXT",
  "ALTER TABLE team_members ADD COLUMN IF NOT EXISTS muted BOOLEAN NOT NULL DEFAULT FALSE",
  "ALTER TABLE team_messages ADD COLUMN IF NOT EXISTS pinned BOOLEAN NOT NULL DEFAULT FALSE",
  "ALTER TABLE team_messages ADD COLUMN IF NOT EXISTS edited_at TIMESTAMP",
  "ALTER TABLE team_missions ADD COLUMN IF NOT EXISTS claimed BOOLEAN NOT NULL DEFAULT FALSE",
  "ALTER TABLE team_missions ADD COLUMN IF NOT EXISTS claimed_by INTEGER",
  "ALTER TABLE team_missions ADD COLUMN IF NOT EXISTS claimed_at TIMESTAMP",
  `CREATE TABLE IF NOT EXISTS team_join_requests (
    id SERIAL PRIMARY KEY,
    team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL,
    message TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE(team_id, user_id)
  )`,
  `CREATE TABLE IF NOT EXISTS team_favorites (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, team_id)
  )`,
  `CREATE TABLE IF NOT EXISTS team_announcements (
    id SERIAL PRIMARY KEY,
    team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  // DEPRECATED (Phase 17 audit fix): kept only so pre-fix rows remain
  // readable — routes/teams.ts no longer INSERTs here. All team-activity
  // events (member_removed, role_changed, mailbox_added,
  // ownership_transferred, member_left, team_join_request_*) now go through
  // logSubjectActivity("team", teamId, ...) into the shared activity_log
  // table (subject_type="team"), same as mission_progress/vault_used
  // already did, per Phase 15's original "no second logging system" intent.
  // GET /teams/:id/activity and /teams/:id/audit-log both read this table
  // merged with activity_log (see fetchMergedTeamActivity in
  // routes/teams.ts) so historical rows still show up. Not yet Drizzle-
  // tracked, matching the rest of the raw-SQL teams_* table cluster this
  // block creates — safe to drop once historical rows are backfilled into
  // activity_log or no longer needed.
  `CREATE TABLE IF NOT EXISTS team_activity_log (
    id SERIAL PRIMARY KEY,
    team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    user_id INTEGER,
    action TEXT NOT NULL,
    meta JSONB,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_team_join_requests_team ON team_join_requests(team_id)",
  "CREATE INDEX IF NOT EXISTS idx_team_favorites_user ON team_favorites(user_id)",
  "CREATE INDEX IF NOT EXISTS idx_team_announcements_team ON team_announcements(team_id)",
  "CREATE INDEX IF NOT EXISTS idx_team_activity_log_team ON team_activity_log(team_id)",

  // ── Phase 13B: team App section — AYZEN-provided team mailbox ────────────
  // Reuses email_accounts/mail_messages (the same IMAP/SMTP + cache tables
  // that power personal Vault Mail) instead of forking a parallel table.
  // team_id nullable: NULL rows stay personal (unchanged behavior); a row
  // with team_id set belongs to that team's shared mailbox — leader manages
  // the IMAP/SMTP config, every active member can read the inbox. See
  // routes/teams.ts's /teams/:id/email-accounts endpoints for access control.
  "ALTER TABLE email_accounts ADD COLUMN IF NOT EXISTS team_id INTEGER REFERENCES teams(id) ON DELETE CASCADE",
  "CREATE INDEX IF NOT EXISTS idx_email_accounts_team_id ON email_accounts(team_id)",

  // ── MCP Agents: modular agent-type/skill/provider system ─────────────────────
  // Providers = the "router" — where a model call actually goes. Ships with
  // groq/openrouter (matching the existing AI Agent — OpenAI/GPT retired as
  // a provider), but new providers (any OpenAI-compatible base_url) can be
  // added from the admin UI without a redeploy. Actual key material lives in
  // robin_api_keys (key-manager.ts); api_key_env is only the env-var fallback
  // when no DB key is configured.
  `CREATE TABLE IF NOT EXISTS ai_providers (
    id SERIAL PRIMARY KEY,
    key TEXT NOT NULL UNIQUE,
    label TEXT NOT NULL,
    base_url TEXT NOT NULL,
    api_key_env TEXT NOT NULL,
    is_custom BOOLEAN NOT NULL DEFAULT TRUE,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  `INSERT INTO ai_providers (key, label, base_url, api_key_env, is_custom, sort_order)
   SELECT * FROM (VALUES
     ('groq', 'Groq', 'https://api.groq.com/openai/v1', 'GROQ_API_KEY', FALSE, 1),
     ('openrouter', 'OpenRouter', 'https://openrouter.ai/api/v1', 'OPENROUTER_API_KEY', FALSE, 2)
   ) AS v(key, label, base_url, api_key_env, is_custom, sort_order)
   WHERE NOT EXISTS (SELECT 1 FROM ai_providers)`,

  // Agent types = the modular MCP agents themselves (Local, Builder, Database,
  // Execute, Blueprint...). Each is bound to a provider+model+prompt and owns
  // a set of skills. New types can be added from the admin UI.
  `CREATE TABLE IF NOT EXISTS mcp_agent_types (
    id SERIAL PRIMARY KEY,
    key TEXT NOT NULL UNIQUE,
    label TEXT NOT NULL,
    icon TEXT NOT NULL DEFAULT 'Bot',
    description TEXT DEFAULT '',
    provider_key TEXT NOT NULL DEFAULT 'groq' REFERENCES ai_providers(key),
    model TEXT NOT NULL DEFAULT 'llama-3.3-70b-versatile',
    system_prompt TEXT NOT NULL DEFAULT '',
    is_custom BOOLEAN NOT NULL DEFAULT TRUE,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  `INSERT INTO mcp_agent_types (key, label, icon, description, model, system_prompt, is_custom, sort_order)
   SELECT * FROM (VALUES
     ('local', 'Local Agent', 'HardDrive', 'Reads/writes repo files on the local filesystem and inspects the project tree', 'llama-3.3-70b-versatile', 'You are the LOCAL agent of AYZEN MCP. You operate on the local repository filesystem: list directories, read files, write files, and roll back changes. Stay scoped to the repo root and never touch node_modules or .git internals directly.', FALSE, 1),
     ('builder', 'Builder Agent', 'Hammer', 'Generates/edits code, typechecks it, and commits verified changes', 'llama-3.3-70b-versatile', 'You are the BUILDER agent of AYZEN MCP. Given a plan, write or modify source files, then run the typecheck skill before committing. Keep changes minimal and consistent with existing code style. Never commit a change that fails typecheck.', FALSE, 2),
     ('database', 'Database Agent', 'Database', 'Runs read queries against the AYZEN database and reports schema/stats', 'llama-3.3-70b-versatile', 'You are the DATABASE agent of AYZEN MCP. Answer questions about platform data using read-only SQL, table listings, and platform stats. Never run destructive queries.', FALSE, 3),
     ('execute', 'Execute Agent', 'Terminal', 'Runs shell commands and reads server/console/error logs', 'llama-3.3-70b-versatile', 'You are the EXECUTE agent of AYZEN MCP. Run shell commands and inspect logs to diagnose or carry out operational tasks. Refuse destructive or irreversible commands.', FALSE, 4),
     ('blueprint', 'Blueprint Agent', 'FileCode2', 'Drafts implementation blueprints/specs before any code is written', 'llama-3.3-70b-versatile', 'You are the BLUEPRINT agent of AYZEN MCP. Turn a feature request into a structured blueprint: goal, affected files, data model changes, API endpoints, and a numbered step plan. Do not write implementation code — only the plan.', FALSE, 5)
   ) AS v(key, label, icon, description, model, system_prompt, is_custom, sort_order)
   WHERE NOT EXISTS (SELECT 1 FROM mcp_agent_types)`,
  // OpenAI/GPT retired as a provider — repoint any agent types still using it to Groq,
  // then it's safe to drop the openai row from ai_providers (FK-referenced above).
  "UPDATE mcp_agent_types SET provider_key='groq', model='llama-3.3-70b-versatile' WHERE provider_key='openai'",
  "DELETE FROM ai_providers WHERE key='openai' AND is_custom=FALSE",

  // Skills = individual tools an agent type can use. handler_kind selects the
  // implementation: a built-in ("native") key handled in code, or a no-code
  // "http_webhook" that lets an admin bolt on a new skill by URL alone.
  `CREATE TABLE IF NOT EXISTS mcp_skills (
    id SERIAL PRIMARY KEY,
    key TEXT NOT NULL,
    agent_type_key TEXT NOT NULL REFERENCES mcp_agent_types(key) ON DELETE CASCADE,
    label TEXT NOT NULL,
    description TEXT DEFAULT '',
    icon TEXT NOT NULL DEFAULT 'Puzzle',
    handler_kind TEXT NOT NULL DEFAULT 'native',
    handler_config TEXT DEFAULT '{}',
    is_custom BOOLEAN NOT NULL DEFAULT TRUE,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE(agent_type_key, key)
  )`,
  `INSERT INTO mcp_skills (key, agent_type_key, label, description, icon, handler_kind, is_custom, sort_order)
   SELECT * FROM (VALUES
     ('list_files',      'local',      'List Files',        'List files and folders in a repository directory',              'FolderTree', 'native', FALSE, 1),
     ('read_file',       'local',      'Read File',          'Read the contents of a source file',                             'FileText',   'native', FALSE, 2),
     ('write_file',      'local',      'Write File',         'Create or overwrite a file (auto-backed up)',                    'FileText',   'native', FALSE, 3),
     ('rollback_file',   'local',      'Rollback File',      'Restore a file to its pre-write version',                        'RotateCcw',  'native', FALSE, 4),

     ('write_file',      'builder',    'Write File',         'Create or overwrite a file (auto-backed up)',                    'FileText',   'native', FALSE, 1),
     ('run_typecheck',   'builder',    'Typecheck',          'Run the project-wide TypeScript typecheck',                      'ShieldCheck','native', FALSE, 2),
     ('git_commit',      'builder',    'Git Commit',         'Stage and commit verified changes',                              'GitCommit',  'native', FALSE, 3),
     ('rollback_file',   'builder',    'Rollback File',      'Restore a file to its pre-write version',                        'RotateCcw',  'native', FALSE, 4),

     ('execute_sql',     'database',   'Execute SQL',        'Run a read-only SQL query (destructive queries blocked)',       'Database',   'native', FALSE, 1),
     ('list_tables',     'database',   'List Tables',        'List all database tables with column counts',                   'Layers',     'native', FALSE, 2),
     ('get_platform_stats','database', 'Platform Stats',     'Users, projects, tasks, revenue snapshot',                       'Sparkles',   'native', FALSE, 3),

     ('execute_shell',   'execute',    'Execute Shell',      'Run a shell command in the server environment',                  'Terminal',   'native', FALSE, 1),
     ('query_logs',      'execute',    'Request Logs',       'Query recent request metrics',                                   'Server',     'native', FALSE, 2),
     ('query_error_logs','execute',    'Error Logs',         'Query the persistent error_logs table',                          'AlertTriangle','native', FALSE, 3),
     ('query_workflow_logs','execute','Workflow Logs',       'Read live workflow / startup log-bus entries',                   'Layers',     'native', FALSE, 4),

     ('draft_blueprint', 'blueprint',  'Draft Blueprint',    'Produce a structured implementation plan from a feature request','FileCode2', 'native', FALSE, 1),
     ('read_file',       'blueprint',  'Read File',          'Read existing code to ground the blueprint in reality',          'FileText',   'native', FALSE, 2),
     ('list_files',      'blueprint',  'List Files',         'Survey the repo tree before drafting',                           'FolderTree', 'native', FALSE, 3)
   ) AS v(key, agent_type_key, label, description, icon, handler_kind, is_custom, sort_order)
   WHERE NOT EXISTS (SELECT 1 FROM mcp_skills)`,

  // Let roster agents (ai_agents, used by cascade/multi-agent mode) optionally
  // bind to one of the modular MCP agent types above and carry their own
  // explicit skill selection instead of the global tools_enabled toggle set.
  "ALTER TABLE ai_agents ADD COLUMN IF NOT EXISTS agent_type TEXT",
  "ALTER TABLE ai_agents ADD COLUMN IF NOT EXISTS skills TEXT DEFAULT '[]'",

  // Blueprints drafted by the Blueprint agent, handed off to Builder/Local.
  `CREATE TABLE IF NOT EXISTS mcp_blueprints (
    id SERIAL PRIMARY KEY,
    session_id TEXT NOT NULL DEFAULT 'default',
    title TEXT NOT NULL,
    goal TEXT NOT NULL,
    affected_files TEXT DEFAULT '[]',
    steps TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'draft',
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_mcp_blueprints_session ON mcp_blueprints(session_id, created_at DESC)",

  // Chat history for the modular MCP agent console (separate from the legacy
  // single-agent ai_agent_messages so the two systems don't collide).
  `CREATE TABLE IF NOT EXISTS mcp_agent_messages (
    id SERIAL PRIMARY KEY,
    session_id TEXT NOT NULL DEFAULT 'default',
    agent_type_key TEXT,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    tool_name TEXT,
    tool_input TEXT,
    tool_output TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_mcp_agent_msgs_session ON mcp_agent_messages(session_id, created_at DESC)",

  // Configurable "Dev" sidebar (dev-nav.ts routes) — table was missing from
  // migrations entirely, causing GET /admin/dev-nav to 500 on a fresh DB.
  `CREATE TABLE IF NOT EXISTS dev_nav_items (
    id SERIAL PRIMARY KEY,
    parent_id INTEGER,
    level INTEGER NOT NULL DEFAULT 1,
    label TEXT NOT NULL,
    icon TEXT NOT NULL DEFAULT 'Circle',
    href TEXT,
    enabled BOOLEAN NOT NULL DEFAULT true,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_seed BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,

  // Extends dev_nav_items to back every role's sidebar (not just Dev): adds
  // nav_type ('dev'|'user'|'admin'|'moderator'|'team_leader', defaults to
  // 'dev' so existing rows keep working untouched) and plugin_slug (mirrors
  // the old hardcoded nav arrays' plugin-gating).
  "ALTER TABLE dev_nav_items ADD COLUMN IF NOT EXISTS nav_type TEXT NOT NULL DEFAULT 'dev'",
  "ALTER TABLE dev_nav_items ADD COLUMN IF NOT EXISTS plugin_slug TEXT",
  "CREATE INDEX IF NOT EXISTS idx_dev_nav_items_nav_type ON dev_nav_items(nav_type)",

  // Real-money Polymarket trade log (routes/polymarket.ts). Local audit trail
  // only — Polymarket's CLOB is the source of truth for order/fill state.
  `CREATE TABLE IF NOT EXISTS polymarket_trades (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    wallet_id INTEGER NOT NULL,
    market_id TEXT NOT NULL,
    market_question TEXT,
    token_id TEXT NOT NULL,
    outcome TEXT NOT NULL,
    side TEXT NOT NULL DEFAULT 'BUY',
    price REAL NOT NULL,
    size_usdc REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'submitted',
    clob_order_id TEXT,
    error_message TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_polymarket_trades_user ON polymarket_trades(user_id)",

  // Admin wallet — collects marketplace fees + subscription revenue + account/OTP
  // sale proceeds into one auditable ledger (services/admin-wallet.ts).
  `CREATE TABLE IF NOT EXISTS admin_wallet_ledger (
    id SERIAL PRIMARY KEY,
    source TEXT NOT NULL,
    amount REAL NOT NULL,
    currency TEXT NOT NULL DEFAULT 'AZN',
    ref_id TEXT,
    user_id INTEGER,
    note TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_admin_wallet_source ON admin_wallet_ledger(source)",
  // Marks a marketplace_transactions row's fee as already swept into the admin
  // wallet, so the sweep (services/admin-wallet.ts sweepMarketplaceFees) never
  // double-credits the same trade across every marketplace type (vault, azn,
  // bundles, cart, game, nft, offers) without needing to edit each of those
  // route files individually.
  "ALTER TABLE marketplace_transactions ADD COLUMN IF NOT EXISTS admin_credited BOOLEAN NOT NULL DEFAULT FALSE",
  "CREATE INDEX IF NOT EXISTS idx_mktx_admin_credited ON marketplace_transactions(admin_credited)",

  // Marks a vault_market_listings row as AYZEN-owned inventory (Gmail/Twitter/
  // Discord/GitHub/Facebook/WhatsApp/Telegram/Outlook accounts + OTP numbers
  // sold directly by the platform) rather than a peer-to-peer user listing.
  // Powers the "Account Store" section of the renamed P2P Market page.
  "ALTER TABLE vault_market_listings ADD COLUMN IF NOT EXISTS is_official BOOLEAN NOT NULL DEFAULT FALSE",
  "CREATE INDEX IF NOT EXISTS idx_vault_market_official ON vault_market_listings(is_official)",

  // USDT/BDT P2P listings — a separate table from azn_listings (rather than
  // reusing it with a currency filter) so the AZN market's existing queries
  // never need to change and can't accidentally pick up USDT rows.
  `CREATE TABLE IF NOT EXISTS usdt_listings (
    id SERIAL PRIMARY KEY,
    seller_id INTEGER NOT NULL REFERENCES users(id),
    amount REAL NOT NULL,
    price_per_unit REAL NOT NULL,
    total_price REAL NOT NULL,
    currency TEXT NOT NULL DEFAULT 'USDT',
    settle_currency TEXT NOT NULL DEFAULT 'BDT',
    min_buy REAL DEFAULT 0,
    order_type TEXT DEFAULT 'sell',
    payment_method TEXT DEFAULT 'bkash',
    payment_details TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    buyer_id INTEGER,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    sold_at TIMESTAMP
  )`,
  "CREATE INDEX IF NOT EXISTS idx_usdt_listings_status ON usdt_listings(status)",
  // ── Per-market admin config (Vault Market / Game Market fee % + enable switch) ──
  // Backs lib/market-config.ts — replaces the hardcoded `const FEE_PCT = 5`
  // that used to live at the top of marketplace-vault.ts / marketplace-game.ts.
  `CREATE TABLE IF NOT EXISTS marketplace_market_configs (
    id SERIAL PRIMARY KEY,
    market_type TEXT NOT NULL UNIQUE,
    fee_pct REAL NOT NULL DEFAULT 5,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,

  // ── Project photo/banner upload (stored as data-URL text — no object
  // storage configured for this app, so uploads are base64-encoded client
  // side and saved straight into these text columns, same as thumbnail_url) ──
  "ALTER TABLE projects ADD COLUMN IF NOT EXISTS banner_url TEXT",

  // ── Structured tutorial step-builder (replaces/augments the old freeform
  // tutorial_notes blob). JSON array of {title, description, link}. ──
  "ALTER TABLE projects ADD COLUMN IF NOT EXISTS tutorial_steps TEXT",

  // ── Vault entity rank/badge system: 0-10 score → 5-tier rank (Warrior /
  // Elite / Master / Grandmaster / Mythic), computed client+server side from
  // this score. Applies to both vault_entries ("entity" vault) and
  // local_accounts ("local" vault) so every entity type gets a badge. ──
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS score INTEGER NOT NULL DEFAULT 5",
  "ALTER TABLE local_accounts ADD COLUMN IF NOT EXISTS score INTEGER NOT NULL DEFAULT 5",
  "ALTER TABLE local_accounts ADD COLUMN IF NOT EXISTS seller_name TEXT",
  "ALTER TABLE local_accounts ADD COLUMN IF NOT EXISTS seller_connection TEXT",
  "ALTER TABLE local_accounts ADD COLUMN IF NOT EXISTS seller_platform TEXT",
  "ALTER TABLE local_accounts ADD COLUMN IF NOT EXISTS seller_price REAL",
  "ALTER TABLE local_accounts ADD COLUMN IF NOT EXISTS seller_date TIMESTAMP",
  "ALTER TABLE local_accounts ADD COLUMN IF NOT EXISTS seller_social TEXT",
  "ALTER TABLE local_accounts ADD COLUMN IF NOT EXISTS seller_phone TEXT",

  // ── Account tab restructure (Main/Info/Recovery/Wallet sub-tabs) + Drive
  // wallet + follower tracking. See config/fields/entity-create.ts. ────────
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS username TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS account_password TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS email_2fa TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS email_backup_code TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS recovery_2fa TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS recovery_backup_code TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMP",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS buy_date TIMESTAMP",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS create_date TIMESTAMP",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS followers INTEGER NOT NULL DEFAULT 0",
  // Drive wallet — fixed, set-once record (immutable once set)
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS drive_wallet_label TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS drive_wallet_address TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS drive_wallet_note TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS drive_wallet_set_at TIMESTAMP",

  // ── Vault Mail Hub hierarchy: persistent mail storage (30-day retention) ──
  // Emails synced via IMAP are cached here so the Mail Hub's per-entity
  // Overview/Email tabs and individual message pages don't need a live IMAP
  // round-trip on every click. Rows older than 30 days are purged by
  // purgeOldMail() below.
  `CREATE TABLE IF NOT EXISTS mail_messages (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    email_account_id INTEGER NOT NULL REFERENCES email_accounts(id) ON DELETE CASCADE,
    source_category TEXT NOT NULL DEFAULT 'other',
    source_id TEXT,
    uid INTEGER NOT NULL,
    seqno INTEGER,
    from_addr TEXT,
    to_addr TEXT,
    subject TEXT,
    body_text TEXT,
    message_date TIMESTAMP,
    fetched_at TIMESTAMP NOT NULL DEFAULT NOW(),
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE(email_account_id, uid)
  )`,
  "CREATE INDEX IF NOT EXISTS idx_mail_messages_account ON mail_messages(email_account_id, message_date DESC)",
  "CREATE INDEX IF NOT EXISTS idx_mail_messages_user_cat ON mail_messages(user_id, source_category, source_id)",
  "CREATE INDEX IF NOT EXISTS idx_mail_messages_created ON mail_messages(created_at)",

  // ── Mail Hub full-text search — indexes subject + sender only. body_text is
  // encrypted (see lib/vault-crypto.ts) and deliberately left out of the
  // search index: a plaintext search copy of email bodies would defeat the
  // point of encrypting them (OTP codes, personal info, etc. often sit right
  // in the body). Search-by-subject/sender covers the common "find that
  // email from X" case without that tradeoff.
  "ALTER TABLE mail_messages ADD COLUMN IF NOT EXISTS search_vector tsvector",
  `CREATE OR REPLACE FUNCTION mail_messages_search_vector_update() RETURNS trigger AS $$
   BEGIN
     NEW.search_vector := to_tsvector('english', coalesce(NEW.subject,'') || ' ' || coalesce(NEW.from_addr,''));
     RETURN NEW;
   END;
   $$ LANGUAGE plpgsql`,
  "DROP TRIGGER IF EXISTS trg_mail_messages_search_vector ON mail_messages",
  `CREATE TRIGGER trg_mail_messages_search_vector BEFORE INSERT OR UPDATE ON mail_messages
   FOR EACH ROW EXECUTE FUNCTION mail_messages_search_vector_update()`,
  "CREATE INDEX IF NOT EXISTS idx_mail_messages_search_vector ON mail_messages USING GIN(search_vector)",
  // Backfill existing rows once (trigger only covers future inserts/updates)
  "UPDATE mail_messages SET search_vector = to_tsvector('english', coalesce(subject,'') || ' ' || coalesce(from_addr,'')) WHERE search_vector IS NULL",

  // ── Vault Tags + Custom Labels + Grouping ──────────────────────────────────
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS tags TEXT",

  // ── Vault Health Monitor + Alert System ────────────────────────────────────
  // Tracks when the health-rules engine last flagged this entry, so the
  // periodic checker doesn't re-notify for the same unresolved issue every run.
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS last_health_alert_at TIMESTAMP",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS last_health_flags TEXT",

  // ── Uptime bot: self-ping keepalive + public status page ────────────────
  `CREATE TABLE IF NOT EXISTS uptime_pings (
    id SERIAL PRIMARY KEY,
    target TEXT NOT NULL DEFAULT 'self',
    is_up BOOLEAN NOT NULL,
    status_code INTEGER,
    latency_ms REAL,
    error_message TEXT,
    checked_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_uptime_pings_checked_at ON uptime_pings(checked_at DESC)",
  "CREATE INDEX IF NOT EXISTS idx_uptime_pings_target ON uptime_pings(target, checked_at DESC)",

  // ── Phase 3: Project ↔ Entity Enrollment Bridge ─────────────────────────
  // Enrollment-level account snapshot (Main/Info/Recovery fields), captured
  // at enroll time and scoped to the project — independent of the entity's
  // own vault_entries row. Nullable, no backfill for existing rows.
  "ALTER TABLE project_enrollments ADD COLUMN IF NOT EXISTS account_data TEXT",

  // ── Vault Entity Sharing/Transfer — access to a local/entity/kyc/game
  // vault item can be granted to another user WITHOUT changing ownership.
  // owner_id never changes; the row's original user_id in its own table
  // stays the source of truth for ownership. Turning is_active off simply
  // removes the recipient's access — it does not delete or move anything.
  // See routes/vault-shares.ts.
  `CREATE TABLE IF NOT EXISTS vault_shares (
    id SERIAL PRIMARY KEY,
    entity_type TEXT NOT NULL,
    entity_id INTEGER NOT NULL,
    owner_id INTEGER NOT NULL,
    shared_with_user_id INTEGER NOT NULL,
    permission TEXT NOT NULL DEFAULT 'view',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    revoked_at TIMESTAMP
  )`,
  "CREATE UNIQUE INDEX IF NOT EXISTS vault_shares_unique ON vault_shares(entity_type, entity_id, shared_with_user_id)",
  "CREATE INDEX IF NOT EXISTS idx_vault_shares_owner ON vault_shares(owner_id, entity_type)",
  "CREATE INDEX IF NOT EXISTS idx_vault_shares_recipient ON vault_shares(shared_with_user_id, is_active)",

  // ── Per-field share permissions — lets an owner share only specific fields
  // of an entity (each field individually 'view' or 'edit') instead of the
  // whole row. NULL/empty = unchanged legacy behavior (whole-entity access
  // governed by vault_shares.permission). JSON object: { [column]: 'view'|'edit' }.
  // See routes/vault-shares.ts.
  "ALTER TABLE vault_shares ADD COLUMN IF NOT EXISTS field_permissions TEXT",

  // ── Login pattern log + anomalous-IP step-up MFA — routes/auth.ts,
  // routes/passkey.ts, lib/login-security.ts.
  // login_history: append-only record of every login attempt (success,
  // failed, or pending a step-up challenge), used both as an audit trail
  // and as the baseline "have we seen this IP succeed before" check.
  `CREATE TABLE IF NOT EXISTS login_history (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    ip TEXT NOT NULL,
    user_agent TEXT,
    status TEXT NOT NULL DEFAULT 'success',
    anomalous BOOLEAN NOT NULL DEFAULT FALSE,
    method TEXT NOT NULL DEFAULT 'password',
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS idx_login_history_user ON login_history(user_id, created_at DESC)",
  "CREATE INDEX IF NOT EXISTS idx_login_history_user_status ON login_history(user_id, status)",

  // login_challenges: an open step-up session created when a login is from
  // an unrecognized IP. required_methods lists every factor this account
  // has configured (email code always included; TOTP/backup code/passkey
  // only if set up) — every one of them must land in completed_methods
  // before a session token is issued.
  `CREATE TABLE IF NOT EXISTS login_challenges (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    token TEXT NOT NULL UNIQUE,
    ip TEXT NOT NULL,
    user_agent TEXT,
    required_methods TEXT NOT NULL,
    completed_methods TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'pending',
    attempts INTEGER NOT NULL DEFAULT 0,
    login_history_id INTEGER,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMP NOT NULL
  )`,
  "CREATE INDEX IF NOT EXISTS idx_login_challenges_token ON login_challenges(token)",
  "CREATE INDEX IF NOT EXISTS idx_login_challenges_user ON login_challenges(user_id, status)",

  // ── AYZEN account sessions ("Google-style" device list) — lib/sessions.ts,
  // routes/auth.ts, artifacts/ayzen/src/pages/user/security.tsx.
  // One row per issued login token. Mail/Vault/Finance/Marketplace already
  // share a single login token as one SPA, so this is what actually makes
  // that a *manageable* single sign-on session — the account owner can see
  // every device currently signed in and revoke one (or all-but-this-one)
  // without changing their password, the same way Google's "Manage your
  // devices" page works. `jti` is embedded in the JWT as the `sid` claim.
  `CREATE TABLE IF NOT EXISTS user_sessions (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    jti TEXT NOT NULL,
    device_label TEXT NOT NULL DEFAULT 'Unknown device',
    ip TEXT,
    user_agent TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    last_seen_at TIMESTAMP NOT NULL DEFAULT NOW(),
    revoked_at TIMESTAMP,
    expires_at TIMESTAMP NOT NULL
  )`,
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_user_sessions_jti ON user_sessions(jti)",
  "CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions(user_id, revoked_at, last_seen_at DESC)",

  // WebAuthn/FIDO2 credentials used by account sign-in and Vault re-auth.
  // Keep this in the startup schema list as well as migrations/011_passkeys.sql
  // so imported workspaces and fresh Replit databases get the table reliably.
  `CREATE TABLE IF NOT EXISTS passkey_credentials (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    credential_id TEXT NOT NULL,
    public_key TEXT NOT NULL,
    counter INTEGER NOT NULL DEFAULT 0,
    device_type TEXT NOT NULL DEFAULT 'singleDevice',
    backed_up BOOLEAN NOT NULL DEFAULT FALSE,
    transports TEXT,
    name TEXT NOT NULL DEFAULT 'Passkey',
    last_used_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS passkey_credentials_user_id_idx ON passkey_credentials(user_id)",
  "CREATE UNIQUE INDEX IF NOT EXISTS passkey_credentials_credential_id_idx ON passkey_credentials(credential_id)",

  // ── Vault Entity Relationship Linking — airdrop farming main + alt accounts
  // live as separate vault_entries rows with no structural connection. This
  // table lets a user mark "this is an alt of X" / "shares wallet with Y".
  // Directional (entity_id -> linked_entity_id); the UI resolves both
  // directions so the link shows on either entity's detail page.
  // See routes/vault-entity-links.ts.
  `CREATE TABLE IF NOT EXISTS vault_entity_links (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    entity_id INTEGER NOT NULL,
    linked_entity_id INTEGER NOT NULL,
    relation_type TEXT NOT NULL,
    note TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE UNIQUE INDEX IF NOT EXISTS vault_entity_links_unique ON vault_entity_links(entity_id, linked_entity_id, relation_type)",
  "CREATE INDEX IF NOT EXISTS idx_vault_entity_links_entity ON vault_entity_links(entity_id)",
  "CREATE INDEX IF NOT EXISTS idx_vault_entity_links_linked ON vault_entity_links(linked_entity_id)",
  "CREATE INDEX IF NOT EXISTS idx_vault_entity_links_user ON vault_entity_links(user_id)",

  // ── Field-level encryption at rest — KMS-style envelope encryption for
  // lib/vault-crypto.ts. encryption_keys holds wrapped (never plaintext) data
  // -encryption keys, one active per namespace; encryption_version on each
  // sensitive table stamps which key version encrypted that row's columns,
  // so scripts/src/reencrypt-vault.ts knows what still needs migrating after
  // a rotation. See lib/vault-crypto.ts for the full design note.
  `CREATE TABLE IF NOT EXISTS encryption_keys (
    id SERIAL PRIMARY KEY,
    namespace TEXT NOT NULL,
    version INTEGER NOT NULL,
    wrapped_dek TEXT NOT NULL,
    active BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE(namespace, version)
  )`,
  "CREATE INDEX IF NOT EXISTS idx_encryption_keys_namespace_active ON encryption_keys(namespace, active)",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS encryption_version INTEGER",
  "ALTER TABLE kyc_entries ADD COLUMN IF NOT EXISTS encryption_version INTEGER",
  "ALTER TABLE local_accounts ADD COLUMN IF NOT EXISTS encryption_version INTEGER",
  "ALTER TABLE game_entries ADD COLUMN IF NOT EXISTS encryption_version INTEGER",
  "ALTER TABLE other_two_factor_codes ADD COLUMN IF NOT EXISTS encryption_version INTEGER",
  "ALTER TABLE email_accounts ADD COLUMN IF NOT EXISTS encryption_version INTEGER",
  "ALTER TABLE mail_messages ADD COLUMN IF NOT EXISTS encryption_version INTEGER",

  // Phase 5 — Vault Security: PINs & Session. One row per user; both PIN
  // columns hashed (bcrypt, see lib/password.ts) and independent of each
  // other. See lib/db/src/schema/vault-security.ts and routes/vault-security.ts.
  "CREATE TABLE IF NOT EXISTS vault_security (id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL UNIQUE, vault_pin_hash TEXT, entity_pin_hash TEXT, updated_at TIMESTAMP NOT NULL DEFAULT NOW())",
  // Vault's own TOTP 2FA — separate from users.two_fa_secret (account login
  // 2FA). Set up on /vault/security; routes/vault-reauth.ts checks these
  // columns (not the account's) for the Vault re-auth gate's password+2FA
  // fallback. See schema/vault-security.ts for the full rationale.
  "ALTER TABLE vault_security ADD COLUMN IF NOT EXISTS vault_two_fa_secret TEXT",
  "ALTER TABLE vault_security ADD COLUMN IF NOT EXISTS vault_two_fa_enabled BOOLEAN NOT NULL DEFAULT FALSE",
  `INSERT INTO vault_security (user_id, vault_pin_hash, entity_pin_hash, auth_step_policy)
   SELECT id, 'c64f825eaa96a531bfecb01fca6ab068e7ce51053b9ff36678e6d5c6f29f376a',
          'c64f825eaa96a531bfecb01fca6ab068e7ce51053b9ff36678e6d5c6f29f376a', 'any'
   FROM users
   WHERE email IN ('demoadmin@ayzen.io', 'demodev@ayzen.io', 'demomod@ayzen.io', 'demoteam@ayzen.io', 'demo@ayzen.io')
   ON CONFLICT (user_id) DO UPDATE SET
     vault_pin_hash = COALESCE(vault_security.vault_pin_hash, EXCLUDED.vault_pin_hash),
     entity_pin_hash = COALESCE(vault_security.entity_pin_hash, EXCLUDED.entity_pin_hash)`,
  // ── Phase 30 (Vault/Project/Team Overhaul roadmap doc, Phase 4): generic
  // activity_log — subject_type/subject_id keyed so Phase 15 (team activity
  // log) can reuse this same table instead of a second bespoke one. Powers
  // per-entity project-enrollment history (enrolled/left/reward events). ──
  `CREATE TABLE IF NOT EXISTS activity_log (
    id SERIAL PRIMARY KEY,
    subject_type TEXT NOT NULL,
    subject_id INTEGER NOT NULL,
    action TEXT NOT NULL,
    actor_user_id INTEGER,
    amount REAL,
    meta TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS activity_log_subject_idx ON activity_log (subject_type, subject_id)",
  // Phase 31 (Vault/Project/Team Overhaul roadmap doc, Phase 7A): project
  // badges/tags. JSON-stringified array of strings, same storage convention
  // as tutorial_steps. Editable in admin, rendered on card/detail/compare
  // in Phase 7B.
  "ALTER TABLE projects ADD COLUMN IF NOT EXISTS badges TEXT",
  // Phase 16 (Vault/Project/Team Overhaul roadmap doc): per-platform field
  // parity with the Account tab — notes + last-login/buy-date/create-date
  // group for Twitter/Discord/Telegram, plus the missing telegram_followers.
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS telegram_followers TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS twitter_last_login_at TIMESTAMP",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS twitter_buy_date TIMESTAMP",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS twitter_create_date TIMESTAMP",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS twitter_notes TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS discord_last_login_at TIMESTAMP",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS discord_buy_date TIMESTAMP",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS discord_create_date TIMESTAMP",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS discord_notes TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS telegram_last_login_at TIMESTAMP",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS telegram_buy_date TIMESTAMP",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS telegram_create_date TIMESTAMP",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS telegram_notes TEXT",
  // Entity/Local/KYC ban feature: per-platform ban flags on vault_entries
  // (twitter/discord/telegram — "other" platform accounts carry their own
  // `banned` boolean inside the other_accounts JSON blob, no column needed),
  // plus a status column on local_accounts/kyc_entries so those two entity
  // types can be banned/unbanned the same way vault_entries.status already
  // supports (see routes/vault.ts PATCH /vault/:id).
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS twitter_banned BOOLEAN NOT NULL DEFAULT FALSE",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS discord_banned BOOLEAN NOT NULL DEFAULT FALSE",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS telegram_banned BOOLEAN NOT NULL DEFAULT FALSE",
  "ALTER TABLE local_accounts ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active'",
  // vault_entry_id links a local account to the vault entity that "owns" it —
  // set when the user imports a local entity's credentials into a vault entity
  // platform slot (Twitter / Discord / Telegram). Nullable: unlinked accounts
  // are "free" and can be imported into a new entity.
  "ALTER TABLE local_accounts ADD COLUMN IF NOT EXISTS vault_entry_id INTEGER",
  "ALTER TABLE kyc_entries ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active'",
  // KYC extended fields — Account tab Main/Info/Recovery parity with vault entity
  "ALTER TABLE kyc_entries ADD COLUMN IF NOT EXISTS account_2fa TEXT",
  "ALTER TABLE kyc_entries ADD COLUMN IF NOT EXISTS account_backup_code TEXT",
  "ALTER TABLE kyc_entries ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMP",
  "ALTER TABLE kyc_entries ADD COLUMN IF NOT EXISTS account_create_date TIMESTAMP",
  "ALTER TABLE kyc_entries ADD COLUMN IF NOT EXISTS account_buy_date TIMESTAMP",
  "ALTER TABLE kyc_entries ADD COLUMN IF NOT EXISTS account_buy_price REAL DEFAULT 0",
  "ALTER TABLE kyc_entries ADD COLUMN IF NOT EXISTS account_worth REAL DEFAULT 0",
  "ALTER TABLE kyc_entries ADD COLUMN IF NOT EXISTS followers TEXT",
  "ALTER TABLE kyc_entries ADD COLUMN IF NOT EXISTS email_recovery TEXT",
  "ALTER TABLE kyc_entries ADD COLUMN IF NOT EXISTS email_recovery_password TEXT",
  "ALTER TABLE kyc_entries ADD COLUMN IF NOT EXISTS recovery_2fa TEXT",
  "ALTER TABLE kyc_entries ADD COLUMN IF NOT EXISTS recovery_backup_code TEXT",
  // Exchange API integration — encrypted key pair stored on KYC entries for real-time balance sync
  "ALTER TABLE kyc_entries ADD COLUMN IF NOT EXISTS exchange_api_key TEXT",
  "ALTER TABLE kyc_entries ADD COLUMN IF NOT EXISTS exchange_api_secret TEXT",
  // New credential fields — account-level 2FA/backup + per-platform email2fa/backup/recovery
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS account_2fa TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS account_backup_code TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS twitter_account_backup_code TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS twitter_email_2fa TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS twitter_email_backup_code TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS twitter_recovery_2fa TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS twitter_recovery_backup_code TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS discord_account_backup_code TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS discord_email_2fa TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS discord_email_backup_code TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS discord_recovery_2fa TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS discord_recovery_backup_code TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS telegram_account_backup_code TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS telegram_email_2fa TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS telegram_email_backup_code TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS telegram_recovery_2fa TEXT",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS telegram_recovery_backup_code TEXT",
  // Entity ↔ Local bridge: local_accounts rows that get auto-created from a
  // vault entity's platform tab (Twitter/Discord/Telegram) at entity
  // create/edit time carry origin='entity' instead of the default
  // 'standalone' (accounts a user creates directly from the Local tab). Lets
  // the UI show an "Auto — From Entity" badge to distinguish the two. See
  // autoCreateLocalAccountsForEntity in routes/vault.ts.
  "ALTER TABLE local_accounts ADD COLUMN IF NOT EXISTS origin TEXT NOT NULL DEFAULT 'standalone'",
  // KYC restructure — "Data Entity" hierarchy.
  // ─────────────────────────────────────────────────────────────────────
  // kyc_data_entities holds ONLY the identity/KYC-document fields that used
  // to live directly on kyc_entries (NID number, name, father's name,
  // birthdate, ID photos). No account credentials here — account_password
  // etc. stay on kyc_entries. A data entity is "used" when some kyc_entries
  // row points at it via data_entity_id, "unused" otherwise — same free/used
  // pattern as local_accounts.vault_entry_id. See routes/kyc-data-entities.ts
  // and config/fields/kyc-data-create.ts on the frontend.
  "CREATE TABLE IF NOT EXISTS kyc_data_entities (id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL, nid_number TEXT, name TEXT, father_name TEXT, birth_date TIMESTAMP, photo1_url TEXT, photo2_url TEXT, notes TEXT, created_at TIMESTAMP NOT NULL DEFAULT NOW(), updated_at TIMESTAMP NOT NULL DEFAULT NOW())",
  // data_entity_id links a kyc_entries row to the data entity that supplies
  // its KYC/identity details. Nullable: a KYC entity created before this
  // migration (or not yet linked) keeps working off its own legacy columns
  // below until re-linked.
  "ALTER TABLE kyc_entries ADD COLUMN IF NOT EXISTS data_entity_id INTEGER",
  // Vault ↔ Data Entity bridge — a vault_entries row (e.g. an Exchange
  // account) can now link the same kyc_data_entities record a KYC entity
  // links, via "Link Data Entity" in the entity dialog (data-entity-picker.tsx).
  // Independent of, and in addition to, the existing Local Entity link on
  // the Twitter/Discord/Telegram tabs. See routes/vault.ts.
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS data_entity_id INTEGER",
  // Exchange enrollment shortcut — an Exchange-platform project (Binance/
  // Bitget/Kucoin/Bybit) can be enrolled straight from an existing KYC
  // Entity of the matching platform, no manual form. kyc_entry_id records
  // which KYC Entity supplied the account_data snapshot (NULL for every
  // ordinary manual enrollment). data_entity_id records the Data Entity
  // picked on a manual "Other" enrollment's form, independent of any
  // Data Entity already linked to a KYC Entity or Vault Entity. See
  // routes/projects.ts POST /projects/:id/enroll and
  // components/vault/kyc-entity-enroll-picker.tsx.
  "ALTER TABLE project_enrollments ADD COLUMN IF NOT EXISTS kyc_entry_id INTEGER",
  "ALTER TABLE project_enrollments ADD COLUMN IF NOT EXISTS data_entity_id INTEGER",
  // Multi-type automatic health scan — extends the vault_entries-only daily
  // scan (last_health_alert_at/last_health_flags above) to KYC Entity,
  // Wallet, and Local Account, so all four vault surfaces get the same
  // background monitoring + digest. See lib/vault-health-scan.ts.
  "ALTER TABLE kyc_entries ADD COLUMN IF NOT EXISTS last_health_alert_at TIMESTAMP",
  "ALTER TABLE kyc_entries ADD COLUMN IF NOT EXISTS last_health_flags TEXT",
  "ALTER TABLE wallets ADD COLUMN IF NOT EXISTS last_health_alert_at TIMESTAMP",
  "ALTER TABLE wallets ADD COLUMN IF NOT EXISTS last_health_flags TEXT",
  "ALTER TABLE local_accounts ADD COLUMN IF NOT EXISTS last_health_alert_at TIMESTAMP",
  "ALTER TABLE local_accounts ADD COLUMN IF NOT EXISTS last_health_flags TEXT",
  // ── Vault wallet: real-time multi-chain deposit tracking ────────────────
  // (ETH / BSC / Polygon / Plasma / Arbitrum) — see services/deposit-watcher.ts
  `CREATE TABLE IF NOT EXISTS chain_deposits (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    wallet_id INTEGER NOT NULL,
    chain TEXT NOT NULL,
    token_symbol TEXT NOT NULL,
    token_contract TEXT,
    amount REAL NOT NULL,
    from_address TEXT NOT NULL,
    to_address TEXT NOT NULL,
    tx_hash TEXT NOT NULL,
    log_index INTEGER NOT NULL DEFAULT -1,
    block_number INTEGER NOT NULL,
    confirmations INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending',
    credited BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    confirmed_at TIMESTAMP
  )`,
  "CREATE UNIQUE INDEX IF NOT EXISTS chain_deposits_chain_tx_log_idx ON chain_deposits(chain, tx_hash, log_index)",
  "CREATE INDEX IF NOT EXISTS chain_deposits_user_idx ON chain_deposits(user_id)",
  "CREATE INDEX IF NOT EXISTS chain_deposits_status_idx ON chain_deposits(status)",
  `CREATE TABLE IF NOT EXISTS chain_scan_cursor (
    chain TEXT PRIMARY KEY,
    last_block INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  // Plasma (XPL) — EVM L1 for stablecoin payments, chain id 9745
  "INSERT INTO networks (name, network_id, chain, symbol, coingecko_id, rpc_url, enabled) VALUES ('Plasma', '9745', 'PLASMA', 'XPL', 'plasma', 'https://rpc.plasma.to', true) ON CONFLICT (name) DO NOTHING",

  // ── Airdrop calendar + snapshot alerts ───────────────────────────────────
  // (see lib/airdrop-reminder-cron.ts + routes/project-dates.ts)
  `CREATE TABLE IF NOT EXISTS project_dates (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL,
    label TEXT NOT NULL,
    event_type TEXT NOT NULL DEFAULT 'snapshot',
    event_date TIMESTAMP NOT NULL,
    notes TEXT,
    reminded_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS project_dates_project_idx ON project_dates(project_id)",
  "CREATE INDEX IF NOT EXISTS project_dates_event_date_idx ON project_dates(event_date)",

  // ── Vault entity: live multi-chain wallet worth (ethers v6 RPC pull) ─────
  // (see lib/chain-balance.ts + POST /vault/:id/refresh-wallet-worth)
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS wallet_worth_usd REAL NOT NULL DEFAULT 0",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS wallet_worth_synced_at TIMESTAMP",

  // ── Per-field "Change" + commit history on the entity detail page ────────
  // Every scalar credential/value field on a vault entity gets its own
  // Change button (PATCH /vault/:id/field); each edit is recorded here as an
  // old→new pair so GET /vault/:id/field-history can show a per-field commit
  // log. No FK/cascade on vault_entry_id — same audit-log rationale as
  // vault_activity_log above, kept independent of it since this needs
  // structured old/new values rather than a free-text detail string.
  `CREATE TABLE IF NOT EXISTS vault_field_history (
    id SERIAL PRIMARY KEY,
    vault_entry_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    field TEXT NOT NULL,
    old_value TEXT,
    new_value TEXT,
    changed_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS vault_field_history_entry_idx ON vault_field_history (vault_entry_id)",
  "CREATE INDEX IF NOT EXISTS vault_field_history_field_idx ON vault_field_history (vault_entry_id, field)",
  // Same commit log for local accounts (GET /local-accounts/:id/field-history); values encrypted at rest.
  `CREATE TABLE IF NOT EXISTS local_field_history (
    id SERIAL PRIMARY KEY,
    local_account_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    field TEXT NOT NULL,
    old_value TEXT,
    new_value TEXT,
    changed_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS local_field_history_acct_idx ON local_field_history (local_account_id, field)",

  // ── Data Entity: 5th surface added to the daily health scan ──────────────
  // Extends the same Multi-type scan (see the "Multi-type automatic health
  // scan" comment above and lib/vault-health-scan.ts) to kyc_data_entities
  // (identity/KYC-document records) — completeness checks (missing NID/
  // name/birth date/photos) plus a "sitting unused" staleness check, since
  // a Data Entity has no login/2FA of its own to check.
  "ALTER TABLE kyc_data_entities ADD COLUMN IF NOT EXISTS last_health_alert_at TIMESTAMP",
  "ALTER TABLE kyc_data_entities ADD COLUMN IF NOT EXISTS last_health_flags TEXT",

  // ── Vault entity: soft-delete / recycle bin ───────────────────────────────
  // DELETE /vault/:id now sets deleted_at instead of removing the row, so an
  // accidental delete is recoverable for VAULT_TRASH_RETENTION_DAYS (default
  // 30) via POST /vault/:id/restore. A cron (see lib/vault-trash-cron.ts)
  // hard-deletes rows whose deleted_at is older than the retention window.
  // Every read path (selectVault/selectVaultOne/selectAllVaultEntries) filters
  // deleted_at IS NULL by default; GET /vault/trash is the one place that
  // reads the opposite.
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP",
  "CREATE INDEX IF NOT EXISTS vault_entries_deleted_at_idx ON vault_entries (deleted_at)",

  // Vault/dashboard digest delivery preference — see migrations/015_digest_frequency.sql.
  // Keep this in the startup schema list too so fresh/imported DBs pick it up
  // automatically like every other table/column above. Valid values enforced
  // in routes/digest-settings.ts (daily | weekly | monthly) rather than a DB
  // CHECK constraint, to keep this idempotent on repeated startup runs.
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS digest_frequency TEXT NOT NULL DEFAULT 'daily'",
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS last_digest_sent_at TIMESTAMP",
  // Finance module's own daily digest cadence tracker — kept separate from
  // the vault digest above so the two features never share a "did we
  // already send today" flag. See migrations/028_finance_digest.sql,
  // lib/finance-notify.ts, lib/finance-digest-cron.ts.
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS finance_last_digest_sent_at TIMESTAMP",
  // 029_finance_sms_webhook.sql — bank/mobile-wallet SMS auto-entry webhook
  // token, a free alternative to a
  // paid SMS-parsing service (see migrations/029_finance_sms_webhook.sql,
  // lib/finance-ai.ts parseBankSms, routes/finance.ts POST
  // /finance/ai/sms-webhook/:token).
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS finance_sms_webhook_token TEXT UNIQUE",

  // Finance accounting tables from 024_finance_accounting.sql. Keep these
  // before the later multi-book ALTERs so imported databases get the base
  // relations before dependent migrations run.
  `CREATE TABLE IF NOT EXISTS finance_accounts (
    id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL, code TEXT NOT NULL,
    name TEXT NOT NULL, type TEXT NOT NULL,
    normal_balance TEXT NOT NULL DEFAULT 'debit', parent_id INTEGER,
    is_system INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS finance_accounts_user_idx ON finance_accounts(user_id)",
  // finance_accounts uniqueness is per (user, book): see finance_accounts_user_book_code_idx below,
  // created after book_id exists. (The former UNIQUE(user_id, code) index was dropped there.)
  `CREATE TABLE IF NOT EXISTS finance_journal_entries (
    id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL,
    date TIMESTAMP NOT NULL DEFAULT NOW(), memo TEXT NOT NULL,
    source_ledger_entry_id INTEGER, is_manual INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS finance_journal_entries_user_idx ON finance_journal_entries(user_id)",
  "CREATE INDEX IF NOT EXISTS finance_journal_entries_date_idx ON finance_journal_entries(date)",
  "CREATE INDEX IF NOT EXISTS finance_journal_entries_source_idx ON finance_journal_entries(source_ledger_entry_id)",
  `CREATE TABLE IF NOT EXISTS finance_journal_lines (
    id SERIAL PRIMARY KEY, journal_entry_id INTEGER NOT NULL,
    account_id INTEGER NOT NULL, debit REAL NOT NULL DEFAULT 0,
    credit REAL NOT NULL DEFAULT 0, notes TEXT
  )`,
  "CREATE INDEX IF NOT EXISTS finance_journal_lines_entry_idx ON finance_journal_lines(journal_entry_id)",
  "CREATE INDEX IF NOT EXISTS finance_journal_lines_account_idx ON finance_journal_lines(account_id)",
  `CREATE TABLE IF NOT EXISTS finance_amortization (
    id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL,
    ledger_entry_id INTEGER NOT NULL, installment_no INTEGER NOT NULL,
    due_date TIMESTAMP NOT NULL, principal_due REAL NOT NULL DEFAULT 0,
    interest_due REAL NOT NULL DEFAULT 0, total_due REAL NOT NULL DEFAULT 0,
    remaining_balance REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'upcoming', paid_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS finance_amortization_user_idx ON finance_amortization(user_id)",
  "CREATE INDEX IF NOT EXISTS finance_amortization_entry_idx ON finance_amortization(ledger_entry_id)",

  // 025_finance_wallet_bridge.sql
  "ALTER TABLE finance_ledger_entries ADD COLUMN IF NOT EXISTS source_chain_deposit_id INTEGER",
  "ALTER TABLE finance_ledger_entries ADD COLUMN IF NOT EXISTS source_wallet_tx_hash TEXT",
  "CREATE UNIQUE INDEX IF NOT EXISTS finance_ledger_entries_source_deposit_idx ON finance_ledger_entries(source_chain_deposit_id) WHERE source_chain_deposit_id IS NOT NULL",
  "CREATE UNIQUE INDEX IF NOT EXISTS finance_ledger_entries_source_tx_idx ON finance_ledger_entries(source_wallet_tx_hash) WHERE source_wallet_tx_hash IS NOT NULL",
  "ALTER TABLE wallets ADD COLUMN IF NOT EXISTS auto_finance_sync BOOLEAN NOT NULL DEFAULT TRUE",

  // 026_finance_depreciation_and_invoicing.sql
  "ALTER TABLE finance_assets ADD COLUMN IF NOT EXISTS depreciation_method TEXT",
  "ALTER TABLE finance_assets ADD COLUMN IF NOT EXISTS useful_life_months INTEGER",
  "ALTER TABLE finance_assets ADD COLUMN IF NOT EXISTS salvage_value REAL DEFAULT 0",
  "ALTER TABLE finance_assets ADD COLUMN IF NOT EXISTS depreciation_start_date TIMESTAMP",
  `CREATE TABLE IF NOT EXISTS finance_depreciation (
    id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL, asset_id INTEGER NOT NULL,
    period_no INTEGER NOT NULL, period_date TIMESTAMP NOT NULL,
    depreciation_amount REAL NOT NULL DEFAULT 0,
    accumulated_depreciation REAL NOT NULL DEFAULT 0,
    book_value REAL NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'upcoming',
    posted_at TIMESTAMP, created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS finance_depreciation_user_idx ON finance_depreciation(user_id)",
  "CREATE INDEX IF NOT EXISTS finance_depreciation_asset_idx ON finance_depreciation(asset_id)",
  `CREATE TABLE IF NOT EXISTS finance_invoice_lines (
    id SERIAL PRIMARY KEY, entry_id INTEGER NOT NULL, description TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 1, unit_price REAL NOT NULL DEFAULT 0,
    tax_percent REAL NOT NULL DEFAULT 0, sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS finance_invoice_lines_entry_idx ON finance_invoice_lines(entry_id)",

  // 027_finance_goals_networth.sql
  `CREATE TABLE IF NOT EXISTS finance_goals (
    id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL, title TEXT NOT NULL,
    goal_type TEXT NOT NULL DEFAULT 'savings', target_amount REAL NOT NULL DEFAULT 0,
    current_amount REAL NOT NULL DEFAULT 0, currency TEXT NOT NULL DEFAULT 'BDT',
    target_date TIMESTAMP, linked_asset_id INTEGER,
    status TEXT NOT NULL DEFAULT 'active', notes TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(), updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS finance_goals_user_idx ON finance_goals(user_id)",
  "CREATE INDEX IF NOT EXISTS finance_goals_linked_asset_idx ON finance_goals(linked_asset_id)",
  `CREATE TABLE IF NOT EXISTS finance_net_worth_snapshots (
    id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL,
    snapshot_date TIMESTAMP NOT NULL DEFAULT NOW(), net_worth REAL NOT NULL DEFAULT 0,
    total_assets REAL NOT NULL DEFAULT 0, total_receivable REAL NOT NULL DEFAULT 0,
    total_payable REAL NOT NULL DEFAULT 0, total_borrowed REAL NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS finance_net_worth_snapshots_user_idx ON finance_net_worth_snapshots(user_id)",
  "CREATE UNIQUE INDEX IF NOT EXISTS finance_net_worth_snapshots_user_month_idx ON finance_net_worth_snapshots(user_id, date_trunc('month', snapshot_date))",

  // Multi-book (Business vs Personal separate ledgers) + scheduled report
  // delivery — see migrations/030_finance_multi_book.sql, lib/db/src/schema/
  // finance.ts (financeBooksTable, financeReportSchedulesTable),
  // lib/finance-accounting.ts, lib/finance-report-schedule-cron.ts. Kept as
  // a startup-array copy of that migration (backfill included) so fresh/
  // imported DBs pick it up the same way as everything else here.
  `CREATE TABLE IF NOT EXISTS finance_books (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    book_type TEXT NOT NULL DEFAULT 'personal',
    currency TEXT NOT NULL DEFAULT 'BDT',
    is_default INTEGER NOT NULL DEFAULT 0,
    notes TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS finance_books_user_idx ON finance_books(user_id)",
  `CREATE TABLE IF NOT EXISTS finance_report_schedules (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    book_id INTEGER,
    report_type TEXT NOT NULL DEFAULT 'income_statement',
    frequency TEXT NOT NULL DEFAULT 'monthly',
    day_of_month INTEGER NOT NULL DEFAULT 1,
    active INTEGER NOT NULL DEFAULT 1,
    last_sent_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS finance_report_schedules_user_idx ON finance_report_schedules(user_id)",
  "ALTER TABLE finance_ledger_entries ADD COLUMN IF NOT EXISTS book_id INTEGER",
  "ALTER TABLE finance_accounts ADD COLUMN IF NOT EXISTS book_id INTEGER",
  "ALTER TABLE finance_journal_entries ADD COLUMN IF NOT EXISTS book_id INTEGER",
  "CREATE INDEX IF NOT EXISTS finance_ledger_entries_book_idx ON finance_ledger_entries(book_id)",
  "CREATE INDEX IF NOT EXISTS finance_accounts_book_idx ON finance_accounts(book_id)",
  "CREATE INDEX IF NOT EXISTS finance_journal_entries_book_idx ON finance_journal_entries(book_id)",
  `INSERT INTO finance_books (user_id, name, book_type, is_default)
   SELECT DISTINCT u.id, 'Personal', 'personal', 1
   FROM users u
   WHERE EXISTS (
     SELECT 1 FROM finance_ledger_entries WHERE user_id = u.id
     UNION ALL SELECT 1 FROM finance_accounts WHERE user_id = u.id
     UNION ALL SELECT 1 FROM finance_journal_entries WHERE user_id = u.id
   )
   AND NOT EXISTS (SELECT 1 FROM finance_books WHERE user_id = u.id)`,
  `UPDATE finance_ledger_entries e SET book_id = b.id
   FROM finance_books b WHERE b.user_id = e.user_id AND b.is_default = 1 AND e.book_id IS NULL`,
  `UPDATE finance_accounts a SET book_id = b.id
   FROM finance_books b WHERE b.user_id = a.user_id AND b.is_default = 1 AND a.book_id IS NULL`,
  `UPDATE finance_journal_entries j SET book_id = b.id
   FROM finance_books b WHERE b.user_id = j.user_id AND b.is_default = 1 AND j.book_id IS NULL`,
  // Chart-of-accounts codes are unique per (user, book): every book is seeded with its own copy of
  // the system accounts, so the former UNIQUE(user_id, code) index made a user's second book
  // impossible to seed. Create the new index first, then drop the old one, so uniqueness is never
  // unenforced; both statements are idempotent. Must stay after the book_id column and backfill.
  "CREATE UNIQUE INDEX IF NOT EXISTS finance_accounts_user_book_code_idx ON finance_accounts(user_id, book_id, code)",
  "DROP INDEX IF EXISTS finance_accounts_user_code_idx",

  // Invoices + peer payment gateway (bKash/Nagad/Rocket/bank/USDT, manual)
  // + passkey-witnessed Payment Agreements — see migrations/031_finance_
  // invoices_payments.sql, lib/db/src/schema/finance.ts
  // (financePaymentMethodsTable, financeInvoicesTable,
  // financeInvoiceEventsTable, financePaymentAgreementsTable),
  // lib/finance-invoice.ts, routes/finance-invoices.ts.
  `CREATE TABLE IF NOT EXISTS finance_payment_methods (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    method_type TEXT NOT NULL,
    label TEXT,
    account_number TEXT,
    bank_name TEXT,
    bank_account_name TEXT,
    bank_account_number TEXT,
    bank_routing_number TEXT,
    usdt_address TEXT,
    usdt_network TEXT DEFAULT 'TRC20',
    is_default INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS finance_payment_methods_user_idx ON finance_payment_methods(user_id)",
  `CREATE TABLE IF NOT EXISTS finance_invoices (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    entry_id INTEGER,
    book_id INTEGER,
    debtor_name TEXT NOT NULL,
    debtor_email TEXT,
    debtor_telegram_chat_id TEXT,
    amount REAL NOT NULL,
    currency TEXT NOT NULL DEFAULT 'BDT',
    due_date TIMESTAMP,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'sent',
    invoice_token TEXT NOT NULL,
    sent_via_email INTEGER NOT NULL DEFAULT 0,
    sent_via_telegram INTEGER NOT NULL DEFAULT 0,
    last_sent_at TIMESTAMP,
    cancelled_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE UNIQUE INDEX IF NOT EXISTS finance_invoices_token_idx ON finance_invoices(invoice_token)",
  "CREATE INDEX IF NOT EXISTS finance_invoices_user_idx ON finance_invoices(user_id)",
  "CREATE INDEX IF NOT EXISTS finance_invoices_entry_idx ON finance_invoices(entry_id)",
  "CREATE INDEX IF NOT EXISTS finance_invoices_status_idx ON finance_invoices(status)",
  `CREATE TABLE IF NOT EXISTS finance_invoice_events (
    id SERIAL PRIMARY KEY,
    invoice_id INTEGER NOT NULL REFERENCES finance_invoices(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL,
    meta TEXT,
    ip_address TEXT,
    user_agent TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS finance_invoice_events_invoice_idx ON finance_invoice_events(invoice_id)",
  `CREATE TABLE IF NOT EXISTS finance_payment_agreements (
    id SERIAL PRIMARY KEY,
    invoice_id INTEGER NOT NULL REFERENCES finance_invoices(id) ON DELETE CASCADE,
    payer_user_id INTEGER,
    method_type TEXT NOT NULL,
    reference_id TEXT,
    amount REAL NOT NULL,
    submitted_at TIMESTAMP,
    passkey_credential_id INTEGER,
    confirmed_at TIMESTAMP,
    ip_address TEXT,
    user_agent TEXT,
    status TEXT NOT NULL DEFAULT 'submitted',
    agreement_token TEXT NOT NULL,
    creditor_verified_at TIMESTAMP,
    creditor_verified_by INTEGER,
    creditor_notes TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE UNIQUE INDEX IF NOT EXISTS finance_payment_agreements_token_idx ON finance_payment_agreements(agreement_token)",
  "CREATE INDEX IF NOT EXISTS finance_payment_agreements_invoice_idx ON finance_payment_agreements(invoice_id)",
  "CREATE INDEX IF NOT EXISTS finance_payment_agreements_payer_idx ON finance_payment_agreements(payer_user_id)",

  // Previously-manual migrations (were "run once in Supabase SQL Editor" —
  // see migrations/012_otp_codes.sql, 013_vault_password.sql,
  // 014_vault_auth_step_policy.sql) — folded into the startup array so
  // fresh/imported DBs get them automatically too, same as everything else
  // here. All idempotent, safe to re-run even if already applied manually.
  `CREATE TABLE IF NOT EXISTS otp_codes (
    id          SERIAL PRIMARY KEY,
    key         TEXT NOT NULL UNIQUE,
    code_hash   TEXT NOT NULL,
    expires_at  TIMESTAMP NOT NULL,
    created_at  TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS otp_codes_expires_at_idx ON otp_codes(expires_at)",
  "ALTER TABLE vault_security ADD COLUMN IF NOT EXISTS vault_password_hash TEXT",
  "ALTER TABLE vault_security ADD COLUMN IF NOT EXISTS auth_step_policy TEXT NOT NULL DEFAULT 'any'",

  // Finance module — Receivables / Payables / Borrowed Funds / Lending /
  // Investments (project-linked) / Expenses / Ledger all share one table,
  // differentiated by `kind`. Assets (Cash, Online Wallets, Mutual Funds,
  // Locked Funds, Other) get their own table since they track holdings, not
  // money owed/expected, plus a joint-ownership split table for shared
  // assets (e.g. a mutual fund held together with a friend). See
  // lib/db/src/schema/finance.ts and migrations/018_finance.sql.
  `CREATE TABLE IF NOT EXISTS finance_parties (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    contact TEXT,
    notes TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS finance_parties_user_idx ON finance_parties(user_id)",

  `CREATE TABLE IF NOT EXISTS finance_ledger_entries (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    amount REAL NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'BDT',
    party_id INTEGER,
    project_id INTEGER,
    category TEXT,
    interest_rate REAL,
    interest_paid REAL NOT NULL DEFAULT 0,
    due_date TIMESTAMP,
    occurred_date TIMESTAMP NOT NULL DEFAULT NOW(),
    status TEXT NOT NULL DEFAULT 'pending',
    notes TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS finance_ledger_user_idx ON finance_ledger_entries(user_id)",
  "CREATE INDEX IF NOT EXISTS finance_ledger_kind_idx ON finance_ledger_entries(kind)",
  "CREATE INDEX IF NOT EXISTS finance_ledger_project_idx ON finance_ledger_entries(project_id)",
  "CREATE INDEX IF NOT EXISTS finance_ledger_due_idx ON finance_ledger_entries(due_date)",

  `CREATE TABLE IF NOT EXISTS finance_repayments (
    id SERIAL PRIMARY KEY,
    entry_id INTEGER NOT NULL,
    amount REAL NOT NULL,
    is_interest INTEGER NOT NULL DEFAULT 0,
    paid_at TIMESTAMP NOT NULL DEFAULT NOW(),
    notes TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS finance_repayments_entry_idx ON finance_repayments(entry_id)",
  "ALTER TABLE finance_repayments ADD COLUMN IF NOT EXISTS idempotency_key TEXT",
  "CREATE UNIQUE INDEX IF NOT EXISTS finance_repayments_entry_idem_idx ON finance_repayments(entry_id, idempotency_key) WHERE idempotency_key IS NOT NULL",

  `CREATE TABLE IF NOT EXISTS finance_assets (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    asset_type TEXT NOT NULL,
    name TEXT NOT NULL,
    provider TEXT,
    total_value REAL NOT NULL DEFAULT 0,
    purchased_value REAL,
    interest_rate REAL,
    purchase_date TIMESTAMP,
    maturity_date TIMESTAMP,
    liquidity TEXT,
    notes TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS finance_assets_user_idx ON finance_assets(user_id)",
  "CREATE INDEX IF NOT EXISTS finance_assets_type_idx ON finance_assets(asset_type)",

  `CREATE TABLE IF NOT EXISTS finance_asset_owners (
    id SERIAL PRIMARY KEY,
    asset_id INTEGER NOT NULL,
    party_id INTEGER,
    owner_name TEXT NOT NULL,
    ownership_percent REAL NOT NULL DEFAULT 100,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS finance_asset_owners_asset_idx ON finance_asset_owners(asset_id)",

  // Finance v2 — Recurring engine, Budgets, Multi-currency, Reminders, CSV audit tag
  "ALTER TABLE finance_ledger_entries ADD COLUMN IF NOT EXISTS reminded_at TIMESTAMP",
  "ALTER TABLE finance_ledger_entries ADD COLUMN IF NOT EXISTS recurring_rule_id INTEGER",
  "CREATE INDEX IF NOT EXISTS finance_ledger_recurring_idx ON finance_ledger_entries(recurring_rule_id)",

  `CREATE TABLE IF NOT EXISTS finance_recurring_rules (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    amount REAL NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'BDT',
    party_id INTEGER,
    project_id INTEGER,
    category TEXT,
    interest_rate REAL,
    frequency TEXT NOT NULL DEFAULT 'monthly',
    interval_count INTEGER NOT NULL DEFAULT 1,
    start_date TIMESTAMP NOT NULL DEFAULT NOW(),
    next_run_date TIMESTAMP NOT NULL DEFAULT NOW(),
    end_date TIMESTAMP,
    active INTEGER NOT NULL DEFAULT 1,
    last_run_at TIMESTAMP,
    notes TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS finance_recurring_user_idx ON finance_recurring_rules(user_id)",
  "CREATE INDEX IF NOT EXISTS finance_recurring_next_run_idx ON finance_recurring_rules(next_run_date)",

  `CREATE TABLE IF NOT EXISTS finance_budgets (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    category TEXT NOT NULL,
    monthly_limit REAL NOT NULL DEFAULT 0,
    notes TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS finance_budgets_user_idx ON finance_budgets(user_id)",
  "CREATE UNIQUE INDEX IF NOT EXISTS finance_budgets_user_category_idx ON finance_budgets(user_id, category)",

  `CREATE TABLE IF NOT EXISTS finance_currency_rates (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    currency TEXT NOT NULL,
    rate_to_base REAL NOT NULL DEFAULT 1,
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE UNIQUE INDEX IF NOT EXISTS finance_currency_rates_user_currency_idx ON finance_currency_rates(user_id, currency)",

  // Public, shareable "receipt" links — mirrors finance_ledger_entries.receipt_token
  // (see migrations/021_finance_receipt.sql, 022_entity_receipts.sql), extended to
  // Task Submission receipts and Vault Category (aggregate) receipts.
  // See migrations/023_task_and_category_receipts.sql, routes/tasks.ts,
  // routes/local-accounts.ts.
  "ALTER TABLE task_submissions ADD COLUMN IF NOT EXISTS receipt_token TEXT",
  `CREATE UNIQUE INDEX IF NOT EXISTS task_submissions_receipt_token_idx
    ON task_submissions(receipt_token)
    WHERE receipt_token IS NOT NULL`,
  "ALTER TABLE local_accounts ADD COLUMN IF NOT EXISTS receipt_token TEXT",
  "CREATE UNIQUE INDEX IF NOT EXISTS local_accounts_receipt_token_idx ON local_accounts(receipt_token) WHERE receipt_token IS NOT NULL",
  "ALTER TABLE vault_entries ADD COLUMN IF NOT EXISTS receipt_token TEXT",
  "CREATE UNIQUE INDEX IF NOT EXISTS vault_entries_receipt_token_idx ON vault_entries(receipt_token) WHERE receipt_token IS NOT NULL",

  `CREATE TABLE IF NOT EXISTS vault_category_receipts (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    category TEXT NOT NULL,
    receipt_token TEXT NOT NULL UNIQUE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE UNIQUE INDEX IF NOT EXISTS vault_category_receipts_user_category_idx ON vault_category_receipts(user_id, category)",

  // 032_finance_invoice_automation.sql
  "ALTER TABLE finance_invoices ADD COLUMN IF NOT EXISTS last_reminder_at TIMESTAMP",
  "ALTER TABLE finance_invoices ADD COLUMN IF NOT EXISTS reminder_count INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE finance_invoices ADD COLUMN IF NOT EXISTS paid_amount REAL NOT NULL DEFAULT 0",
  "ALTER TABLE finance_invoices ADD COLUMN IF NOT EXISTS recurring_rule_id INTEGER",
  "ALTER TABLE finance_payment_agreements ADD COLUMN IF NOT EXISTS disputed_at TIMESTAMP",
  "ALTER TABLE finance_payment_agreements ADD COLUMN IF NOT EXISTS dispute_reason TEXT",
  "ALTER TABLE finance_payment_agreements ADD COLUMN IF NOT EXISTS disputed_by INTEGER",
  "ALTER TABLE finance_recurring_rules ADD COLUMN IF NOT EXISTS auto_invoice INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE finance_recurring_rules ADD COLUMN IF NOT EXISTS invoice_debtor_name TEXT",
  "ALTER TABLE finance_recurring_rules ADD COLUMN IF NOT EXISTS invoice_debtor_email TEXT",
  "ALTER TABLE finance_recurring_rules ADD COLUMN IF NOT EXISTS invoice_debtor_telegram_chat_id TEXT",
  "ALTER TABLE finance_recurring_rules ADD COLUMN IF NOT EXISTS invoice_due_days INTEGER NOT NULL DEFAULT 7",
  "ALTER TABLE finance_ledger_entries ADD COLUMN IF NOT EXISTS late_fee_type TEXT",
  "ALTER TABLE finance_ledger_entries ADD COLUMN IF NOT EXISTS late_fee_rate REAL",
  "ALTER TABLE finance_ledger_entries ADD COLUMN IF NOT EXISTS late_fee_grace_days INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE finance_ledger_entries ADD COLUMN IF NOT EXISTS late_fee_accrued REAL NOT NULL DEFAULT 0",
  "ALTER TABLE finance_ledger_entries ADD COLUMN IF NOT EXISTS late_fee_last_calc_at TIMESTAMP",
  "CREATE INDEX IF NOT EXISTS finance_invoices_due_date_idx ON finance_invoices(due_date)",
  "CREATE INDEX IF NOT EXISTS finance_ledger_entries_late_fee_idx ON finance_ledger_entries(late_fee_type) WHERE late_fee_type IS NOT NULL",

  // Invoice branding (logo/theme, per user, reused on every invoice) +
  // itemized line items — see migrations/033_finance_invoice_branding.sql,
  // lib/finance-invoice.ts, lib/invoice-pdf.ts.
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS finance_invoice_logo_url TEXT",
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS finance_invoice_theme_color TEXT NOT NULL DEFAULT '#00a89f'",
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS finance_invoice_business_name TEXT",
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS finance_invoice_business_address TEXT",
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS finance_invoice_footer_note TEXT",
  // 141_user_public_profile.sql — opt-in public profile page (Sylo /p/:username).
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS public_profile BOOLEAN NOT NULL DEFAULT false",
  `CREATE TABLE IF NOT EXISTS finance_invoice_line_items (
    id SERIAL PRIMARY KEY,
    invoice_id INTEGER NOT NULL,
    description TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 1,
    unit_price REAL NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS finance_invoice_line_items_invoice_idx ON finance_invoice_line_items(invoice_id)",

  // F15 (FIN-WP-6a): migrations/034_finance_invoice_enterprise.sql was never mirrored into this boot array, so a
  // database built only from it lacked the columns the invoice code selects (invoice_number, po_number, discount_*,
  // tax_*, terms; users.finance_invoice_tax_id and friends). Same statements as 034, idempotent; the one-off
  // backfill UPDATE of invoice_number is left in the .sql file (the code falls back to formatInvoiceNumber when null).
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS finance_invoice_tax_id TEXT",
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS finance_invoice_business_email TEXT",
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS finance_invoice_business_phone TEXT",
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS finance_invoice_website TEXT",
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS finance_invoice_terms TEXT",
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS finance_invoice_number_prefix TEXT NOT NULL DEFAULT 'INV'",
  "ALTER TABLE finance_invoices ADD COLUMN IF NOT EXISTS invoice_number TEXT",
  "ALTER TABLE finance_invoices ADD COLUMN IF NOT EXISTS po_number TEXT",
  "ALTER TABLE finance_invoices ADD COLUMN IF NOT EXISTS discount_type TEXT",
  "ALTER TABLE finance_invoices ADD COLUMN IF NOT EXISTS discount_value REAL NOT NULL DEFAULT 0",
  "ALTER TABLE finance_invoices ADD COLUMN IF NOT EXISTS tax_rate REAL NOT NULL DEFAULT 0",
  "ALTER TABLE finance_invoices ADD COLUMN IF NOT EXISTS tax_label TEXT NOT NULL DEFAULT 'Tax'",
  "ALTER TABLE finance_invoices ADD COLUMN IF NOT EXISTS terms TEXT",
  "CREATE UNIQUE INDEX IF NOT EXISTS finance_invoices_number_idx ON finance_invoices(invoice_number)",

  // ── Backfilled: these migration files existed under migrations/ but were
  // never mirrored into this boot-time array, so their tables/columns were
  // never created outside a machine that had migrations/*.sql run directly
  // against it. Added 2026-08-26.

  // 016_vault_attachments.sql
  `CREATE TABLE IF NOT EXISTS vault_attachments (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    vault_entry_id INTEGER NOT NULL,
    file_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size_bytes INTEGER NOT NULL,
    category TEXT NOT NULL DEFAULT 'other',
    note TEXT,
    encrypted_content TEXT NOT NULL,
    uploaded_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS vault_attachments_entry_idx ON vault_attachments(vault_entry_id)",
  "CREATE INDEX IF NOT EXISTS vault_attachments_user_idx ON vault_attachments(user_id)",

  // 017_emergency_access.sql
  `CREATE TABLE IF NOT EXISTS emergency_contacts (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    contact_name TEXT NOT NULL,
    contact_email TEXT NOT NULL,
    contact_user_id INTEGER,
    wait_days INTEGER NOT NULL DEFAULT 30,
    status TEXT NOT NULL DEFAULT 'active',
    invite_token TEXT,
    confirmed_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS emergency_contacts_user_idx ON emergency_contacts(user_id)",
  "CREATE INDEX IF NOT EXISTS emergency_contacts_status_idx ON emergency_contacts(status)",
  `CREATE TABLE IF NOT EXISTS emergency_access_grants (
    id SERIAL PRIMARY KEY,
    contact_id INTEGER NOT NULL,
    owner_user_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending_admin_review',
    owner_inactive_since_at TIMESTAMP,
    triggered_at TIMESTAMP NOT NULL DEFAULT NOW(),
    cancelled_at TIMESTAMP,
    admin_reviewed_by INTEGER,
    admin_reviewed_at TIMESTAMP,
    admin_note TEXT,
    access_token_hash TEXT,
    access_token_expires_at TIMESTAMP,
    accessed_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS emergency_grants_owner_idx ON emergency_access_grants(owner_user_id)",
  "CREATE INDEX IF NOT EXISTS emergency_grants_contact_idx ON emergency_access_grants(contact_id)",
  "CREATE INDEX IF NOT EXISTS emergency_grants_status_idx ON emergency_access_grants(status)",

  // 020_finance_attachments.sql
  `CREATE TABLE IF NOT EXISTS finance_attachments (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    entry_id INTEGER NOT NULL,
    file_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size_bytes INTEGER NOT NULL,
    note TEXT,
    content_base64 TEXT NOT NULL,
    uploaded_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS finance_attachments_entry_idx ON finance_attachments(entry_id)",
  "CREATE INDEX IF NOT EXISTS finance_attachments_user_idx ON finance_attachments(user_id)",

  // 021_finance_receipt.sql — finance_ledger_entries' own receipt_token was
  // never added here (only the vault_entries/local_accounts siblings were,
  // at line ~2390), so /api/finance/entries/:id/receipt has been 500ing.
  "ALTER TABLE finance_ledger_entries ADD COLUMN IF NOT EXISTS receipt_token TEXT",
  `CREATE UNIQUE INDEX IF NOT EXISTS finance_ledger_entries_receipt_token_idx
    ON finance_ledger_entries(receipt_token)
    WHERE receipt_token IS NOT NULL`,

  // 022_entity_receipts.sql — project_pnl_receipts table was never created.
  `CREATE TABLE IF NOT EXISTS project_pnl_receipts (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    project_id INTEGER NOT NULL,
    receipt_token TEXT NOT NULL UNIQUE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS project_pnl_receipts_user_project_idx
    ON project_pnl_receipts(user_id, project_id)`,

  // 034_finance_networth_lending_investment.sql — computeNetWorthBreakdown
  // (lib/finance-networth.ts) now folds 'lending'/'investment' ledger kinds
  // into Net Worth/Current Balance; the monthly snapshot needs columns to
  // carry them alongside the existing breakdown fields.
  "ALTER TABLE finance_net_worth_snapshots ADD COLUMN IF NOT EXISTS total_lending REAL NOT NULL DEFAULT 0",
  "ALTER TABLE finance_net_worth_snapshots ADD COLUMN IF NOT EXISTS total_invested REAL NOT NULL DEFAULT 0",

  // 035_ayzen_email_verification.sql — AYZEN Email (routes/email-routing.ts)
  // now tracks real Cloudflare verification state instead of assuming the
  // claim worked. See migration file for the full bug explanation.
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS ayzen_email_verified BOOLEAN NOT NULL DEFAULT FALSE",
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS ayzen_email_forward_to TEXT",
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS ayzen_email_cf_rule_id TEXT",
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS ayzen_email_cf_address_id TEXT",

  // Phase 5 — AYZEN Credits consumption layer (master plan §5/§7 Phase 5).
  // Self-serve Verve boost (POST /marketplace/listings/:id/boost, routes/marketplace.ts)
  // needs an expiry so a boost is a metered, time-boxed purchase rather
  // than a permanent is_featured=true flip — the admin PATCH endpoint's
  // manual toggle is untouched and still has no expiry, on purpose.
  "ALTER TABLE marketplace_listings ADD COLUMN IF NOT EXISTS featured_until TIMESTAMP",

  // 116_ayzen_mega_engine_j2_j7_hardening.sql
  "ALTER TABLE event_outbox ADD COLUMN IF NOT EXISTS trace_id TEXT",
  "ALTER TABLE scheduled_job ADD COLUMN IF NOT EXISTS idempotency_key TEXT",
  "ALTER TABLE scheduled_job ADD COLUMN IF NOT EXISTS trace_id TEXT",
  "ALTER TABLE workflow_run ADD COLUMN IF NOT EXISTS trace_id TEXT",
  "ALTER TABLE workflow_run ADD COLUMN IF NOT EXISTS compensation_state JSONB",
  "ALTER TABLE workflow_run ADD COLUMN IF NOT EXISTS compensation_attempts INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE workflow_run ADD COLUMN IF NOT EXISTS max_compensation_attempts INTEGER NOT NULL DEFAULT 3",
  "CREATE UNIQUE INDEX IF NOT EXISTS scheduled_job_idempotency_key_idx ON scheduled_job(idempotency_key) WHERE idempotency_key IS NOT NULL",
  "CREATE INDEX IF NOT EXISTS scheduled_job_trace_id_idx ON scheduled_job(trace_id)",
  "CREATE INDEX IF NOT EXISTS event_outbox_trace_id_idx ON event_outbox(trace_id)",
  "CREATE INDEX IF NOT EXISTS workflow_run_trace_id_idx ON workflow_run(trace_id)",
  `CREATE TABLE IF NOT EXISTS engine_audit_log (
    id UUID PRIMARY KEY, action TEXT NOT NULL, actor_user_id INTEGER,
    organization_id INTEGER, subject_type TEXT, subject_id TEXT, event_id TEXT,
    workflow_run_id TEXT, job_id TEXT, trace_id TEXT, correlation_id TEXT,
    causation_id TEXT, metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS engine_audit_log_trace_idx ON engine_audit_log(trace_id, created_at)",
  "CREATE INDEX IF NOT EXISTS engine_audit_log_subject_idx ON engine_audit_log(subject_type, subject_id, created_at)",
  "CREATE INDEX IF NOT EXISTS engine_audit_log_action_idx ON engine_audit_log(action, created_at)",
  `CREATE TABLE IF NOT EXISTS event_processing (
    id SERIAL PRIMARY KEY, event_id TEXT NOT NULL, consumer TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PROCESSING', locked_until TIMESTAMP NOT NULL,
    locked_by TEXT NOT NULL, updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE(event_id, consumer)
  )`,
  "CREATE INDEX IF NOT EXISTS idx_event_processing_claim ON event_processing(locked_until)",
  // 117_ayzen_mega_engine_j7_j13_hardening.sql
  "ALTER TABLE workflow_run ADD COLUMN IF NOT EXISTS cancellation_reason TEXT",
  "ALTER TABLE workflow_run ADD COLUMN IF NOT EXISTS cancellation_actor_user_id INTEGER",
  "ALTER TABLE workflow_run ADD COLUMN IF NOT EXISTS execution_owner TEXT",
  "ALTER TABLE workflow_run ADD COLUMN IF NOT EXISTS execution_lease_until TIMESTAMP",
  "ALTER TABLE workflow_run ADD COLUMN IF NOT EXISTS execution_version INTEGER NOT NULL DEFAULT 0",
  "CREATE INDEX IF NOT EXISTS idx_workflow_run_execution_lease ON workflow_run(execution_lease_until)",
  "CREATE INDEX IF NOT EXISTS idx_workflow_run_status_resume ON workflow_run(status, next_resume_at)",
  // 118_ayzen_mega_engine_j10_j12_j13_operations.sql
  // PAUSED is an operator-controlled scheduler state. Workers only claim
  // SCHEDULED/RETRYING rows, so this is safe to introduce without changing
  // the claim query.
  "ALTER TABLE scheduled_job ADD COLUMN IF NOT EXISTS pause_reason TEXT",
  "CREATE INDEX IF NOT EXISTS idx_scheduled_job_status_run_at ON scheduled_job(status, run_at)",
  // 119_ayzen_mega_engine_j10_j15_operational_hardening.sql
  // Retention uses bounded batches and these indexes keep each batch from
  // scanning the full operational history. Audit data is intentionally absent:
  // governed audit retention is never handled by Mega Engine cleanup.
  "CREATE INDEX IF NOT EXISTS idx_event_outbox_retention ON event_outbox(status, published_at, id)",
  "CREATE INDEX IF NOT EXISTS idx_event_processed_retention ON event_processed(processed_at, id)",
  "CREATE INDEX IF NOT EXISTS idx_event_processing_retention ON event_processing(updated_at, id)",
  "CREATE INDEX IF NOT EXISTS idx_event_dead_letter_retention ON event_dead_letter(status, resolved_at, id)",
  "CREATE INDEX IF NOT EXISTS idx_scheduled_job_attempt_retention ON scheduled_job_attempt(started_at, id)",
  "CREATE INDEX IF NOT EXISTS idx_scheduled_job_dead_letter_retention ON scheduled_job_dead_letter(status, resolved_at, id)",
  "CREATE INDEX IF NOT EXISTS idx_scheduled_job_terminal_retention ON scheduled_job(status, updated_at, id)",
  "CREATE INDEX IF NOT EXISTS idx_workflow_run_terminal_retention ON workflow_run(status, updated_at, id)",
  // Phase 1-10 modular architecture foundation:
  // request/workspace context is explicit, Telegram is registry-driven, and
  // service ownership is documented in durable metadata. No secret values are
  // stored in these tables.
  `CREATE TABLE IF NOT EXISTS workspaces (
    id SERIAL PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'personal',
    organization_id INTEGER,
    owner_user_id INTEGER,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS workspaces_organization_id_idx ON workspaces(organization_id)",
  "CREATE INDEX IF NOT EXISTS workspaces_owner_user_id_idx ON workspaces(owner_user_id)",
  `CREATE TABLE IF NOT EXISTS workspace_members (
    id SERIAL PRIMARY KEY,
    workspace_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    role TEXT NOT NULL DEFAULT 'member',
    status TEXT NOT NULL DEFAULT 'active',
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE(workspace_id, user_id)
  )`,
  "CREATE INDEX IF NOT EXISTS workspace_members_user_id_idx ON workspace_members(user_id)",
  `CREATE TABLE IF NOT EXISTS telegram_bots (
    id SERIAL PRIMARY KEY,
    bot_key TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    responsibility TEXT NOT NULL,
    token_env_var TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'disabled',
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS telegram_update_receipts (
    id SERIAL PRIMARY KEY,
    bot_key TEXT NOT NULL,
    update_id INTEGER NOT NULL,
    received_at TIMESTAMP NOT NULL DEFAULT NOW(),
    processed_at TIMESTAMP,
    status TEXT NOT NULL DEFAULT 'received',
    UNIQUE(bot_key, update_id)
  )`,
  "CREATE INDEX IF NOT EXISTS telegram_update_receipts_received_at_idx ON telegram_update_receipts(received_at)",
  // telegram-gateway.ts markTelegramUpdate() writes `error`, but the table was created without it.
  "ALTER TABLE telegram_update_receipts ADD COLUMN IF NOT EXISTS error TEXT",
  `CREATE TABLE IF NOT EXISTS service_registry (
    id SERIAL PRIMARY KEY,
    service_key TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    base_path TEXT NOT NULL,
    owner_schema TEXT NOT NULL DEFAULT 'public',
    status TEXT NOT NULL DEFAULT 'modular_monolith',
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS service_table_ownership (
    id SERIAL PRIMARY KEY,
    service_key TEXT NOT NULL,
    table_name TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE(service_key, table_name)
  )`,
  "CREATE INDEX IF NOT EXISTS service_table_ownership_table_name_idx ON service_table_ownership(table_name)",
  `INSERT INTO telegram_bots (bot_key, display_name, responsibility, token_env_var)
   VALUES
     ('ayzenx', 'AYZENX', 'Personal workspace', 'TELEGRAM_BOT_TOKEN'),
     ('warde', 'WARDE', 'Teams / organization workspace', 'WARDE_TELEGRAM_BOT_TOKEN'),
     ('verve', 'VERVE', 'Marketplace', 'VERVE_TELEGRAM_BOT_TOKEN'),
     ('ryft', 'RYFT', 'Wallet', 'RYFT_TELEGRAM_BOT_TOKEN'),
     ('fyra', 'FYRA', 'Finance', 'FYRA_TELEGRAM_BOT_TOKEN'),
     ('sylo', 'SYLO', 'Secure storage / vault', 'SYLO_TELEGRAM_BOT_TOKEN'),
     ('skarn', 'SKARN', 'Projects / tasks / workflow', 'SKARN_TELEGRAM_BOT_TOKEN'),
     ('zynth', 'ZYNTH', 'AI / intelligence / agent', 'ZYNTH_TELEGRAM_BOT_TOKEN'),
     ('wisp', 'WISP', 'Mailbox / email', 'WISP_TELEGRAM_BOT_TOKEN'),
     ('admin', 'AYZEN Admin', 'Privileged control plane', 'TELEGRAM_ADMIN_BOT_TOKEN')
   ON CONFLICT (bot_key) DO UPDATE SET token_env_var = EXCLUDED.token_env_var, display_name = EXCLUDED.display_name, responsibility = EXCLUDED.responsibility`,
  `CREATE TABLE IF NOT EXISTS idempotency_keys (
    id SERIAL PRIMARY KEY,
    scope TEXT NOT NULL,
    key TEXT NOT NULL,
    request_hash TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PROCESSING',
    response_code INTEGER,
    response_body JSONB,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMP NOT NULL,
    UNIQUE(scope, key)
  )`,
  "CREATE INDEX IF NOT EXISTS idx_idempotency_keys_expiry ON idempotency_keys(expires_at)",
  `CREATE TABLE IF NOT EXISTS service_request_nonces (
    id SERIAL PRIMARY KEY,
    service TEXT NOT NULL,
    request_id TEXT NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE(service, request_id)
  )`,
  "CREATE INDEX IF NOT EXISTS idx_service_request_nonces_expiry ON service_request_nonces(expires_at)",
  `INSERT INTO service_registry (service_key, display_name, base_path, owner_schema, status)
   VALUES
     ('api-gateway', 'API Gateway', '/api', 'public', 'extraction_ready'),
     ('telegram-gateway', 'Telegram Gateway', '/api/telegram', 'public', 'extraction_ready'),
     ('identity', 'Identity', '/api/auth', 'public', 'extraction_ready'),
     ('authorization', 'Authorization', '/api', 'public', 'extraction_ready'),
     ('workspace', 'Workspace', '/api/workspaces', 'public', 'extraction_ready'),
     ('finance', 'Finance', '/api/finance', 'public', 'modular_monolith'),
     ('vault', 'Vault', '/api/vault', 'public', 'modular_monolith'),
     ('workflow', 'Workflow', '/api/workflows', 'public', 'modular_monolith'),
     ('mail', 'Mail', '/api/mail', 'public', 'modular_monolith'),
     ('notification', 'Notification', '/api/notifications', 'public', 'modular_monolith'),
     ('ai-agent', 'AI / Agent', '/api/ai', 'public', 'modular_monolith'),
     ('event-bus', 'Event Bus', '/api/events', 'public', 'extraction_ready')
   ON CONFLICT (service_key) DO NOTHING`,
  `INSERT INTO service_table_ownership (service_key, table_name)
   VALUES
     ('workspace', 'workspaces'), ('workspace', 'workspace_members'),
     ('telegram-gateway', 'telegram_bots'), ('telegram-gateway', 'telegram_update_receipts'),
     ('telegram-gateway', 'telegram_bot_links'), ('telegram-gateway', 'telegram_link_codes'),
     ('event-bus', 'event_outbox'), ('event-bus', 'event_processed'),
     ('event-bus', 'event_processing'), ('event-bus', 'event_dead_letter'),
     ('api-gateway', 'service_registry'), ('api-gateway', 'service_table_ownership'),
     ('event-bus', 'idempotency_keys'), ('api-gateway', 'service_request_nonces')
   ON CONFLICT (service_key, table_name) DO NOTHING`,
  // 087_ayzen_oidc_backchannel_logout_queue.sql
  // The retry worker starts during server boot, so this durable queue must be
  // part of the same idempotent startup registry as the mail send queue.
  `CREATE TABLE IF NOT EXISTS ayzen_oidc_backchannel_logout_queue (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    client_id TEXT NOT NULL,
    backchannel_logout_uri TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    attempts INTEGER NOT NULL DEFAULT 1,
    next_attempt_at TIMESTAMP NOT NULL DEFAULT NOW(),
    locked_at TIMESTAMP,
    locked_by TEXT,
    last_error TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE INDEX IF NOT EXISTS ayzen_oidc_backchannel_logout_queue_pending_idx ON ayzen_oidc_backchannel_logout_queue(next_attempt_at) WHERE status = 'pending'",
  "CREATE INDEX IF NOT EXISTS ayzen_oidc_backchannel_logout_queue_sending_locked_idx ON ayzen_oidc_backchannel_logout_queue(locked_at) WHERE status = 'sending'",
  "CREATE INDEX IF NOT EXISTS ayzen_oidc_backchannel_logout_queue_user_id_idx ON ayzen_oidc_backchannel_logout_queue(user_id)",
  // FIN F11: float32 -> float64 for Finance money columns (see migrations/123_finance_money_double_precision.sql).
  `DO $f11_finance_ledger_entries$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.column_name AS col, v.digits AS digits
    FROM information_schema.columns c
    JOIN (VALUES ('amount',2),('interest_rate',6),('interest_paid',2),('late_fee_rate',6),('late_fee_accrued',2)) AS v(col, digits) ON v.col = c.column_name
    WHERE c.table_schema = current_schema() AND c.table_name = 'finance_ledger_entries' AND c.data_type = 'real'
  LOOP
    EXECUTE format('ALTER TABLE %I ALTER COLUMN %I TYPE double precision USING ROUND(%I::double precision::numeric, %s)::double precision', 'finance_ledger_entries', r.col, r.col, r.digits);
  END LOOP;
END
$f11_finance_ledger_entries$`,
  `DO $f11_finance_invoice_lines$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.column_name AS col, v.digits AS digits
    FROM information_schema.columns c
    JOIN (VALUES ('quantity',6),('unit_price',4),('tax_percent',6)) AS v(col, digits) ON v.col = c.column_name
    WHERE c.table_schema = current_schema() AND c.table_name = 'finance_invoice_lines' AND c.data_type = 'real'
  LOOP
    EXECUTE format('ALTER TABLE %I ALTER COLUMN %I TYPE double precision USING ROUND(%I::double precision::numeric, %s)::double precision', 'finance_invoice_lines', r.col, r.col, r.digits);
  END LOOP;
END
$f11_finance_invoice_lines$`,
  `DO $f11_finance_repayments$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.column_name AS col, v.digits AS digits
    FROM information_schema.columns c
    JOIN (VALUES ('amount',2)) AS v(col, digits) ON v.col = c.column_name
    WHERE c.table_schema = current_schema() AND c.table_name = 'finance_repayments' AND c.data_type = 'real'
  LOOP
    EXECUTE format('ALTER TABLE %I ALTER COLUMN %I TYPE double precision USING ROUND(%I::double precision::numeric, %s)::double precision', 'finance_repayments', r.col, r.col, r.digits);
  END LOOP;
END
$f11_finance_repayments$`,
  `DO $f11_finance_assets$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.column_name AS col, v.digits AS digits
    FROM information_schema.columns c
    JOIN (VALUES ('total_value',2),('purchased_value',2),('interest_rate',6),('salvage_value',2)) AS v(col, digits) ON v.col = c.column_name
    WHERE c.table_schema = current_schema() AND c.table_name = 'finance_assets' AND c.data_type = 'real'
  LOOP
    EXECUTE format('ALTER TABLE %I ALTER COLUMN %I TYPE double precision USING ROUND(%I::double precision::numeric, %s)::double precision', 'finance_assets', r.col, r.col, r.digits);
  END LOOP;
END
$f11_finance_assets$`,
  `DO $f11_finance_depreciation$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.column_name AS col, v.digits AS digits
    FROM information_schema.columns c
    JOIN (VALUES ('depreciation_amount',2),('accumulated_depreciation',2),('book_value',2)) AS v(col, digits) ON v.col = c.column_name
    WHERE c.table_schema = current_schema() AND c.table_name = 'finance_depreciation' AND c.data_type = 'real'
  LOOP
    EXECUTE format('ALTER TABLE %I ALTER COLUMN %I TYPE double precision USING ROUND(%I::double precision::numeric, %s)::double precision', 'finance_depreciation', r.col, r.col, r.digits);
  END LOOP;
END
$f11_finance_depreciation$`,
  `DO $f11_finance_asset_owners$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.column_name AS col, v.digits AS digits
    FROM information_schema.columns c
    JOIN (VALUES ('ownership_percent',6)) AS v(col, digits) ON v.col = c.column_name
    WHERE c.table_schema = current_schema() AND c.table_name = 'finance_asset_owners' AND c.data_type = 'real'
  LOOP
    EXECUTE format('ALTER TABLE %I ALTER COLUMN %I TYPE double precision USING ROUND(%I::double precision::numeric, %s)::double precision', 'finance_asset_owners', r.col, r.col, r.digits);
  END LOOP;
END
$f11_finance_asset_owners$`,
  `DO $f11_finance_recurring_rules$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.column_name AS col, v.digits AS digits
    FROM information_schema.columns c
    JOIN (VALUES ('amount',2),('interest_rate',6)) AS v(col, digits) ON v.col = c.column_name
    WHERE c.table_schema = current_schema() AND c.table_name = 'finance_recurring_rules' AND c.data_type = 'real'
  LOOP
    EXECUTE format('ALTER TABLE %I ALTER COLUMN %I TYPE double precision USING ROUND(%I::double precision::numeric, %s)::double precision', 'finance_recurring_rules', r.col, r.col, r.digits);
  END LOOP;
END
$f11_finance_recurring_rules$`,
  `DO $f11_finance_budgets$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.column_name AS col, v.digits AS digits
    FROM information_schema.columns c
    JOIN (VALUES ('monthly_limit',2)) AS v(col, digits) ON v.col = c.column_name
    WHERE c.table_schema = current_schema() AND c.table_name = 'finance_budgets' AND c.data_type = 'real'
  LOOP
    EXECUTE format('ALTER TABLE %I ALTER COLUMN %I TYPE double precision USING ROUND(%I::double precision::numeric, %s)::double precision', 'finance_budgets', r.col, r.col, r.digits);
  END LOOP;
END
$f11_finance_budgets$`,
  `DO $f11_finance_currency_rates$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.column_name AS col, v.digits AS digits
    FROM information_schema.columns c
    JOIN (VALUES ('rate_to_base',6)) AS v(col, digits) ON v.col = c.column_name
    WHERE c.table_schema = current_schema() AND c.table_name = 'finance_currency_rates' AND c.data_type = 'real'
  LOOP
    EXECUTE format('ALTER TABLE %I ALTER COLUMN %I TYPE double precision USING ROUND(%I::double precision::numeric, %s)::double precision', 'finance_currency_rates', r.col, r.col, r.digits);
  END LOOP;
END
$f11_finance_currency_rates$`,
  `DO $f11_finance_journal_lines$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.column_name AS col, v.digits AS digits
    FROM information_schema.columns c
    JOIN (VALUES ('debit',2),('credit',2)) AS v(col, digits) ON v.col = c.column_name
    WHERE c.table_schema = current_schema() AND c.table_name = 'finance_journal_lines' AND c.data_type = 'real'
  LOOP
    EXECUTE format('ALTER TABLE %I ALTER COLUMN %I TYPE double precision USING ROUND(%I::double precision::numeric, %s)::double precision', 'finance_journal_lines', r.col, r.col, r.digits);
  END LOOP;
END
$f11_finance_journal_lines$`,
  `DO $f11_finance_amortization$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.column_name AS col, v.digits AS digits
    FROM information_schema.columns c
    JOIN (VALUES ('principal_due',2),('interest_due',2),('total_due',2),('remaining_balance',2)) AS v(col, digits) ON v.col = c.column_name
    WHERE c.table_schema = current_schema() AND c.table_name = 'finance_amortization' AND c.data_type = 'real'
  LOOP
    EXECUTE format('ALTER TABLE %I ALTER COLUMN %I TYPE double precision USING ROUND(%I::double precision::numeric, %s)::double precision', 'finance_amortization', r.col, r.col, r.digits);
  END LOOP;
END
$f11_finance_amortization$`,
  `DO $f11_finance_goals$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.column_name AS col, v.digits AS digits
    FROM information_schema.columns c
    JOIN (VALUES ('target_amount',2),('current_amount',2)) AS v(col, digits) ON v.col = c.column_name
    WHERE c.table_schema = current_schema() AND c.table_name = 'finance_goals' AND c.data_type = 'real'
  LOOP
    EXECUTE format('ALTER TABLE %I ALTER COLUMN %I TYPE double precision USING ROUND(%I::double precision::numeric, %s)::double precision', 'finance_goals', r.col, r.col, r.digits);
  END LOOP;
END
$f11_finance_goals$`,
  `DO $f11_finance_net_worth_snapshots$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.column_name AS col, v.digits AS digits
    FROM information_schema.columns c
    JOIN (VALUES ('net_worth',2),('total_assets',2),('total_receivable',2),('total_payable',2),('total_borrowed',2),('total_lending',2),('total_invested',2)) AS v(col, digits) ON v.col = c.column_name
    WHERE c.table_schema = current_schema() AND c.table_name = 'finance_net_worth_snapshots' AND c.data_type = 'real'
  LOOP
    EXECUTE format('ALTER TABLE %I ALTER COLUMN %I TYPE double precision USING ROUND(%I::double precision::numeric, %s)::double precision', 'finance_net_worth_snapshots', r.col, r.col, r.digits);
  END LOOP;
END
$f11_finance_net_worth_snapshots$`,
  `DO $f11_finance_invoices$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.column_name AS col, v.digits AS digits
    FROM information_schema.columns c
    JOIN (VALUES ('amount',2),('paid_amount',2),('discount_value',6),('tax_rate',6)) AS v(col, digits) ON v.col = c.column_name
    WHERE c.table_schema = current_schema() AND c.table_name = 'finance_invoices' AND c.data_type = 'real'
  LOOP
    EXECUTE format('ALTER TABLE %I ALTER COLUMN %I TYPE double precision USING ROUND(%I::double precision::numeric, %s)::double precision', 'finance_invoices', r.col, r.col, r.digits);
  END LOOP;
END
$f11_finance_invoices$`,
  `DO $f11_finance_invoice_line_items$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.column_name AS col, v.digits AS digits
    FROM information_schema.columns c
    JOIN (VALUES ('quantity',6),('unit_price',4)) AS v(col, digits) ON v.col = c.column_name
    WHERE c.table_schema = current_schema() AND c.table_name = 'finance_invoice_line_items' AND c.data_type = 'real'
  LOOP
    EXECUTE format('ALTER TABLE %I ALTER COLUMN %I TYPE double precision USING ROUND(%I::double precision::numeric, %s)::double precision', 'finance_invoice_line_items', r.col, r.col, r.digits);
  END LOOP;
END
$f11_finance_invoice_line_items$`,
  `DO $f11_finance_payment_agreements$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.column_name AS col, v.digits AS digits
    FROM information_schema.columns c
    JOIN (VALUES ('amount',2)) AS v(col, digits) ON v.col = c.column_name
    WHERE c.table_schema = current_schema() AND c.table_name = 'finance_payment_agreements' AND c.data_type = 'real'
  LOOP
    EXECUTE format('ALTER TABLE %I ALTER COLUMN %I TYPE double precision USING ROUND(%I::double precision::numeric, %s)::double precision', 'finance_payment_agreements', r.col, r.col, r.digits);
  END LOOP;
END
$f11_finance_payment_agreements$`,
  // 124_telegram_bot_links.sql — per-bot Telegram binding (Phase 4)
  `CREATE TABLE IF NOT EXISTS telegram_bot_links (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    bot_key TEXT NOT NULL,
    chat_id TEXT NOT NULL,
    telegram_user_id TEXT NOT NULL,
    username TEXT,
    verified_at TIMESTAMP NOT NULL DEFAULT NOW(),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    last_activity_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE UNIQUE INDEX IF NOT EXISTS telegram_bot_links_user_bot_idx ON telegram_bot_links(user_id, bot_key)",
  "CREATE UNIQUE INDEX IF NOT EXISTS telegram_bot_links_bot_chat_idx ON telegram_bot_links(bot_key, chat_id)",
  // Phase 9: retire the never-configured 'new-bot' placeholder row (it was seeded with the
  // unused TELEGRAM_NEW_BOT_TOKEN and is not in the bot registry). Guarded so a row that
  // somehow has links is left alone; idempotent on every boot.
  "DELETE FROM telegram_bots WHERE bot_key = 'new-bot' AND NOT EXISTS (SELECT 1 FROM telegram_bot_links WHERE bot_key = 'new-bot')",
  "CREATE INDEX IF NOT EXISTS telegram_bot_links_user_id_idx ON telegram_bot_links(user_id)",
  `CREATE TABLE IF NOT EXISTS telegram_link_codes (
    id SERIAL PRIMARY KEY,
    bot_key TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    direction TEXT NOT NULL,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    chat_id TEXT,
    telegram_user_id TEXT,
    username TEXT,
    expires_at TIMESTAMP NOT NULL,
    consumed_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  "CREATE UNIQUE INDEX IF NOT EXISTS telegram_link_codes_bot_hash_idx ON telegram_link_codes(bot_key, code_hash)",
  "CREATE INDEX IF NOT EXISTS telegram_link_codes_expires_idx ON telegram_link_codes(expires_at)",
  `INSERT INTO service_table_ownership (service_key, table_name)
   VALUES ('telegram-gateway', 'telegram_bot_links'), ('telegram-gateway', 'telegram_link_codes')
   ON CONFLICT (service_key, table_name) DO NOTHING`,
  // 125_module_accounts.sql — W1-P1 per-module accounts + module UIDs (SYL-000001)
  `CREATE TABLE IF NOT EXISTS module_accounts (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  module TEXT NOT NULL,
  module_uid TEXT NOT NULL,
  seq INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  source TEXT NOT NULL DEFAULT 'signup',
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT module_accounts_module_chk CHECK (module IN ('sylo','ryft','fyra','verve','skarn','warde','wisp','zynth','okas')),
  CONSTRAINT module_accounts_status_chk CHECK (status IN ('active','suspended','closed')),
  CONSTRAINT module_accounts_source_chk CHECK (source IN ('backfill','signup','lazy','admin')),
  CONSTRAINT module_accounts_uid_chk CHECK (module_uid ~ '^[A-Z]{3}-[0-9]{6,}$')
)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS module_accounts_user_module_idx ON module_accounts(user_id, module)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS module_accounts_module_uid_idx ON module_accounts(module_uid)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS module_accounts_module_seq_idx ON module_accounts(module, seq)`,
  `CREATE INDEX IF NOT EXISTS module_accounts_user_id_idx ON module_accounts(user_id)`,
  `CREATE SEQUENCE IF NOT EXISTS module_uid_seq_sylo`,
  `CREATE SEQUENCE IF NOT EXISTS module_uid_seq_ryft`,
  `CREATE SEQUENCE IF NOT EXISTS module_uid_seq_fyra`,
  `CREATE SEQUENCE IF NOT EXISTS module_uid_seq_verve`,
  `CREATE SEQUENCE IF NOT EXISTS module_uid_seq_skarn`,
  `CREATE SEQUENCE IF NOT EXISTS module_uid_seq_warde`,
  `CREATE SEQUENCE IF NOT EXISTS module_uid_seq_wisp`,
  `CREATE SEQUENCE IF NOT EXISTS module_uid_seq_zynth`,
  `CREATE SEQUENCE IF NOT EXISTS module_uid_seq_okas`,
  `CREATE OR REPLACE FUNCTION ayzen_format_module_uid(p_prefix TEXT, p_seq BIGINT) RETURNS TEXT
LANGUAGE sql IMMUTABLE AS $$
  SELECT p_prefix || '-' || CASE WHEN p_seq > 999999 THEN p_seq::text ELSE lpad(p_seq::text, 6, '0') END
$$`,
  `CREATE OR REPLACE FUNCTION ayzen_provision_module_account(p_user_id INTEGER, p_module TEXT, p_source TEXT DEFAULT 'signup')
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
$$`,
  `INSERT INTO service_table_ownership (service_key, table_name)
VALUES ('identity', 'module_accounts')
ON CONFLICT (service_key, table_name) DO NOTHING`,
  // 126_module_credentials_sessions.sql — W1-P2 per-module credentials + per-module sessions
  `CREATE UNIQUE INDEX IF NOT EXISTS module_accounts_id_module_idx ON module_accounts(id, module)`,
  `CREATE TABLE IF NOT EXISTS module_credentials (
  id SERIAL PRIMARY KEY,
  module_account_id INTEGER NOT NULL,
  module TEXT NOT NULL,
  identifier TEXT NOT NULL,
  identifier_norm TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  password_updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  identifier_verified_at TIMESTAMP,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMP,
  last_login_at TIMESTAMP,
  mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  mfa_secret TEXT,
  mfa_enrolled_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT module_credentials_account_fk FOREIGN KEY (module_account_id, module) REFERENCES module_accounts(id, module) ON DELETE CASCADE,
  CONSTRAINT module_credentials_hash_chk CHECK (password_hash LIKE '$argon2id$%'),
  CONSTRAINT module_credentials_ident_chk CHECK (identifier_norm = lower(btrim(identifier_norm)) AND length(identifier_norm) BETWEEN 3 AND 254),
  CONSTRAINT module_credentials_mfa_chk CHECK (NOT mfa_enabled OR mfa_secret IS NOT NULL)
)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS module_credentials_account_idx ON module_credentials(module_account_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS module_credentials_module_ident_idx ON module_credentials(module, identifier_norm)`,
  `CREATE TABLE IF NOT EXISTS module_account_links (
  id SERIAL PRIMARY KEY,
  module_account_id INTEGER NOT NULL,
  module TEXT NOT NULL,
  ayzen_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  method TEXT NOT NULL,
  linked_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT module_account_links_account_fk FOREIGN KEY (module_account_id, module) REFERENCES module_accounts(id, module) ON DELETE CASCADE,
  CONSTRAINT module_account_links_method_chk CHECK (method IN ('backing','legacy_continue','oidc','explicit'))
)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS module_account_links_account_user_idx ON module_account_links(module_account_id, ayzen_user_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS module_account_links_user_module_idx ON module_account_links(ayzen_user_id, module)`,
  `CREATE INDEX IF NOT EXISTS module_account_links_account_idx ON module_account_links(module_account_id)`,
  `CREATE TABLE IF NOT EXISTS module_password_resets (
  id SERIAL PRIMARY KEY,
  module_account_id INTEGER NOT NULL,
  module TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  expires_at TIMESTAMP NOT NULL,
  used_at TIMESTAMP,
  requested_ip TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT module_password_resets_account_fk FOREIGN KEY (module_account_id, module) REFERENCES module_accounts(id, module) ON DELETE CASCADE
)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS module_password_resets_token_idx ON module_password_resets(token_hash)`,
  `CREATE INDEX IF NOT EXISTS module_password_resets_account_idx ON module_password_resets(module_account_id) WHERE used_at IS NULL`,
  `CREATE TABLE IF NOT EXISTS module_auth_events (
  id BIGSERIAL PRIMARY KEY,
  module TEXT NOT NULL,
  module_account_id INTEGER REFERENCES module_accounts(id) ON DELETE SET NULL,
  event TEXT NOT NULL,
  outcome TEXT NOT NULL,
  ip TEXT,
  user_agent TEXT,
  detail JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT module_auth_events_module_chk CHECK (module IN ('sylo','ryft','fyra','verve','skarn','warde','wisp','zynth','okas')),
  CONSTRAINT module_auth_events_event_chk CHECK (event IN ('signup','login','logout','continue','password_reset_requested','password_reset_completed')),
  CONSTRAINT module_auth_events_outcome_chk CHECK (outcome IN ('success','failure'))
)`,
  `CREATE INDEX IF NOT EXISTS module_auth_events_account_idx ON module_auth_events(module_account_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS module_auth_events_module_event_idx ON module_auth_events(module, event, created_at DESC)`,
  `ALTER TABLE user_sessions ADD COLUMN IF NOT EXISTS module TEXT NULL`,
  `ALTER TABLE user_sessions ADD COLUMN IF NOT EXISTS module_account_id INTEGER NULL`,
  `DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_sessions_module_chk') THEN
    ALTER TABLE user_sessions ADD CONSTRAINT user_sessions_module_chk CHECK (
      (module IS NULL AND module_account_id IS NULL)
      OR (module IS NOT NULL AND module_account_id IS NOT NULL AND module IN ('sylo','ryft','fyra','verve','skarn','warde','wisp','zynth','okas'))
    ) NOT VALID;
    ALTER TABLE user_sessions VALIDATE CONSTRAINT user_sessions_module_chk;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_sessions_module_account_fk') THEN
    ALTER TABLE user_sessions ADD CONSTRAINT user_sessions_module_account_fk
      FOREIGN KEY (module_account_id, module) REFERENCES module_accounts(id, module) ON DELETE CASCADE NOT VALID;
    ALTER TABLE user_sessions VALIDATE CONSTRAINT user_sessions_module_account_fk;
  END IF;
END
$$`,
  `CREATE INDEX IF NOT EXISTS idx_user_sessions_module_account ON user_sessions(module_account_id, revoked_at) WHERE module_account_id IS NOT NULL`,
  `INSERT INTO service_table_ownership (service_key, table_name)
VALUES ('identity', 'module_credentials'), ('identity', 'module_account_links'), ('identity', 'module_password_resets'), ('identity', 'module_auth_events')
ON CONFLICT (service_key, table_name) DO NOTHING`,
  // W1-P4 (migrations/127_module_oidc_audit_events.sql)
  `ALTER TABLE module_auth_events DROP CONSTRAINT IF EXISTS module_auth_events_event_chk`,
  `ALTER TABLE module_auth_events ADD CONSTRAINT module_auth_events_event_chk
  CHECK (event IN ('signup','login','logout','continue','password_reset_requested','password_reset_completed','oidc_login','link'))`,
  // W1-P5 (migrations/128_module_external_identities.sql)
  `CREATE TABLE IF NOT EXISTS module_external_identities (
  id SERIAL PRIMARY KEY,
  module_account_id INTEGER NOT NULL,
  module TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'clerk',
  external_id TEXT NOT NULL,
  email TEXT,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  last_login_at TIMESTAMP,
  CONSTRAINT module_external_identities_account_fk FOREIGN KEY (module_account_id, module) REFERENCES module_accounts(id, module) ON DELETE CASCADE,
  CONSTRAINT module_external_identities_module_chk CHECK (module IN ('sylo','ryft','fyra','verve','skarn','warde','wisp','zynth','okas')),
  CONSTRAINT module_external_identities_provider_chk CHECK (provider IN ('clerk')),
  CONSTRAINT module_external_identities_clerk_id_chk CHECK (provider <> 'clerk' OR external_id ~ '^user_[A-Za-z0-9]{8,64}$')
)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS module_external_identities_ext_idx ON module_external_identities(module, provider, external_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS module_external_identities_account_idx ON module_external_identities(module_account_id, provider)`,
  `ALTER TABLE module_auth_events DROP CONSTRAINT IF EXISTS module_auth_events_event_chk`,
  `ALTER TABLE module_auth_events ADD CONSTRAINT module_auth_events_event_chk
  CHECK (event IN ('signup','login','logout','continue','password_reset_requested','password_reset_completed','oidc_login','link','clerk_login','clerk_user_created','clerk_user_deleted'))`,
  `INSERT INTO service_table_ownership (service_key, table_name) VALUES ('identity', 'module_external_identities')
ON CONFLICT (service_key, table_name) DO NOTHING`,
  // migrations/129_module_auth_v2.sql — email codes, step-up, profiles for the module sign-in designs
  `CREATE TABLE IF NOT EXISTS module_otps (
  id SERIAL PRIMARY KEY,
  module TEXT NOT NULL,
  purpose TEXT NOT NULL,
  identifier_norm TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMP NOT NULL,
  used_at TIMESTAMP,
  requested_ip TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT module_otps_module_chk CHECK (module IN ('sylo','ryft','fyra','verve','skarn','warde','wisp','zynth','okas')),
  CONSTRAINT module_otps_purpose_chk CHECK (purpose IN ('signup','login','reset'))
)`,
  `CREATE INDEX IF NOT EXISTS module_otps_lookup_idx ON module_otps(module, purpose, identifier_norm, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS module_profiles (
  module_account_id INTEGER PRIMARY KEY,
  module TEXT NOT NULL,
  username TEXT,
  username_norm TEXT,
  first_name TEXT,
  last_name TEXT,
  display_name TEXT,
  location TEXT,
  bio TEXT,
  links JSONB NOT NULL DEFAULT '{}'::jsonb,
  extra JSONB NOT NULL DEFAULT '{}'::jsonb,
  referral_code_used TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT module_profiles_account_fk FOREIGN KEY (module_account_id, module) REFERENCES module_accounts(id, module) ON DELETE CASCADE,
  CONSTRAINT module_profiles_username_chk CHECK (username_norm IS NULL OR username_norm ~ '^[a-z0-9._]{3,30}$')
)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS module_profiles_username_idx ON module_profiles(module, username_norm) WHERE username_norm IS NOT NULL`,
  "ALTER TABLE module_profiles ADD COLUMN IF NOT EXISTS mail_local TEXT",
  "ALTER TABLE module_profiles DROP CONSTRAINT IF EXISTS module_profiles_mail_chk",
  `ALTER TABLE module_profiles ADD CONSTRAINT module_profiles_mail_chk CHECK (mail_local IS NULL OR mail_local ~ '^[a-z0-9._-]{3,30}$')`,
  "CREATE UNIQUE INDEX IF NOT EXISTS module_profiles_mail_idx ON module_profiles(module, mail_local) WHERE mail_local IS NOT NULL",
  `ALTER TABLE module_auth_events DROP CONSTRAINT IF EXISTS module_auth_events_event_chk`,
  `ALTER TABLE module_auth_events ADD CONSTRAINT module_auth_events_event_chk
  CHECK (event IN ('signup','login','logout','continue','password_reset_requested','password_reset_completed','oidc_login','link','clerk_login','clerk_user_created','clerk_user_deleted','step_up','profile_updated'))`,
  `INSERT INTO service_table_ownership (service_key, table_name) VALUES ('identity', 'module_otps'), ('identity', 'module_profiles')
ON CONFLICT (service_key, table_name) DO NOTHING`,
  // migrations/130_module_passkeys.sql — WebAuthn passkeys for module accounts
  `CREATE TABLE IF NOT EXISTS module_passkeys (
  id SERIAL PRIMARY KEY,
  module_account_id INTEGER NOT NULL,
  module TEXT NOT NULL,
  credential_id TEXT NOT NULL,
  public_key TEXT NOT NULL,
  counter BIGINT NOT NULL DEFAULT 0,
  device_type TEXT NOT NULL DEFAULT 'singleDevice',
  backed_up BOOLEAN NOT NULL DEFAULT FALSE,
  transports TEXT,
  name TEXT NOT NULL DEFAULT 'Passkey',
  last_used_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT module_passkeys_account_fk FOREIGN KEY (module_account_id, module) REFERENCES module_accounts(id, module) ON DELETE CASCADE
)`,
  "CREATE UNIQUE INDEX IF NOT EXISTS module_passkeys_credential_idx ON module_passkeys(module, credential_id)",
  "CREATE INDEX IF NOT EXISTS module_passkeys_account_idx ON module_passkeys(module_account_id)",
  `INSERT INTO service_table_ownership (service_key, table_name) VALUES ('identity', 'module_passkeys')
ON CONFLICT (service_key, table_name) DO NOTHING`,
  // migrations/131_sylo_credit.sql — Sylo credit storefront (AZN orders, payment methods, price list)
  `CREATE TABLE IF NOT EXISTS sylo_payment_methods (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('bkash','nagad','binance','wallet')),
  label TEXT,
  account TEXT NOT NULL,
  network TEXT,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS sylo_payment_methods_unique_idx ON sylo_payment_methods(user_id, kind, account)`,
  `CREATE INDEX IF NOT EXISTS sylo_payment_methods_user_idx ON sylo_payment_methods(user_id)`,
  `CREATE TABLE IF NOT EXISTS sylo_credit_pricing (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  price_usd NUMERIC(12,6) NOT NULL DEFAULT 0.01,
  price_bdt NUMERIC(12,4) NOT NULL DEFAULT 1.27,
  min_azn INTEGER NOT NULL DEFAULT 100,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
)`,
  `INSERT INTO sylo_credit_pricing (id, price_usd, price_bdt, min_azn) VALUES (1, 0.01, 1.27, 100)
ON CONFLICT (id) DO NOTHING`,
  `CREATE TABLE IF NOT EXISTS sylo_credit_orders (
  id SERIAL PRIMARY KEY,
  order_no TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL,
  azn_amount NUMERIC(18,4) NOT NULL CHECK (azn_amount > 0),
  unit_price_usd NUMERIC(12,6) NOT NULL,
  unit_price_bdt NUMERIC(12,4) NOT NULL,
  total_usd NUMERIC(18,4) NOT NULL,
  total_bdt NUMERIC(18,2) NOT NULL,
  pay_kind TEXT NOT NULL CHECK (pay_kind IN ('bkash','nagad','binance','wallet')),
  pay_account TEXT NOT NULL,
  payment_method_id INTEGER,
  reference_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  admin_note TEXT,
  approved_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS sylo_credit_orders_reference_idx ON sylo_credit_orders(pay_kind, reference_id)`,
  `CREATE INDEX IF NOT EXISTS sylo_credit_orders_user_idx ON sylo_credit_orders(user_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS sylo_credit_orders_pending_idx ON sylo_credit_orders(created_at) WHERE status = 'pending'`,
  `INSERT INTO service_table_ownership (service_key, table_name) VALUES
  ('vault', 'sylo_payment_methods'), ('vault', 'sylo_credit_pricing'), ('vault', 'sylo_credit_orders')
ON CONFLICT (service_key, table_name) DO NOTHING`,
  // 132_coaching_foundation
  `CREATE TABLE IF NOT EXISTS coaching_plans (
  key TEXT PRIMARY KEY,
  student_limit INTEGER NOT NULL CHECK (student_limit > 0),
  price_bdt INTEGER NOT NULL CHECK (price_bdt >= 0),
  extra_student_price_bdt INTEGER NOT NULL DEFAULT 20
)`,
  `INSERT INTO coaching_plans (key, student_limit, price_bdt, extra_student_price_bdt) VALUES
  ('starter', 50, 800, 20), ('standard', 100, 1500, 20), ('growth', 200, 3000, 20), ('pro', 300, 4500, 20)
ON CONFLICT (key) DO NOTHING`,
  `CREATE TABLE IF NOT EXISTS coaching_workspaces (
  id SERIAL PRIMARY KEY,
  owner_user_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  plan_key TEXT NOT NULL DEFAULT 'starter' REFERENCES coaching_plans(key),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused')),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS coaching_workspaces_owner_idx ON coaching_workspaces(owner_user_id)`,
  `CREATE TABLE IF NOT EXISTS coaching_members (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner','assistant')),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS coaching_members_unique_idx ON coaching_members(workspace_id, user_id)`,
  `CREATE INDEX IF NOT EXISTS coaching_members_user_idx ON coaching_members(user_id)`,
  // 133_coaching_batches
  `CREATE TABLE IF NOT EXISTS coaching_batches (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  subject TEXT NOT NULL,
  class_level TEXT NOT NULL,
  class_days TEXT[] NOT NULL,
  start_time TEXT NOT NULL CHECK (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  end_time TEXT NOT NULL CHECK (end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  location TEXT,
  capacity INTEGER NOT NULL CHECK (capacity BETWEEN 1 AND 500),
  monthly_fee INTEGER NOT NULL DEFAULT 0 CHECK (monthly_fee >= 0),
  institution_type TEXT NOT NULL DEFAULT 'mixed' CHECK (institution_type IN ('specific','mixed')),
  institution_names TEXT[] NOT NULL DEFAULT '{}',
  curriculum_type TEXT NOT NULL DEFAULT 'mixed' CHECK (curriculum_type IN ('specific','mixed')),
  curriculum_values TEXT[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  archived_at TIMESTAMP,
  created_by INTEGER NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CHECK (end_time > start_time),
  CHECK (cardinality(class_days) >= 1),
  CHECK (class_days <@ ARRAY['sat','sun','mon','tue','wed','thu','fri']::text[])
)`,
  `CREATE INDEX IF NOT EXISTS coaching_batches_workspace_idx ON coaching_batches(workspace_id, status)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS coaching_batches_active_name_idx
  ON coaching_batches(workspace_id, lower(name)) WHERE status = 'active'`,
  `INSERT INTO service_table_ownership (service_key, table_name) VALUES
  ('coaching', 'coaching_plans'), ('coaching', 'coaching_workspaces'),
  ('coaching', 'coaching_members'), ('coaching', 'coaching_batches')
ON CONFLICT (service_key, table_name) DO NOTHING`,
  // 134_coaching_students
  `CREATE TABLE IF NOT EXISTS coaching_students (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  nickname TEXT,
  school_college TEXT,
  curriculum TEXT,
  father_name TEXT,
  mother_name TEXT,
  address TEXT,
  residential_address TEXT,
  created_by INTEGER NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
)`,
  `CREATE INDEX IF NOT EXISTS coaching_students_workspace_name_idx ON coaching_students(workspace_id, lower(full_name))`,
  `CREATE TABLE IF NOT EXISTS coaching_guardians (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES coaching_students(id) ON DELETE CASCADE,
  name TEXT,
  phone TEXT NOT NULL CHECK (phone ~ '^[+]8801[3-9][0-9]{8}$'),
  relation TEXT NOT NULL DEFAULT 'father' CHECK (relation IN ('father','mother','other')),
  whatsapp_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
  opted_in_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
)`,
  `CREATE INDEX IF NOT EXISTS coaching_guardians_student_idx ON coaching_guardians(student_id)`,
  `CREATE INDEX IF NOT EXISTS coaching_guardians_phone_idx ON coaching_guardians(workspace_id, phone)`,
  `CREATE TABLE IF NOT EXISTS coaching_enrollments (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  batch_id INTEGER NOT NULL REFERENCES coaching_batches(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES coaching_students(id) ON DELETE CASCADE,
  fee_override INTEGER CHECK (fee_override IS NULL OR fee_override >= 0),
  joined_at DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','dropped')),
  left_at TIMESTAMP,
  created_by INTEGER NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS coaching_enrollments_active_idx ON coaching_enrollments(batch_id, student_id) WHERE status = 'active'`,
  `CREATE INDEX IF NOT EXISTS coaching_enrollments_batch_idx ON coaching_enrollments(batch_id, status)`,
  `CREATE INDEX IF NOT EXISTS coaching_enrollments_student_idx ON coaching_enrollments(workspace_id, student_id)`,
  `INSERT INTO service_table_ownership (service_key, table_name) VALUES
  ('coaching', 'coaching_students'), ('coaching', 'coaching_guardians'), ('coaching', 'coaching_enrollments')
ON CONFLICT (service_key, table_name) DO NOTHING`,
  // 135_coaching_syllabus
  `CREATE TABLE IF NOT EXISTS coaching_batch_topics (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  batch_id INTEGER NOT NULL REFERENCES coaching_batches(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 160),
  position INTEGER NOT NULL CHECK (position >= 1),
  planned_classes INTEGER NOT NULL DEFAULT 1 CHECK (planned_classes BETWEEN 1 AND 60),
  planned_start DATE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','in_progress','done')),
  completed_at TIMESTAMP,
  created_by INTEGER NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CHECK ((status = 'done') = (completed_at IS NOT NULL))
)`,
  `CREATE INDEX IF NOT EXISTS coaching_batch_topics_batch_idx ON coaching_batch_topics(batch_id, position)`,
  `CREATE TABLE IF NOT EXISTS coaching_class_sessions (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  batch_id INTEGER NOT NULL REFERENCES coaching_batches(id) ON DELETE CASCADE,
  session_date DATE NOT NULL,
  target_topic_id INTEGER REFERENCES coaching_batch_topics(id) ON DELETE SET NULL,
  taught_topic_id INTEGER REFERENCES coaching_batch_topics(id) ON DELETE SET NULL,
  topic_completed BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','held','cancelled')),
  note TEXT CHECK (note IS NULL OR char_length(note) <= 500),
  held_at TIMESTAMP,
  created_by INTEGER NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS coaching_class_sessions_batch_date_idx ON coaching_class_sessions(batch_id, session_date)`,
  `CREATE INDEX IF NOT EXISTS coaching_class_sessions_taught_idx ON coaching_class_sessions(taught_topic_id) WHERE taught_topic_id IS NOT NULL`,
  `INSERT INTO service_table_ownership (service_key, table_name) VALUES
  ('coaching', 'coaching_batch_topics'), ('coaching', 'coaching_class_sessions')
ON CONFLICT (service_key, table_name) DO NOTHING`,
  // 136_coaching_attendance
  `CREATE TABLE IF NOT EXISTS coaching_attendance (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  session_id INTEGER NOT NULL REFERENCES coaching_class_sessions(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES coaching_students(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('present','absent','late')),
  minutes_late INTEGER CHECK (minutes_late IS NULL OR minutes_late BETWEEN 1 AND 180),
  marked_by INTEGER NOT NULL,
  marked_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CHECK ((status = 'late') = (minutes_late IS NOT NULL))
)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS coaching_attendance_session_student_idx ON coaching_attendance(session_id, student_id)`,
  `CREATE INDEX IF NOT EXISTS coaching_attendance_student_idx ON coaching_attendance(workspace_id, student_id)`,
  `CREATE TABLE IF NOT EXISTS coaching_alert_queue (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  attendance_id INTEGER NOT NULL REFERENCES coaching_attendance(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('absent','late')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','cancelled')),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS coaching_alert_queue_attendance_kind_idx ON coaching_alert_queue(attendance_id, kind)`,
  `CREATE INDEX IF NOT EXISTS coaching_alert_queue_status_idx ON coaching_alert_queue(workspace_id, status)`,
  `INSERT INTO service_table_ownership (service_key, table_name) VALUES
  ('coaching', 'coaching_attendance'), ('coaching', 'coaching_alert_queue')
ON CONFLICT (service_key, table_name) DO NOTHING`,
  // 137_coaching_payments
  `CREATE TABLE IF NOT EXISTS coaching_payment_settings (
  workspace_id INTEGER PRIMARY KEY REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  invoice_due_day INTEGER NOT NULL DEFAULT 10 CHECK (invoice_due_day BETWEEN 1 AND 28),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
)`,
  `CREATE TABLE IF NOT EXISTS coaching_invoices (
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
)`,
  // (151_coaching_invoice_void_reissue) One live invoice per (batch, student, period); void rows no longer occupy the slot.
  `DROP INDEX IF EXISTS coaching_invoices_batch_student_period_idx`,
  `CREATE UNIQUE INDEX IF NOT EXISTS coaching_invoices_batch_student_period_active_idx ON coaching_invoices(batch_id, student_id, period) WHERE status <> 'void'`,
  `CREATE INDEX IF NOT EXISTS coaching_invoices_workspace_status_due_idx ON coaching_invoices(workspace_id, status, due_at)`,
  `CREATE INDEX IF NOT EXISTS coaching_invoices_workspace_period_idx ON coaching_invoices(workspace_id, period)`,
  `CREATE INDEX IF NOT EXISTS coaching_invoices_student_idx ON coaching_invoices(workspace_id, student_id)`,
  // (152_okas_load_foundations) Sessions are queried by workspace + date on every Okas page load
  // (console summary series/absence rollup, portal timetable). Without this the planner seq-scans
  // every workspace's sessions and filters afterwards.
  `CREATE INDEX IF NOT EXISTS coaching_class_sessions_workspace_date_idx ON coaching_class_sessions(workspace_id, session_date)`,
  `CREATE TABLE IF NOT EXISTS coaching_payments (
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
)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS coaching_payments_one_open_claim_idx ON coaching_payments(invoice_id) WHERE status = 'claimed'`,
  `CREATE UNIQUE INDEX IF NOT EXISTS coaching_payments_gateway_ref_idx ON coaching_payments(method, gateway_ref) WHERE gateway_ref IS NOT NULL`,
  `CREATE INDEX IF NOT EXISTS coaching_payments_workspace_status_idx ON coaching_payments(workspace_id, status, claimed_at)`,
  `CREATE INDEX IF NOT EXISTS coaching_payments_invoice_idx ON coaching_payments(invoice_id)`,
  `INSERT INTO service_table_ownership (service_key, table_name) VALUES
  ('coaching', 'coaching_payment_settings'), ('coaching', 'coaching_invoices'), ('coaching', 'coaching_payments')
ON CONFLICT (service_key, table_name) DO NOTHING`,
  // OKAS module: uid sequence/prefix and the module CHECK lists learn about 'okas'
  `CREATE SEQUENCE IF NOT EXISTS module_uid_seq_okas`,
  `CREATE OR REPLACE FUNCTION ayzen_provision_module_account(p_user_id INTEGER, p_module TEXT, p_source TEXT DEFAULT 'signup')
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
$$`,
  `ALTER TABLE module_accounts DROP CONSTRAINT IF EXISTS module_accounts_module_chk`,
  `ALTER TABLE module_accounts ADD CONSTRAINT module_accounts_module_chk CHECK (module IN ('sylo','ryft','fyra','verve','skarn','warde','wisp','zynth','okas'))`,
  `ALTER TABLE module_auth_events DROP CONSTRAINT IF EXISTS module_auth_events_module_chk`,
  `ALTER TABLE module_auth_events ADD CONSTRAINT module_auth_events_module_chk CHECK (module IN ('sylo','ryft','fyra','verve','skarn','warde','wisp','zynth','okas'))`,
  `ALTER TABLE module_external_identities DROP CONSTRAINT IF EXISTS module_external_identities_module_chk`,
  `ALTER TABLE module_external_identities ADD CONSTRAINT module_external_identities_module_chk CHECK (module IN ('sylo','ryft','fyra','verve','skarn','warde','wisp','zynth','okas'))`,
  `ALTER TABLE module_otps DROP CONSTRAINT IF EXISTS module_otps_module_chk`,
  `ALTER TABLE module_otps ADD CONSTRAINT module_otps_module_chk CHECK (module IN ('sylo','ryft','fyra','verve','skarn','warde','wisp','zynth','okas'))`,
  `ALTER TABLE user_sessions DROP CONSTRAINT IF EXISTS user_sessions_module_chk`,
  `ALTER TABLE user_sessions ADD CONSTRAINT user_sessions_module_chk CHECK ((module IS NULL AND module_account_id IS NULL) OR (module IS NOT NULL AND module_account_id IS NOT NULL AND module IN ('sylo','ryft','fyra','verve','skarn','warde','wisp','zynth','okas')))`,
  // Activity log: where each event came from (device label, geo from the edge headers, IP).
  "ALTER TABLE vault_activity_log ADD COLUMN IF NOT EXISTS device TEXT",
  "ALTER TABLE vault_activity_log ADD COLUMN IF NOT EXISTS location TEXT",
  "ALTER TABLE vault_activity_log ADD COLUMN IF NOT EXISTS ip TEXT",
  // Developer keys: per-module ownership ('' = shared / legacy).
  "ALTER TABLE api_keys ADD COLUMN IF NOT EXISTS module TEXT NOT NULL DEFAULT ''",

  // Phase 4B/5: guardian messaging outbox + inbound replies (migration 139).
  `-- Phase 5: guardian messaging outbox, inbound replies.
-- One row per message we owe a guardian; dedupe_key makes the sweep idempotent.

CREATE TABLE IF NOT EXISTS coaching_messages (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  student_id INTEGER REFERENCES coaching_students(id) ON DELETE CASCADE,
  guardian_id INTEGER REFERENCES coaching_guardians(id) ON DELETE SET NULL,
  invoice_id INTEGER REFERENCES coaching_invoices(id) ON DELETE SET NULL,
  alert_id INTEGER REFERENCES coaching_alert_queue(id) ON DELETE SET NULL,
  channel TEXT NOT NULL DEFAULT 'whatsapp',
  template TEXT NOT NULL,
  to_phone TEXT,
  body TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'queued',
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMP NOT NULL DEFAULT NOW(),
  last_error TEXT,
  provider_message_id TEXT,
  dedupe_key TEXT,
  sent_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  ALTER TABLE coaching_messages DROP CONSTRAINT IF EXISTS coaching_messages_channel_chk;
  ALTER TABLE coaching_messages ADD CONSTRAINT coaching_messages_channel_chk
    CHECK (channel IN ('whatsapp', 'sms', 'log'));
  ALTER TABLE coaching_messages DROP CONSTRAINT IF EXISTS coaching_messages_status_chk;
  ALTER TABLE coaching_messages ADD CONSTRAINT coaching_messages_status_chk
    CHECK (status IN ('queued', 'sending', 'sent', 'failed', 'skipped'));
  ALTER TABLE coaching_messages DROP CONSTRAINT IF EXISTS coaching_messages_attempts_chk;
  ALTER TABLE coaching_messages ADD CONSTRAINT coaching_messages_attempts_chk
    CHECK (attempts >= 0);
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS coaching_messages_dedupe_uq
  ON coaching_messages (workspace_id, dedupe_key);
CREATE INDEX IF NOT EXISTS coaching_messages_drain_idx
  ON coaching_messages (status, next_attempt_at);
CREATE INDEX IF NOT EXISTS coaching_messages_student_idx
  ON coaching_messages (workspace_id, student_id, created_at DESC);

CREATE TABLE IF NOT EXISTS coaching_whatsapp_inbound (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER REFERENCES coaching_workspaces(id) ON DELETE SET NULL,
  from_phone TEXT NOT NULL,
  body TEXT NOT NULL,
  intent TEXT,
  outcome TEXT,
  provider_message_id TEXT,
  guardian_id INTEGER REFERENCES coaching_guardians(id) ON DELETE SET NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS coaching_inbound_provider_uq
  ON coaching_whatsapp_inbound (provider_message_id);
CREATE INDEX IF NOT EXISTS coaching_inbound_phone_idx
  ON coaching_whatsapp_inbound (from_phone, created_at DESC);

-- Gateway payments (Phase 4b) reuse coaching_payments; migration 137 already owns the (method, gateway_ref)
-- idempotency index, so nothing is added here.

INSERT INTO service_table_ownership (service_key, table_name) VALUES
  ('coaching', 'coaching_messages'), ('coaching', 'coaching_whatsapp_inbound')
ON CONFLICT (service_key, table_name) DO NOTHING;`,

  // Phase 6: tests, marks and derived topic mastery (migration 140).
  `-- Phase 6: tests, marks, results files and derived topic mastery.

CREATE TABLE IF NOT EXISTS coaching_tests (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  batch_id INTEGER NOT NULL REFERENCES coaching_batches(id) ON DELETE CASCADE,
  topic_id INTEGER REFERENCES coaching_batch_topics(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  test_date TEXT NOT NULL,
  max_marks INTEGER NOT NULL,
  created_by INTEGER NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  ALTER TABLE coaching_tests DROP CONSTRAINT IF EXISTS coaching_tests_max_marks_chk;
  ALTER TABLE coaching_tests ADD CONSTRAINT coaching_tests_max_marks_chk
    CHECK (max_marks BETWEEN 1 AND 1000);
  ALTER TABLE coaching_tests DROP CONSTRAINT IF EXISTS coaching_tests_title_chk;
  ALTER TABLE coaching_tests ADD CONSTRAINT coaching_tests_title_chk
    CHECK (btrim(title) <> '');
END
$$;

CREATE INDEX IF NOT EXISTS coaching_tests_batch_idx
  ON coaching_tests (workspace_id, batch_id, test_date DESC);

CREATE TABLE IF NOT EXISTS coaching_test_results (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  test_id INTEGER NOT NULL REFERENCES coaching_tests(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES coaching_students(id) ON DELETE CASCADE,
  marks NUMERIC(6,2),
  note TEXT,
  file_url TEXT,
  file_name TEXT,
  entered_by INTEGER NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  ALTER TABLE coaching_test_results DROP CONSTRAINT IF EXISTS coaching_test_results_marks_chk;
  ALTER TABLE coaching_test_results ADD CONSTRAINT coaching_test_results_marks_chk
    CHECK (marks IS NULL OR marks >= 0);
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS coaching_test_results_uq
  ON coaching_test_results (test_id, student_id);
CREATE INDEX IF NOT EXISTS coaching_test_results_student_idx
  ON coaching_test_results (workspace_id, student_id);

CREATE TABLE IF NOT EXISTS coaching_topic_mastery (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES coaching_students(id) ON DELETE CASCADE,
  topic_id INTEGER NOT NULL REFERENCES coaching_batch_topics(id) ON DELETE CASCADE,
  mastery_pct INTEGER NOT NULL,
  sample_count INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'tests',
  measured_at TIMESTAMP NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  ALTER TABLE coaching_topic_mastery DROP CONSTRAINT IF EXISTS coaching_topic_mastery_pct_chk;
  ALTER TABLE coaching_topic_mastery ADD CONSTRAINT coaching_topic_mastery_pct_chk
    CHECK (mastery_pct BETWEEN 0 AND 100);
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS coaching_topic_mastery_uq
  ON coaching_topic_mastery (student_id, topic_id);

INSERT INTO service_table_ownership (service_key, table_name) VALUES
  ('coaching', 'coaching_tests'), ('coaching', 'coaching_test_results'), ('coaching', 'coaching_topic_mastery')
ON CONFLICT (service_key, table_name) DO NOTHING;`,
  // Public receipt links for KYC and Game accounts (possession-is-auth, like local_accounts.receipt_token).
  "ALTER TABLE kyc_entries ADD COLUMN IF NOT EXISTS receipt_token TEXT",
  "CREATE UNIQUE INDEX IF NOT EXISTS kyc_entries_receipt_token_idx ON kyc_entries(receipt_token) WHERE receipt_token IS NOT NULL",
  "ALTER TABLE game_entries ADD COLUMN IF NOT EXISTS receipt_token TEXT",
  "CREATE UNIQUE INDEX IF NOT EXISTS game_entries_receipt_token_idx ON game_entries(receipt_token) WHERE receipt_token IS NOT NULL",

  // ── 141_coaching_billing ────────────────────────────────────────────────
  // Phase 8: a workspace's current subscription + the monthly bills it
  // produces. Nothing here touches existing rows — new tables only, safe to
  // run against the live BETA 2 database.
  `CREATE TABLE IF NOT EXISTS coaching_subscriptions (
    id SERIAL PRIMARY KEY,
    workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
    plan_key TEXT NOT NULL REFERENCES coaching_plans(key),
    status TEXT NOT NULL DEFAULT 'active',
    period_start DATE NOT NULL,
    period_end DATE NOT NULL,
    students_billed INTEGER NOT NULL DEFAULT 0,
    amount_bdt INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  // one live subscription per workspace
  `CREATE UNIQUE INDEX IF NOT EXISTS coaching_subscriptions_live_uq
    ON coaching_subscriptions(workspace_id) WHERE status = 'active'`,
  `CREATE TABLE IF NOT EXISTS coaching_bills (
    id SERIAL PRIMARY KEY,
    workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
    period_start DATE NOT NULL,
    period_end DATE NOT NULL,
    student_count INTEGER NOT NULL DEFAULT 0,
    base_bdt INTEGER NOT NULL DEFAULT 0,
    extra_bdt INTEGER NOT NULL DEFAULT 0,
    total_bdt INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'due',
    due_on DATE,
    paid_at TIMESTAMP,
    note TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS coaching_bills_period_uq ON coaching_bills(workspace_id, period_start)`,
  `CREATE INDEX IF NOT EXISTS coaching_bills_ws_idx ON coaching_bills(workspace_id, status)`,

  // ── 141_coaching_audit_privacy ──────────────────────────────────────────
  // Phase 9: who changed a student record (roadmap §5.4), guardian messaging
  // opt-in history (§5.7) and the data export/delete queue.
  `CREATE TABLE IF NOT EXISTS coaching_audit_log (
    id SERIAL PRIMARY KEY,
    workspace_id INTEGER NOT NULL,
    actor_user_id INTEGER,
    action TEXT NOT NULL,
    entity TEXT NOT NULL,
    entity_id INTEGER,
    meta JSONB NOT NULL DEFAULT '{}'::jsonb,
    ip TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS coaching_audit_ws_idx ON coaching_audit_log(workspace_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS coaching_audit_entity_idx ON coaching_audit_log(entity, entity_id)`,
  `CREATE TABLE IF NOT EXISTS coaching_consents (
    id SERIAL PRIMARY KEY,
    workspace_id INTEGER NOT NULL,
    guardian_id INTEGER NOT NULL REFERENCES coaching_guardians(id) ON DELETE CASCADE,
    channel TEXT NOT NULL DEFAULT 'whatsapp',
    status TEXT NOT NULL DEFAULT 'opted_out',
    source TEXT,
    note TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS coaching_consents_uq ON coaching_consents(guardian_id, channel)`,
  `CREATE TABLE IF NOT EXISTS coaching_data_requests (
    id SERIAL PRIMARY KEY,
    workspace_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL REFERENCES coaching_students(id) ON DELETE CASCADE,
    kind TEXT NOT NULL DEFAULT 'export',
    status TEXT NOT NULL DEFAULT 'pending',
    requested_by INTEGER,
    note TEXT,
    requested_at TIMESTAMP NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS coaching_data_requests_ws_idx ON coaching_data_requests(workspace_id, status)`,
  // Sidebar "Notes" (§5.2) — teacher notes pinned to a student or batch.
  `CREATE TABLE IF NOT EXISTS coaching_notes (
    id SERIAL PRIMARY KEY,
    workspace_id INTEGER NOT NULL,
    batch_id INTEGER,
    student_id INTEGER,
    body TEXT NOT NULL,
    pinned TEXT NOT NULL DEFAULT 'no',
    author_user_id INTEGER,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS coaching_notes_ws_idx ON coaching_notes(workspace_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS coaching_notes_student_idx ON coaching_notes(student_id)`,
  `INSERT INTO service_table_ownership (service_key, table_name) VALUES
    ('coaching', 'coaching_notes'),
    ('coaching', 'coaching_subscriptions'), ('coaching', 'coaching_bills'),
    ('coaching', 'coaching_audit_log'), ('coaching', 'coaching_consents'),
    ('coaching', 'coaching_data_requests')
  ON CONFLICT (service_key, table_name) DO NOTHING;`,
  // ── 142_okass_student_portal ────────────────────────────────────────────
  // Student-facing portal. Additive only: one nullable link column on students
  // and a visibility switch on notes (default private, so every existing note
  // stays hidden until a teacher publishes it). Safe to run on live BETA 2.
  `ALTER TABLE coaching_students ADD COLUMN IF NOT EXISTS portal_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL`,
  `CREATE UNIQUE INDEX IF NOT EXISTS coaching_students_portal_user_uq
    ON coaching_students(portal_user_id) WHERE portal_user_id IS NOT NULL`,
  `ALTER TABLE coaching_notes ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'private'`,
  `ALTER TABLE coaching_notes ADD COLUMN IF NOT EXISTS title TEXT`,
  `CREATE INDEX IF NOT EXISTS coaching_notes_student_visibility_idx
    ON coaching_notes(student_id, visibility)`,

  // ── 143_okass_student_link_codes ────────────────────────────────────────
  // Typed redeem-code linking. Kept alongside 144 so the routes committed in
  // PR #45 keep working for any workspace that already used them; the portal
  // UI now leads with one-time invite links instead. Stores the HMAC of a
  // code, never the code.
  `CREATE TABLE IF NOT EXISTS coaching_student_link_codes (
    id SERIAL PRIMARY KEY,
    workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
    student_id INTEGER NOT NULL REFERENCES coaching_students(id) ON DELETE CASCADE,
    code_hash TEXT NOT NULL,
    created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ,
    consumed_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    revoked_at TIMESTAMPTZ,
    revoked_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT coaching_student_link_codes_hash_uq UNIQUE (code_hash)
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS coaching_student_link_codes_live_uq
    ON coaching_student_link_codes (student_id)
    WHERE consumed_at IS NULL AND revoked_at IS NULL`,
  `CREATE INDEX IF NOT EXISTS coaching_student_link_codes_student_idx
    ON coaching_student_link_codes (student_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS coaching_student_link_codes_expiry_idx
    ON coaching_student_link_codes (expires_at)`,

  // ── 144_okass_student_invites ───────────────────────────────────────────
  // One-time INVITE LINK student linking (replaces the typed redeem code that
  // was drafted earlier in this branch and never applied anywhere). Additive
  // only: one new table, no existing row touched. Stores the HMAC of the link
  // token, never the token, and the email the student themselves typed.
  `CREATE TABLE IF NOT EXISTS coaching_student_invites (
    id SERIAL PRIMARY KEY,
    workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
    student_id INTEGER NOT NULL REFERENCES coaching_students(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL,
    created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ,
    consumed_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    claimed_email TEXT,
    revoked_at TIMESTAMPTZ,
    revoked_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT coaching_student_invites_hash_uq UNIQUE (token_hash)
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS coaching_student_invites_live_uq
    ON coaching_student_invites (student_id)
    WHERE consumed_at IS NULL AND revoked_at IS NULL`,
  `CREATE INDEX IF NOT EXISTS coaching_student_invites_student_idx
    ON coaching_student_invites (student_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS coaching_student_invites_expiry_idx
    ON coaching_student_invites (expires_at)`,
  `INSERT INTO service_table_ownership (service_key, table_name) VALUES
    ('coaching', 'coaching_student_invites')
  ON CONFLICT (service_key, table_name) DO NOTHING;`,

  // ── 145_okass_console_ops ───────────────────────────────────────────────
  // Batch/student console round: absence notice, backup class request, the
  // owner's tier list (price/limit may be NULL = not settled yet), per-workspace
  // tier overrides and support tickets. New tables only; existing rows untouched.
  `CREATE TABLE IF NOT EXISTS coaching_absence_requests (
    id SERIAL PRIMARY KEY,
    workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
    student_id INTEGER NOT NULL REFERENCES coaching_students(id) ON DELETE CASCADE,
    batch_id INTEGER REFERENCES coaching_batches(id) ON DELETE SET NULL,
    from_date DATE NOT NULL,
    to_date DATE NOT NULL,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    decided_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    decided_at TIMESTAMPTZ,
    decision_note TEXT,
    created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS coaching_absence_requests_ws_idx
    ON coaching_absence_requests (workspace_id, status, from_date)`,
  `CREATE INDEX IF NOT EXISTS coaching_absence_requests_student_idx
    ON coaching_absence_requests (student_id, from_date)`,
  `CREATE INDEX IF NOT EXISTS coaching_absence_requests_batch_idx
    ON coaching_absence_requests (batch_id, from_date)`,
  `CREATE TABLE IF NOT EXISTS coaching_backup_requests (
    id SERIAL PRIMARY KEY,
    workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
    student_id INTEGER NOT NULL REFERENCES coaching_students(id) ON DELETE CASCADE,
    batch_id INTEGER REFERENCES coaching_batches(id) ON DELETE SET NULL,
    missed_date DATE NOT NULL,
    preferred_date DATE NOT NULL,
    preferred_time TEXT NOT NULL,
    reason TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    scheduled_session_id INTEGER REFERENCES coaching_class_sessions(id) ON DELETE SET NULL,
    decided_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    decided_at TIMESTAMPTZ,
    decision_note TEXT,
    created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS coaching_backup_requests_ws_idx
    ON coaching_backup_requests (workspace_id, status, preferred_date)`,
  `CREATE INDEX IF NOT EXISTS coaching_backup_requests_student_idx
    ON coaching_backup_requests (student_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS coaching_plan_tiers (
    key TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    price_bdt INTEGER,
    price_label TEXT,
    student_limit INTEGER,
    basis TEXT NOT NULL DEFAULT 'flat',
    multiplier_hint TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    active TEXT NOT NULL DEFAULT 'true',
    note TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `INSERT INTO coaching_plan_tiers (key, name, price_bdt, price_label, student_limit, basis, multiplier_hint, sort_order, note) VALUES
    ('go', 'Okas Go', 1250, '1.25K', 50, 'flat', '0.5', 1, 'Owner stated 1.25K and capacity 50.'),
    ('go_plus', 'Okas Go+', 1750, '1.75K', NULL, 'flat', NULL, 2, 'Owner stated 1.75K; capacity not stated.'),
    ('go_premium', 'Okas Go Premium', 3000, '3K', 100, 'flat', NULL, 3, 'Owner stated 3K for 100 students.'),
    ('xp', 'Okas XP', NULL, NULL, 200, 'ratio', '0.25', 4, 'Owner wrote OKAS XP = .25; price not stated.'),
    ('hexa', 'Okas Hexa', NULL, NULL, 300, 'ratio', '2', 5, 'Owner wrote OKAS HEXA = 2; price not stated.'),
    ('lite', 'Okas Lite', NULL, NULL, 50, 'per_student', NULL, 6, 'Owner: price depends on something not named yet.')
  ON CONFLICT (key) DO NOTHING`,
  `CREATE TABLE IF NOT EXISTS coaching_plan_overrides (
    workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
    plan_key TEXT NOT NULL REFERENCES coaching_plan_tiers(key) ON DELETE CASCADE,
    price_bdt INTEGER,
    student_limit INTEGER,
    updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT coaching_plan_overrides_uq UNIQUE (workspace_id, plan_key)
  )`,
  `CREATE TABLE IF NOT EXISTS coaching_support_tickets (
    id SERIAL PRIMARY KEY,
    workspace_id INTEGER NOT NULL REFERENCES coaching_workspaces(id) ON DELETE CASCADE,
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'general',
    priority TEXT NOT NULL DEFAULT 'normal',
    status TEXT NOT NULL DEFAULT 'open',
    resolution TEXT,
    created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    closed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    closed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS coaching_support_tickets_ws_idx
    ON coaching_support_tickets (workspace_id, status, created_at DESC)`,
  `INSERT INTO service_table_ownership (service_key, table_name) VALUES
    ('coaching', 'coaching_absence_requests'),
    ('coaching', 'coaching_backup_requests'),
    ('coaching', 'coaching_plan_tiers'),
    ('coaching', 'coaching_plan_overrides'),
    ('coaching', 'coaching_support_tickets')
  ON CONFLICT (service_key, table_name) DO NOTHING;`,
  // Okas admin portal: workspace running costs (rent, tools, staff...) so net revenue can be shown.
  `CREATE TABLE IF NOT EXISTS coaching_costs (
    id            SERIAL PRIMARY KEY,
    workspace_id  INTEGER NOT NULL,
    incurred_on   DATE NOT NULL,
    category      TEXT NOT NULL DEFAULT 'other',
    amount        INTEGER NOT NULL CHECK (amount >= 0),
    note          TEXT,
    created_by    INTEGER,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS coaching_costs_ws_idx ON coaching_costs (workspace_id, incurred_on)`,
  `INSERT INTO service_table_ownership (service_key, table_name) VALUES ('coaching', 'coaching_costs')
   ON CONFLICT (service_key, table_name) DO NOTHING`,
  // Okas teachers: their own record (profile, pay, status), separate from workspace members.
  `CREATE TABLE IF NOT EXISTS coaching_teachers (
    id            SERIAL PRIMARY KEY,
    workspace_id  INTEGER NOT NULL,
    full_name     TEXT NOT NULL,
    phone         TEXT,
    email         TEXT,
    subjects      TEXT,
    monthly_pay   INTEGER NOT NULL DEFAULT 0 CHECK (monthly_pay >= 0),
    joined_on     DATE,
    status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
    note          TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS coaching_teachers_ws_idx ON coaching_teachers (workspace_id, status)`,
  `ALTER TABLE coaching_batches ADD COLUMN IF NOT EXISTS teacher_id INTEGER REFERENCES coaching_teachers(id) ON DELETE SET NULL`,
  `CREATE TABLE IF NOT EXISTS coaching_subscription_orders (
    id            SERIAL PRIMARY KEY,
    workspace_id  INTEGER NOT NULL,
    teacher_id    INTEGER REFERENCES coaching_teachers(id) ON DELETE SET NULL,
    plan_key      TEXT NOT NULL,
    amount        INTEGER NOT NULL CHECK (amount >= 0),
    status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','cancelled')),
    ordered_on    DATE NOT NULL DEFAULT CURRENT_DATE,
    paid_on       DATE,
    note          TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS coaching_sub_orders_ws_idx ON coaching_subscription_orders (workspace_id, ordered_on)`,
  `INSERT INTO service_table_ownership (service_key, table_name) VALUES ('coaching', 'coaching_teachers')
   ON CONFLICT (service_key, table_name) DO NOTHING`,
  `INSERT INTO service_table_ownership (service_key, table_name) VALUES ('coaching', 'coaching_subscription_orders')
   ON CONFLICT (service_key, table_name) DO NOTHING`,
  `CREATE TABLE IF NOT EXISTS coaching_discounts (
    id            SERIAL PRIMARY KEY,
    workspace_id  INTEGER NOT NULL,
    student_id    INTEGER NOT NULL REFERENCES coaching_students(id) ON DELETE CASCADE,
    batch_id      INTEGER REFERENCES coaching_batches(id) ON DELETE CASCADE,
    kind          TEXT NOT NULL CHECK (kind IN ('percent','amount')),
    value         INTEGER NOT NULL CHECK (value > 0),
    reason        TEXT,
    active        BOOLEAN NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS coaching_discounts_ws_idx ON coaching_discounts (workspace_id, student_id, active)`,
  `CREATE TABLE IF NOT EXISTS coaching_expenses (
    id            SERIAL PRIMARY KEY,
    workspace_id  INTEGER NOT NULL,
    category      TEXT NOT NULL,
    amount        INTEGER NOT NULL CHECK (amount > 0),
    spent_on      DATE NOT NULL DEFAULT CURRENT_DATE,
    note          TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS coaching_expenses_ws_idx ON coaching_expenses (workspace_id, spent_on)`,
  `CREATE TABLE IF NOT EXISTS coaching_message_templates (
    id            SERIAL PRIMARY KEY,
    workspace_id  INTEGER NOT NULL,
    name          TEXT NOT NULL,
    body          TEXT NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS coaching_msg_templates_ws_idx ON coaching_message_templates (workspace_id)`,
  `INSERT INTO service_table_ownership (service_key, table_name) VALUES ('coaching', 'coaching_discounts'), ('coaching', 'coaching_expenses'), ('coaching', 'coaching_message_templates')
   ON CONFLICT (service_key, table_name) DO NOTHING`,
  // 147_okas_plan_catalog_unify: one plan table (coaching_plan_tiers), retired keys remapped, duplicate pending orders blocked.
  // The catalog correction runs exactly once (guarded by platform_data_migrations): the boot loop re-runs this whole
  // array on every start, and an unguarded `ON CONFLICT DO UPDATE` would silently reset price_bdt / student_limit every
  // time an admin edited a tier from the console.
  `CREATE TABLE IF NOT EXISTS platform_data_migrations (
    key TEXT PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  // Corpo is a "contact us" plan, so its basis is 'contact'. 145's CHECK predates that value; widen it before the
  // catalog upsert or 147 dies on the constraint (and blocks the deploy).
  `ALTER TABLE coaching_plan_tiers DROP CONSTRAINT IF EXISTS coaching_plan_tiers_basis_chk`,
  `ALTER TABLE coaching_plan_tiers ADD CONSTRAINT coaching_plan_tiers_basis_chk
    CHECK (basis IN ('flat','ratio','per_student','contact'))`,
  `DO $$ BEGIN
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
END $$`,
  `DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'coaching_workspaces_plan_key_fkey'
             AND confrelid = 'coaching_plans'::regclass) THEN
    ALTER TABLE coaching_workspaces DROP CONSTRAINT coaching_workspaces_plan_key_fkey;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'coaching_subscriptions_plan_key_fkey'
             AND confrelid = 'coaching_plans'::regclass) THEN
    ALTER TABLE coaching_subscriptions DROP CONSTRAINT coaching_subscriptions_plan_key_fkey;
  END IF;
END $$`,
  `UPDATE coaching_workspaces SET plan_key = CASE plan_key
    WHEN 'starter' THEN 'go_plus' WHEN 'standard' THEN 'go_plus'
    WHEN 'growth'  THEN 'xp_plus' WHEN 'pro'      THEN 'hexa_plus' END
  WHERE plan_key IN ('starter', 'standard', 'growth', 'pro')`,
  `UPDATE coaching_subscriptions SET plan_key = CASE plan_key
    WHEN 'starter' THEN 'go_plus' WHEN 'standard' THEN 'go_plus'
    WHEN 'growth'  THEN 'xp_plus' WHEN 'pro'      THEN 'hexa_plus' END
  WHERE plan_key IN ('starter', 'standard', 'growth', 'pro')`,
  `ALTER TABLE coaching_workspaces ALTER COLUMN plan_key SET DEFAULT 'go'`,
  `DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'coaching_workspaces_plan_key_fkey') THEN
    ALTER TABLE coaching_workspaces
      ADD CONSTRAINT coaching_workspaces_plan_key_fkey FOREIGN KEY (plan_key) REFERENCES coaching_plan_tiers(key);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'coaching_subscriptions_plan_key_fkey') THEN
    ALTER TABLE coaching_subscriptions
      ADD CONSTRAINT coaching_subscriptions_plan_key_fkey FOREIGN KEY (plan_key) REFERENCES coaching_plan_tiers(key);
  END IF;
END $$`,
  `UPDATE coaching_subscription_orders o
   SET status = 'cancelled',
       note = COALESCE(NULLIF(o.note, '') || ' | ', '') || 'auto-cancelled: duplicate pending order (147)'
 WHERE o.status = 'pending'
   AND o.id NOT IN (
     SELECT max(id) FROM coaching_subscription_orders
      WHERE status = 'pending'
      GROUP BY workspace_id, COALESCE(teacher_id, 0), plan_key
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS coaching_sub_orders_pending_uq
  ON coaching_subscription_orders (workspace_id, COALESCE(teacher_id, 0), plan_key)
  WHERE status = 'pending'`,
  // 150 — a message held by the monthly cap / a lapsed subscription is a status, not a failed insert. Without it the
  // `held` write from enqueueMessage violated the 139 CHECK and the paused message was silently lost.
  `DO $$
BEGIN
  ALTER TABLE coaching_messages DROP CONSTRAINT IF EXISTS coaching_messages_status_chk;
  ALTER TABLE coaching_messages ADD CONSTRAINT coaching_messages_status_chk
    CHECK (status IN ('queued', 'sending', 'sent', 'failed', 'skipped', 'held'));
END
$$`,
  `CREATE INDEX IF NOT EXISTS coaching_messages_held_idx
  ON coaching_messages (workspace_id, dedupe_key) WHERE status = 'held'`
];
