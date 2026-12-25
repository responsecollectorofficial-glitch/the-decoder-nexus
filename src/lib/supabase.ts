import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  generateSaltHex,
  hashPasswordWithSalt,
  timingSafeEqualHex,
} from "./crypto";
import type {
  AccessCodeRecord,
  AdminAccountPublic,
  CaseFolder,
  ConnectionType,
  SavedProofCard,
  SourceType,
  TokenBalanceInfo,
} from "./types";
import { WEEKLY_TOKEN_LIMIT } from "./constants";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";

let cachedClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(
    supabaseUrl &&
      supabaseAnonKey &&
      supabaseUrl.startsWith("https://") &&
      !supabaseUrl.includes("YOUR_PROJECT_REF")
  );
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }
  return cachedClient;
}

/* -------------------------------------------------------------------------- */
/* Admin Account (`admin_account` — strictly single row, one-time setup only) */
/* -------------------------------------------------------------------------- */

export async function checkAdminExists(): Promise<{
  configured: boolean;
  exists: boolean;
  admin: AdminAccountPublic | null;
  error?: string;
}> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      configured: false,
      exists: false,
      admin: null,
      error: "Supabase is not configured.",
    };
  }

  const { data, error } = await client
    .from("admin_account")
    .select("id, admin_name, created_at")
    .eq("id", 1)
    .maybeSingle();

  if (error) {
    return {
      configured: true,
      exists: false,
      admin: null,
      error: error.message,
    };
  }

  if (!data) {
    return { configured: true, exists: false, admin: null };
  }

  return {
    configured: true,
    exists: true,
    admin: data as AdminAccountPublic,
  };
}

export async function registerOneTimeAdmin(
  adminName: string,
  password: string
): Promise<{ ok: boolean; adminName?: string; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: "Supabase environment variables are missing." };
  }

  const cleanName = adminName.trim();
  if (!cleanName) {
    return { ok: false, error: "Please enter an Admin Name." };
  }
  if (password.length < 8) {
    return {
      ok: false,
      error: "Admin password must be at least 8 characters long.",
    };
  }

  // Double-check before hashing/inserting
  const existing = await checkAdminExists();
  if (existing.exists) {
    return {
      ok: false,
      error:
        "An Admin account is already registered. Further registration is permanently disabled.",
    };
  }

  const salt = generateSaltHex(16);
  const hash = await hashPasswordWithSalt(password, salt);

  const { error } = await client.from("admin_account").insert({
    id: 1,
    admin_name: cleanName,
    password_salt: salt,
    password_hash: hash,
  });

  if (error) {
    if (/duplicate|unique|policy|row-level/i.test(error.message)) {
      return {
        ok: false,
        error:
          "Admin registration is permanently locked because an account already exists.",
      };
    }
    return { ok: false, error: error.message };
  }

  return { ok: true, adminName: cleanName };
}

export async function loginAdmin(
  adminName: string,
  password: string
): Promise<{ ok: boolean; adminName?: string; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: "Supabase environment variables are missing." };
  }

  const { data, error } = await client
    .from("admin_account")
    .select("admin_name, password_salt, password_hash")
    .eq("id", 1)
    .maybeSingle();

  if (error) {
    return { ok: false, error: error.message };
  }
  if (!data) {
    return {
      ok: false,
      error: "No Admin account has been registered yet. Complete Admin Setup first.",
    };
  }

  const nameMatches =
    data.admin_name.trim().toLowerCase() === adminName.trim().toLowerCase();
  const computed = await hashPasswordWithSalt(password, data.password_salt);
  const passwordMatches = timingSafeEqualHex(
    computed,
    String(data.password_hash)
  );

  if (!nameMatches || !passwordMatches) {
    return {
      ok: false,
      error: "Invalid Admin Name or password.",
    };
  }

  return { ok: true, adminName: data.admin_name };
}

/* -------------------------------------------------------------------------- */
/* Access Codes (`access_codes` — 6-digit numeric codes)                      */
/* -------------------------------------------------------------------------- */

export type CodeValidationOutcome =
  | { status: "active"; record: AccessCodeRecord }
  | { status: "deactivated" }
  | { status: "invalid" }
  | { status: "error"; message: string };

/**
 * Computes effective weekly token balance for an access code row, automatically
 * treating expired windows (now >= quota_reset_at) as reset to 0 used.
 */
export function computeTokenBalance(record: {
  tokens_used?: number | null;
  quota_reset_at?: string | null;
}): TokenBalanceInfo {
  const now = new Date();
  const resetAt = record.quota_reset_at ?? null;
  const expired = resetAt ? now.getTime() >= new Date(resetAt).getTime() : false;
  const effectiveUsed = expired ? 0 : Math.max(0, record.tokens_used ?? 0);
  const remaining = Math.max(0, WEEKLY_TOKEN_LIMIT - effectiveUsed);
  return {
    tokensUsed: effectiveUsed,
    tokensLimit: WEEKLY_TOKEN_LIMIT,
    tokensRemaining: remaining,
    quotaResetAt: expired ? null : resetAt,
  };
}

export async function validateAccessCode(
  code: string
): Promise<CodeValidationOutcome> {
  const client = getSupabaseClient();
  if (!client) {
    return { status: "error", message: "Supabase is not configured." };
  }

  const normalized = code.trim();
  if (!/^[0-9]{6}$/.test(normalized)) {
    return { status: "invalid" };
  }

  const { data, error } = await client
    .from("access_codes")
    .select(
      "id, code, label, is_active, tokens_used, quota_reset_at, weekly_2_token_queries, weekly_3_token_queries, total_2_token_queries, total_3_token_queries, created_at"
    )
    .eq("code", normalized)
    .maybeSingle();

  if (error) {
    return { status: "error", message: error.message };
  }

  if (!data) {
    return { status: "invalid" };
  }

  if (!data.is_active) {
    return { status: "deactivated" };
  }

  const rec = data as AccessCodeRecord;
  // Auto-reset expired weekly fields ONLY (permanent total_* counters are never reset)
  if (
    rec.quota_reset_at &&
    Date.now() >= new Date(rec.quota_reset_at).getTime()
  ) {
    await client
      .from("access_codes")
      .update({
        tokens_used: 0,
        weekly_2_token_queries: 0,
        weekly_3_token_queries: 0,
        quota_reset_at: null,
      })
      .eq("id", rec.id);
    rec.tokens_used = 0;
    rec.weekly_2_token_queries = 0;
    rec.weekly_3_token_queries = 0;
    rec.quota_reset_at = null;
  }

  return { status: "active", record: rec };
}

export async function listAccessCodes(): Promise<{
  codes: AccessCodeRecord[];
  error?: string;
}> {
  const client = getSupabaseClient();
  if (!client) {
    return { codes: [], error: "Supabase is not configured." };
  }

  const { data, error } = await client
    .from("access_codes")
    .select(
      "id, code, label, is_active, tokens_used, quota_reset_at, weekly_2_token_queries, weekly_3_token_queries, total_2_token_queries, total_3_token_queries, created_at"
    )
    .order("created_at", { ascending: false });

  if (error) {
    return { codes: [], error: error.message };
  }

  return { codes: (data ?? []) as AccessCodeRecord[] };
}

export async function createAccessCode(
  code: string,
  label: string
): Promise<{ ok: boolean; record?: AccessCodeRecord; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const normalized = code.trim();
  if (!/^[0-9]{6}$/.test(normalized)) {
    return {
      ok: false,
      error: "Access code must be exactly 6 numeric digits (0-9).",
    };
  }

  const { data, error } = await client
    .from("access_codes")
    .insert({
      code: normalized,
      label: label.trim().slice(0, 60),
      is_active: true,
      tokens_used: 0,
      quota_reset_at: null,
      weekly_2_token_queries: 0,
      weekly_3_token_queries: 0,
      total_2_token_queries: 0,
      total_3_token_queries: 0,
    })
    .select(
      "id, code, label, is_active, tokens_used, quota_reset_at, weekly_2_token_queries, weekly_3_token_queries, total_2_token_queries, total_3_token_queries, created_at"
    )
    .single();

  if (error) {
    if (/duplicate|unique/i.test(error.message)) {
      return {
        ok: false,
        error: `Code ${normalized} already exists. Choose a different 6-digit code.`,
      };
    }
    return { ok: false, error: error.message };
  }

  return { ok: true, record: data as AccessCodeRecord };
}

export async function toggleAccessCodeStatus(
  id: string,
  nextActive: boolean
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const { error } = await client
    .from("access_codes")
    .update({ is_active: nextActive })
    .eq("id", id);

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function deleteAccessCode(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const { error } = await client.from("access_codes").delete().eq("id", id);

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

/* -------------------------------------------------------------------------- */
/* Admin-Only Case Board Dossiers (`admin_case_dossiers`)                     */
/* NEVER called for 6-digit Access Code (subscriber) users.                   */
/* -------------------------------------------------------------------------- */

interface AdminDossierRow {
  id: string;
  folder_id: string;
  folder_name: string;
  title: string;
  connection_type: string;
  source_type: string;
  summary: string;
  proof_quote: string;
  source_title: string;
  source_url: string;
  doc_date: string;
  pivot_entities: unknown;
  entity_a: string;
  entity_b: string;
  note: string;
  saved_at: string;
  updated_at: string;
}

export async function listAdminCaseDossiers(): Promise<{
  cards: SavedProofCard[];
  folders: CaseFolder[];
  error?: string;
}> {
  const client = getSupabaseClient();
  if (!client) {
    return { cards: [], folders: [], error: "Supabase is not configured." };
  }

  const { data, error } = await client
    .from("admin_case_dossiers")
    .select("*")
    .order("saved_at", { ascending: false });

  if (error) {
    return { cards: [], folders: [], error: error.message };
  }

  const rows = (data ?? []) as AdminDossierRow[];
  const folderMap = new Map<string, CaseFolder>();

  const cards: SavedProofCard[] = rows.map((row) => {
    const folderId = row.folder_id || "general-leads";
    const folderName = row.folder_name || "General Leads";
    if (!folderMap.has(folderId)) {
      folderMap.set(folderId, {
        id: folderId,
        name: folderName,
        createdAt: row.saved_at,
        updatedAt: row.updated_at || row.saved_at,
      });
    }

    const pivots = Array.isArray(row.pivot_entities)
      ? row.pivot_entities.filter((p): p is string => typeof p === "string")
      : [];

    return {
      id: row.id,
      folderId,
      title: row.title,
      connectionType: row.connection_type as ConnectionType,
      sourceType: row.source_type as SourceType,
      summary: row.summary,
      proofQuote: row.proof_quote,
      sourceTitle: row.source_title,
      sourceUrl: row.source_url,
      date: row.doc_date || "Undated",
      pivotEntities: pivots,
      entityA: row.entity_a || "",
      entityB: row.entity_b || "",
      note: row.note || "",
      savedAt: row.saved_at,
    };
  });

  return { cards, folders: Array.from(folderMap.values()) };
}

export async function upsertAdminCaseDossier(
  card: SavedProofCard,
  folderName: string
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const now = new Date().toISOString();
  const { error } = await client.from("admin_case_dossiers").upsert({
    id: card.id,
    folder_id: card.folderId,
    folder_name: folderName || "General Leads",
    title: card.title,
    connection_type: card.connectionType,
    source_type: card.sourceType,
    summary: card.summary,
    proof_quote: card.proofQuote,
    source_title: card.sourceTitle,
    source_url: card.sourceUrl,
    doc_date: card.date || "Undated",
    pivot_entities: card.pivotEntities ?? [],
    entity_a: card.entityA || "",
    entity_b: card.entityB || "",
    note: card.note || "",
    saved_at: card.savedAt || now,
    updated_at: now,
  });

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function updateAdminCaseDossierNote(
  cardId: string,
  note: string
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const { error } = await client
    .from("admin_case_dossiers")
    .update({ note, updated_at: new Date().toISOString() })
    .eq("id", cardId);

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function moveAdminCaseDossier(
  cardId: string,
  targetFolderId: string,
  targetFolderName: string
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const { error } = await client
    .from("admin_case_dossiers")
    .update({
      folder_id: targetFolderId,
      folder_name: targetFolderName,
      updated_at: new Date().toISOString(),
    })
    .eq("id", cardId);

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function renameAdminCaseFolder(
  folderId: string,
  folderName: string
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const { error } = await client
    .from("admin_case_dossiers")
    .update({
      folder_name: folderName,
      updated_at: new Date().toISOString(),
    })
    .eq("folder_id", folderId);

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function deleteAdminCaseDossier(
  cardId: string
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const { error } = await client
    .from("admin_case_dossiers")
    .delete()
    .eq("id", cardId);

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function deleteAdminCaseFolder(
  folderId: string
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const { error } = await client
    .from("admin_case_dossiers")
    .delete()
    .eq("folder_id", folderId);

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

/* -------------------------------------------------------------------------- */
/* Desktop (Pro) Access Keys (`pro_access_keys` — isolated from Lite codes)   */
/* Stored hashed (unsalted SHA-256 hex of upper(trim(key))) to match RPC.     */
/* -------------------------------------------------------------------------- */

export interface ProAccessKeyRecord {
  id: string;
  key_preview: string;
  label: string;
  is_active: boolean;
  last_checked_at: string | null;
  created_at: string;
  revoked_at: string | null;
}

function generateProAccessKey(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  let raw = "";
  for (let i = 0; i < bytes.length; i += 1) {
    raw += alphabet[bytes[i] % alphabet.length];
  }
  return `DNX-PRO-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

async function sha256HexUpperTrim(key: string): Promise<string> {
  const encoded = new TextEncoder().encode(key.trim().toUpperCase());
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function buildProKeyPreview(normalizedKey: string): string {
  const tail = normalizedKey.slice(-4);
  return normalizedKey.startsWith("DNX-PRO-")
    ? `DNX-PRO-••••-${tail}`
    : `••••-${tail}`;
}

export async function listProAccessKeys(): Promise<{
  keys: ProAccessKeyRecord[];
  error?: string;
}> {
  const client = getSupabaseClient();
  if (!client) {
    return { keys: [], error: "Supabase is not configured." };
  }

  const { data, error } = await client
    .from("pro_access_keys")
    .select("id, key_preview, label, is_active, last_checked_at, created_at, revoked_at")
    .order("created_at", { ascending: false });

  if (error) {
    return { keys: [], error: error.message };
  }

  return { keys: (data ?? []) as ProAccessKeyRecord[] };
}

export async function createProAccessKey(
  label: string,
  customKey?: string
): Promise<{
  ok: boolean;
  record?: ProAccessKeyRecord;
  plaintextKey?: string;
  error?: string;
}> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const plaintextKey = customKey?.trim()
    ? customKey.trim().toUpperCase()
    : generateProAccessKey();

  if (plaintextKey.length < 8) {
    return {
      ok: false,
      error: "Custom Pro Access Key must be at least 8 characters long.",
    };
  }

  const keyHash = await sha256HexUpperTrim(plaintextKey);
  const keyPreview = buildProKeyPreview(plaintextKey);

  const { data, error } = await client
    .from("pro_access_keys")
    .insert({
      key_hash: keyHash,
      key_preview: keyPreview,
      label: label.trim().slice(0, 60),
      is_active: true,
      revoked_at: null,
    })
    .select("id, key_preview, label, is_active, last_checked_at, created_at, revoked_at")
    .single();

  if (error) {
    if (/duplicate|unique/i.test(error.message)) {
      return {
        ok: false,
        error: "That Pro Access Key already exists. Choose a different key.",
      };
    }
    return { ok: false, error: error.message };
  }

  return {
    ok: true,
    record: data as ProAccessKeyRecord,
    plaintextKey,
  };
}

export async function toggleProAccessKeyStatus(
  id: string,
  nextActive: boolean
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const { error } = await client
    .from("pro_access_keys")
    .update({
      is_active: nextActive,
      revoked_at: nextActive ? null : new Date().toISOString(),
    })
    .eq("id", id);

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function deleteProAccessKey(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const { error } = await client.from("pro_access_keys").delete().eq("id", id);

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}
