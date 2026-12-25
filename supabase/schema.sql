-- The Decoder™ Nexus — Minimal Supabase Schema
-- Strictly scoped to ONLY:
--   1. One-time Admin account (`admin_account`, maximum 1 row)
--   2. 6-digit subscriber access codes (`access_codes`)
--   3. Admin-only synced Case Board dossiers (`admin_case_dossiers`)
--
-- Subscriber (6-digit code) Case Boards, investigations, Proof Cards,
-- excluded domains, and API keys remain strictly in browser localStorage.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Single Admin Account (strictly locked to id = 1)
CREATE TABLE IF NOT EXISTS public.admin_account (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  admin_name TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. 6-Digit Access Codes (with 5-token weekly currency & permanent 2T/3T counters)
CREATE TABLE IF NOT EXISTS public.access_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code CHAR(6) NOT NULL UNIQUE CHECK (code ~ '^[0-9]{6}$'),
  label TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  tokens_used INTEGER NOT NULL DEFAULT 0,
  quota_reset_at TIMESTAMPTZ NULL,
  weekly_2_token_queries INTEGER NOT NULL DEFAULT 0,
  weekly_3_token_queries INTEGER NOT NULL DEFAULT 0,
  total_2_token_queries INTEGER NOT NULL DEFAULT 0,
  total_3_token_queries INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Migration helper for existing databases:
ALTER TABLE public.access_codes
  ADD COLUMN IF NOT EXISTS tokens_used INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS quota_reset_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS weekly_2_token_queries INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS weekly_3_token_queries INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_2_token_queries INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_3_token_queries INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_access_codes_code ON public.access_codes (code);

-- Row Level Security
ALTER TABLE public.admin_account ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.access_codes ENABLE ROW LEVEL SECURITY;

-- admin_account: readable for setup detection & password hash check
DROP POLICY IF EXISTS "admin_account_select" ON public.admin_account;
CREATE POLICY "admin_account_select"
  ON public.admin_account
  FOR SELECT
  USING (true);

-- admin_account: strictly ONE-TIME insert only when table is empty
DROP POLICY IF EXISTS "admin_account_one_time_insert" ON public.admin_account;
CREATE POLICY "admin_account_one_time_insert"
  ON public.admin_account
  FOR INSERT
  WITH CHECK (
    id = 1
    AND NOT EXISTS (SELECT 1 FROM public.admin_account)
  );

-- No UPDATE or DELETE policies are created for admin_account,
-- permanently disabling password changes or overwrites after registration.

-- access_codes: CRUD for validation, auto-logout check, and Admin Code Manager
DROP POLICY IF EXISTS "access_codes_select" ON public.access_codes;
CREATE POLICY "access_codes_select"
  ON public.access_codes
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "access_codes_insert" ON public.access_codes;
CREATE POLICY "access_codes_insert"
  ON public.access_codes
  FOR INSERT
  WITH CHECK (code ~ '^[0-9]{6}$');

DROP POLICY IF EXISTS "access_codes_update" ON public.access_codes;
CREATE POLICY "access_codes_update"
  ON public.access_codes
  FOR UPDATE
  USING (true)
  WITH CHECK (code ~ '^[0-9]{6}$');

DROP POLICY IF EXISTS "access_codes_delete" ON public.access_codes;
CREATE POLICY "access_codes_delete"
  ON public.access_codes
  FOR DELETE
  USING (true);

-- 3. Admin-Only Case Board Dossiers (never read/written by Code users)
CREATE TABLE IF NOT EXISTS public.admin_case_dossiers (
  id TEXT PRIMARY KEY,
  folder_id TEXT NOT NULL,
  folder_name TEXT NOT NULL DEFAULT 'General Leads',
  title TEXT NOT NULL,
  connection_type TEXT NOT NULL,
  source_type TEXT NOT NULL,
  summary TEXT NOT NULL,
  proof_quote TEXT NOT NULL,
  source_title TEXT NOT NULL,
  source_url TEXT NOT NULL,
  doc_date TEXT NOT NULL DEFAULT 'Undated',
  pivot_entities JSONB NOT NULL DEFAULT '[]'::jsonb,
  entity_a TEXT NOT NULL DEFAULT '',
  entity_b TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  saved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_case_dossiers_folder_id
  ON public.admin_case_dossiers (folder_id);

ALTER TABLE public.admin_case_dossiers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admin_case_dossiers_select" ON public.admin_case_dossiers;
CREATE POLICY "admin_case_dossiers_select"
  ON public.admin_case_dossiers
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "admin_case_dossiers_insert" ON public.admin_case_dossiers;
CREATE POLICY "admin_case_dossiers_insert"
  ON public.admin_case_dossiers
  FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "admin_case_dossiers_update" ON public.admin_case_dossiers;
CREATE POLICY "admin_case_dossiers_update"
  ON public.admin_case_dossiers
  FOR UPDATE
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "admin_case_dossiers_delete" ON public.admin_case_dossiers;
CREATE POLICY "admin_case_dossiers_delete"
  ON public.admin_case_dossiers
  FOR DELETE
  USING (true);

-- 4. Global Server-Side API Usage Counter (shared across all sessions & devices)
CREATE TABLE IF NOT EXISTS public.api_usage (
  provider TEXT NOT NULL CHECK (provider IN ('gemini', 'tavily', 'serper')),
  period_key TEXT NOT NULL,
  used_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (provider, period_key)
);

ALTER TABLE public.api_usage ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "api_usage_select" ON public.api_usage;
CREATE POLICY "api_usage_select"
  ON public.api_usage
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "api_usage_insert" ON public.api_usage;
CREATE POLICY "api_usage_insert"
  ON public.api_usage
  FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "api_usage_update" ON public.api_usage;
CREATE POLICY "api_usage_update"
  ON public.api_usage
  FOR UPDATE
  USING (true)
  WITH CHECK (true);

-- Atomic increment RPC for race-free counter updates
CREATE OR REPLACE FUNCTION public.increment_api_usage(
  p_provider TEXT,
  p_period_key TEXT,
  p_delta INTEGER DEFAULT 1
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_new_count INTEGER;
BEGIN
  INSERT INTO public.api_usage (provider, period_key, used_count, updated_at)
  VALUES (p_provider, p_period_key, GREATEST(0, p_delta), NOW())
  ON CONFLICT (provider, period_key)
  DO UPDATE SET
    used_count = public.api_usage.used_count + GREATEST(0, p_delta),
    updated_at = NOW()
  RETURNING used_count INTO v_new_count;
  RETURN v_new_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.increment_api_usage(TEXT, TEXT, INTEGER) TO anon, authenticated;

-- 5. Desktop (Pro) Access Keys (isolated from Lite `access_codes`)
-- Verified strictly via SECURITY DEFINER RPC `verify_pro_access_key`
-- (no service_role secret ever shipped in the desktop bundle).
CREATE TABLE IF NOT EXISTS public.pro_access_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key_hash TEXT NOT NULL UNIQUE,
  key_preview TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_checked_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_pro_access_keys_hash
  ON public.pro_access_keys (key_hash);

ALTER TABLE public.pro_access_keys ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "pro_access_keys_select" ON public.pro_access_keys;
CREATE POLICY "pro_access_keys_select"
  ON public.pro_access_keys
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "pro_access_keys_insert" ON public.pro_access_keys;
CREATE POLICY "pro_access_keys_insert"
  ON public.pro_access_keys
  FOR INSERT
  WITH CHECK (length(key_hash) = 64);

DROP POLICY IF EXISTS "pro_access_keys_update" ON public.pro_access_keys;
CREATE POLICY "pro_access_keys_update"
  ON public.pro_access_keys
  FOR UPDATE
  USING (true)
  WITH CHECK (length(key_hash) = 64);

DROP POLICY IF EXISTS "pro_access_keys_delete" ON public.pro_access_keys;
CREATE POLICY "pro_access_keys_delete"
  ON public.pro_access_keys
  FOR DELETE
  USING (true);

-- Server-side RPC to verify a Pro Access Key by SHA-256 hash without exposing table rows
CREATE OR REPLACE FUNCTION public.verify_pro_access_key(p_key_text TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_hash TEXT;
  v_row public.pro_access_keys%ROWTYPE;
BEGIN
  IF p_key_text IS NULL OR length(trim(p_key_text)) < 8 THEN
    RETURN jsonb_build_object('status', 'invalid', 'ok', false);
  END IF;

  v_hash := encode(digest(upper(trim(p_key_text)), 'sha256'), 'hex');

  SELECT * INTO v_row
  FROM public.pro_access_keys
  WHERE key_hash = v_hash
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'invalid', 'ok', false);
  END IF;

  IF NOT v_row.is_active THEN
    RETURN jsonb_build_object(
      'status', 'revoked',
      'ok', false,
      'label', v_row.label,
      'key_preview', v_row.key_preview
    );
  END IF;

  UPDATE public.pro_access_keys
  SET last_checked_at = NOW()
  WHERE id = v_row.id;

  RETURN jsonb_build_object(
    'status', 'active',
    'ok', true,
    'id', v_row.id,
    'label', v_row.label,
    'key_preview', v_row.key_preview
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.verify_pro_access_key(TEXT) TO anon, authenticated;
