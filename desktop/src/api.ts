import type { BlockItem, CaseStats, GraphData, TimelineEvent, XRayReceipt } from "./types";

const WORKER_BASE = "http://127.0.0.1:8765";

export async function checkWorkerHealth(): Promise<{
  ok: boolean;
  vault_path?: string;
  journal_mode?: string;
  status?: string;
}> {
  try {
    const res = await fetch(`${WORKER_BASE}/health`, { cache: "no-store" });
    if (!res.ok) return { ok: false };
    return await res.json();
  } catch {
    return { ok: false };
  }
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
  return res.json();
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

  // Prefer local Python worker verification endpoint when online
  try {
    const res = await fetch(`${WORKER_BASE}/api/pro-auth/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        key: cleaned,
        supabase_url: options?.supabaseUrl,
        supabase_anon_key: options?.supabaseAnonKey,
      }),
    });
    const data = (await res.json().catch(() => null)) as ProKeyVerifyResult | null;
    if (data && data.status !== "unconfigured") {
      return data;
    }
  } catch {
    // Fall back to direct Supabase anon RPC call below when worker isn't running
  }

  const sbUrl = (
    options?.supabaseUrl ||
    (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_SUPABASE_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const sbAnon = (
    options?.supabaseAnonKey ||
    (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_SUPABASE_ANON_KEY ||
    ""
  ).trim();

  if (!sbUrl || !sbAnon) {
    return {
      ok: false,
      status: "unconfigured",
      message:
        "Supabase URL / anon key not configured. Start the local worker with env vars or enter your Supabase URL and public anon key.",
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
      return {
        ok: false,
        status: "error",
        message: `Verification server returned HTTP ${res.status}.`,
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
  } catch {
    return {
      ok: false,
      status: "error",
      message: "Network error while verifying Pro Access Key.",
    };
  }
}
