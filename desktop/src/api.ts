import type { BlockItem, CaseStats, GraphData, TimelineEvent, XRayReceipt } from "./types";

const WORKER_BASE = "http://127.0.0.1:8765";

export async function checkWorkerHealth(): Promise<{
  ok: boolean;
  vault_path?: string;
  journal_mode?: string;
  status?: string;
  capabilities?: {
    tesseract_available?: boolean;
    tesseract_langs?: string[];
    playwright_available?: boolean;
    external_api_keys_required?: boolean;
    discovery_engine?: string;
  };
}> {
  try {
    const res = await fetch(`${WORKER_BASE}/health`, { cache: "no-store" });
    if (!res.ok) return { ok: false };
    return await res.json();
  } catch {
    return { ok: false };
  }
}

export async function runCaseDiscovery(
  caseId: string,
  options?: { max_queries?: number; max_urls?: number }
): Promise<{
  ok: boolean;
  error?: string;
  queries_planned?: number;
  queries_executed?: Array<{ query_id: string; layer: string; track: string; query: string }>;
  urls_discovered?: number;
  urls_enqueued?: number;
  receipts_saved?: number;
  blocked_queued?: number;
  fetch_errors?: string[];
  warnings?: string[];
  elapsed_ms?: number;
  stats?: CaseStats;
}> {
  const res = await fetch(`${WORKER_BASE}/api/case/${encodeURIComponent(caseId)}/run`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      max_queries: options?.max_queries ?? 3,
      max_urls: options?.max_urls ?? 8,
    }),
  });
  const text = await res.text();
  let data: Record<string, unknown> | null = null;
  try {
    data = JSON.parse(text) as Record<string, unknown>;
  } catch {
    data = null;
  }
  if (!res.ok) {
    return {
      ok: false,
      error:
        (typeof data?.error === "string" && data.error) ||
        `Worker returned HTTP ${res.status}: ${text.slice(0, 180)}`,
    };
  }
  if (!data) {
    return { ok: false, error: `Invalid JSON from worker: ${text.slice(0, 180)}` };
  }
  return data as {
    ok: boolean;
    error?: string;
    queries_planned?: number;
    queries_executed?: Array<{ query_id: string; layer: string; track: string; query: string }>;
    urls_discovered?: number;
    urls_enqueued?: number;
    receipts_saved?: number;
    blocked_queued?: number;
    fetch_errors?: string[];
    warnings?: string[];
    elapsed_ms?: number;
    stats?: CaseStats;
  };
}

export async function createCase(payload: {
  case_id: string;
  title: string;
  brief: string;
  target_entities: string[];
  keywords: string[];
  aliases: string[];
  scope_mode: "OFFICIAL_AUDIT_ONLY" | "COMPLETE_WEB";
}) {
  const res = await fetch(`${WORKER_BASE}/api/cases`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  try {
    const data = JSON.parse(text);
    if (!res.ok) {
      return { ok: false, error: data?.error || `Worker returned HTTP ${res.status}` };
    }
    return data;
  } catch {
    return { ok: false, error: `Worker returned HTTP ${res.status}: ${text.slice(0, 180)}` };
  }
}

export async function fetchCaseStats(caseId: string): Promise<CaseStats> {
  const res = await fetch(`${WORKER_BASE}/api/case/${caseId}/stats`);
  return res.json();
}

export async function fetchCaseReceipts(caseId: string): Promise<XRayReceipt[]> {
  const res = await fetch(`${WORKER_BASE}/api/case/${caseId}/receipts`);
  const data = await res.json();
  return data.receipts ?? [];
}

export async function fetchCaseGraph(caseId: string): Promise<GraphData> {
  const res = await fetch(`${WORKER_BASE}/api/case/${caseId}/graph`);
  return res.json();
}

export async function fetchCaseTimeline(caseId: string): Promise<TimelineEvent[]> {
  const res = await fetch(`${WORKER_BASE}/api/case/${caseId}/timeline`);
  const data = await res.json();
  return data.events ?? [];
}

export async function fetchBlockQueue(caseId: string): Promise<BlockItem[]> {
  const res = await fetch(`${WORKER_BASE}/api/case/${caseId}/blocks`);
  const data = await res.json();
  return data.blocks ?? [];
}

export async function triggerFollowOn(
  caseId: string,
  trigger_type: "entity_pivot" | "receipt_refetch" | "domain_retry" | "hop_expand",
  target_value: string,
  notes = ""
) {
  const res = await fetch(`${WORKER_BASE}/api/case/${caseId}/follow-on`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ trigger_type, target_value, notes }),
  });
  return res.json();
}

export async function exportDnx(caseId: string, outputPath?: string) {
  const res = await fetch(`${WORKER_BASE}/api/case/${caseId}/export-dnx`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ output_path: outputPath }),
  });
  return res.json();
}

export async function fetchSupabasePreview(caseId: string) {
  const res = await fetch(`${WORKER_BASE}/api/case/${caseId}/supabase-preview`);
  return res.json();
}

export interface ProKeyVerifyResult {
  ok: boolean;
  status: "active" | "revoked" | "invalid" | "unconfigured" | "error";
  label?: string;
  key_preview?: string;
  message?: string;
}

/**
 * Verifies a Desktop (Pro) Access Key via the local worker RPC (which calls
 * Supabase RPC `verify_pro_access_key`) or directly against Supabase RPC using
 * ONLY the public anon key — zero service_role secret ever exists in Desktop.
 */
export async function verifyProAccessKey(
  keyText: string,
  options?: { supabaseUrl?: string; supabaseAnonKey?: string }
): Promise<ProKeyVerifyResult> {
  const cleaned = keyText.trim().toUpperCase();
  if (cleaned.length < 8) {
    return {
      ok: false,
      status: "invalid",
      message: "Enter a valid Pro Access Key (e.g., DNX-PRO-XXXX-XXXX-XXXX).",
    };
  }

  let workerErrorDetail = "";
  // Prefer local Python worker verification endpoint when online
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1800);
    const res = await fetch(`${WORKER_BASE}/api/pro-auth/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        key: cleaned,
        supabase_url: options?.supabaseUrl,
        supabase_anon_key: options?.supabaseAnonKey,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    const data = (await res.json().catch(() => null)) as ProKeyVerifyResult | null;
    if (data && data.status !== "unconfigured" && data.status !== "error") {
      return data;
    }
    if (data?.message) {
      workerErrorDetail = `Worker: ${data.message}`;
    }
  } catch (err) {
    workerErrorDetail = `Local worker unreachable (${err instanceof Error ? err.message : "offline"})`;
    // Fall back to direct Supabase anon RPC call below when worker isn't running
  }

  const injectedUrl =
    typeof __NEXUS_SUPABASE_URL__ === "string" ? __NEXUS_SUPABASE_URL__ : "";
  const injectedAnon =
    typeof __NEXUS_SUPABASE_ANON_KEY__ === "string" ? __NEXUS_SUPABASE_ANON_KEY__ : "";

  const sbUrl = (
    options?.supabaseUrl ||
    injectedUrl ||
    import.meta.env.VITE_SUPABASE_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const sbAnon = (
    options?.supabaseAnonKey ||
    injectedAnon ||
    import.meta.env.VITE_SUPABASE_ANON_KEY ||
    ""
  ).trim();

  if (!sbUrl || !sbAnon) {
    const msg =
      `Supabase URL / publishable anon key is missing from this desktop build (${workerErrorDetail || "no local worker"}). Rebuild with VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY configured.`;
    console.error("[ProAuth] Unconfigured:", msg);
    return {
      ok: false,
      status: "unconfigured",
      message: msg,
    };
  }

  try {
    const res = await fetch(`${sbUrl}/rest/v1/rpc/verify_pro_access_key`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: sbAnon,
        Authorization: `Bearer ${sbAnon}`,
      },
      body: JSON.stringify({ p_key_text: cleaned }),
    });
    if (!res.ok) {
      const bodyText = await res.text().catch(() => "");
      const msg = `Verification RPC returned HTTP ${res.status}${bodyText ? `: ${bodyText.slice(0, 180)}` : "."}`;
      console.error("[ProAuth] RPC HTTP error:", msg);
      return {
        ok: false,
        status: "error",
        message: msg,
      };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      status?: string;
      label?: string;
      key_preview?: string;
    };
    if (data.status === "active" && data.ok === true) {
      return {
        ok: true,
        status: "active",
        label: data.label || "",
        key_preview: data.key_preview || "",
      };
    }
    if (data.status === "revoked") {
      return {
        ok: false,
        status: "revoked",
        message: "This Pro Access Key has been deactivated/revoked by the administrator.",
      };
    }
    return {
      ok: false,
      status: "invalid",
      message: "Invalid or deleted Pro Access Key.",
    };
  } catch (err) {
    const msg = `Network error contacting verification server (${err instanceof Error ? err.message : "unknown"}). Check internet connection and firewall.`;
    console.error("[ProAuth] Network error:", msg, workerErrorDetail);
    return {
      ok: false,
      status: "error",
      message: msg,
    };
  }
}
