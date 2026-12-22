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

-- 2. 6-Digit Access Codes (with 5-token weekly currency)
CREATE TABLE IF NOT EXISTS public.access_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code CHAR(6) NOT NULL UNIQUE CHECK (code ~ '^[0-9]{6}$'),
  label TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  tokens_used INTEGER NOT NULL DEFAULT 0,
  quota_reset_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Migration helper for existing databases:
ALTER TABLE public.access_codes
  ADD COLUMN IF NOT EXISTS tokens_used INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS quota_reset_at TIMESTAMPTZ NULL;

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
