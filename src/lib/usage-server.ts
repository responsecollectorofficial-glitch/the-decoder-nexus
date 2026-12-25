import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_SERPER_CAP, DEFAULT_TAVILY_CAP } from "./constants";

export type UsageProvider = "gemini" | "tavily" | "serper";

export interface GlobalUsagePayload {
  configured: boolean;
  dbError?: string;
  tavilyLiveError?: string;
  tavily: {
    used: number;
    cap: number;
    periodKey: string;
    liveAccountUsage?: number;
    liveAccountLimit?: number | null;
  };
  serper: {
    used: number;
    cap: number;
    periodKey: string;
  };
  gemini: {
    used: number;
    periodKey: string;
  };
  updatedAt: string;
}

export function getPeriodKey(provider: UsageProvider, now = new Date()): string {
  const iso = now.toISOString();
  if (provider === "tavily") return iso.slice(0, 7); // YYYY-MM (monthly)
  if (provider === "gemini") return iso.slice(0, 10); // YYYY-MM-DD (daily)
  return "total"; // Serper one-time pool
}

function getServerSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Atomically increments the global server-side usage counter in Supabase.
 * Uses RPC `increment_api_usage` first, falling back to read-upsert if needed.
 */
export async function incrementGlobalApiUsage(
  provider: UsageProvider,
  delta = 1
): Promise<void> {
  if (delta <= 0) return;
  const supabase = getServerSupabase();
  if (!supabase) return;

  const periodKey = getPeriodKey(provider);

  try {
    const { error: rpcErr } = await supabase.rpc("increment_api_usage", {
      p_provider: provider,
      p_period_key: periodKey,
      p_delta: delta,
    });

    if (!rpcErr) return;

    // Fallback if RPC has not been created yet in Supabase
    const { data: existing } = await supabase
      .from("api_usage")
      .select("used_count")
      .eq("provider", provider)
      .eq("period_key", periodKey)
      .maybeSingle();

    const nextCount = Number(existing?.used_count ?? 0) + delta;
    await supabase.from("api_usage").upsert({
      provider,
      period_key: periodKey,
      used_count: nextCount,
      updated_at: new Date().toISOString(),
    });
  } catch {
    // Never fail an investigation because telemetry write failed
  }
}

export async function resetGlobalApiUsage(
  provider: UsageProvider
): Promise<{ ok: boolean; error?: string }> {
  const supabase = getServerSupabase();
  if (!supabase) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const periodKey = getPeriodKey(provider);
  const { error } = await supabase.from("api_usage").upsert({
    provider,
    period_key: periodKey,
    used_count: 0,
    updated_at: new Date().toISOString(),
  });

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

async function fetchTavilyLiveUsage(): Promise<{
  usage?: number;
  limit?: number | null;
  error?: string;
}> {
  const apiKey = process.env.TAVILY_API_KEY?.trim() ?? "";
  if (!apiKey) return {};

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch("https://api.tavily.com/usage", {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) {
      const msg = `Tavily /usage returned HTTP ${res.status}`;
      console.warn(`[api/usage] ${msg}`);
      return { error: msg };
    }
    const data = (await res.json().catch(() => ({}))) as {
      key?: { usage?: number; limit?: number | null };
      account?: { plan_usage?: number; plan_limit?: number | null };
    };
    const keyUsage =
      typeof data.key?.usage === "number" && Number.isFinite(data.key.usage)
        ? data.key.usage
        : undefined;
    const planUsage =
      typeof data.account?.plan_usage === "number" &&
      Number.isFinite(data.account.plan_usage)
        ? data.account.plan_usage
        : undefined;
    // Prefer whichever non-zero account/key count is higher so a 0 sub-field never masks real usage
    const usage =
      planUsage !== undefined && keyUsage !== undefined
        ? Math.max(planUsage, keyUsage)
        : (planUsage ?? keyUsage);
    const limit =
      typeof data.account?.plan_limit === "number"
        ? data.account.plan_limit
        : typeof data.key?.limit === "number"
          ? data.key.limit
          : undefined;
    return { usage, limit };
  } catch (err) {
    const msg =
      err instanceof Error && err.name === "AbortError"
        ? "Tavily /usage request timed out."
        : "Tavily /usage network error.";
    console.warn(`[api/usage] ${msg}`);
    return { error: msg };
  } finally {
    clearTimeout(timer);
  }
}

export async function getGlobalApiUsage(): Promise<GlobalUsagePayload> {
  const tavilyKey = getPeriodKey("tavily");
  const serperKey = getPeriodKey("serper");
  const geminiKey = getPeriodKey("gemini");
  const nowIso = new Date().toISOString();

  const payload: GlobalUsagePayload = {
    configured: false,
    tavily: { used: 0, cap: DEFAULT_TAVILY_CAP, periodKey: tavilyKey },
    serper: { used: 0, cap: DEFAULT_SERPER_CAP, periodKey: serperKey },
    gemini: { used: 0, periodKey: geminiKey },
    updatedAt: nowIso,
  };

  const supabase = getServerSupabase();
  if (!supabase) return payload;
  payload.configured = true;

  const [dbResult, tavilyLive] = await Promise.all([
    supabase
      .from("api_usage")
      .select("provider, period_key, used_count, updated_at")
      .in("period_key", [tavilyKey, serperKey, geminiKey]),
    fetchTavilyLiveUsage(),
  ]);

  if (dbResult.error) {
    console.error(`[api/usage] Supabase api_usage read error: ${dbResult.error.message}`);
    payload.dbError = dbResult.error.message;
  } else if (Array.isArray(dbResult.data)) {
    for (const row of dbResult.data) {
      const count = Math.max(0, Number(row.used_count ?? 0));
      if (!Number.isFinite(count)) continue;
      if (row.provider === "tavily" && row.period_key === tavilyKey) {
        payload.tavily.used = count;
      } else if (row.provider === "serper" && row.period_key === serperKey) {
        payload.serper.used = count;
      } else if (row.provider === "gemini" && row.period_key === geminiKey) {
        payload.gemini.used = count;
      }
    }
  }

  if (tavilyLive.error) {
    payload.tavilyLiveError = tavilyLive.error;
  }
  if (typeof tavilyLive.usage === "number") {
    payload.tavily.liveAccountUsage = tavilyLive.usage;
    payload.tavily.liveAccountLimit = tavilyLive.limit;
  }

  return payload;
}
