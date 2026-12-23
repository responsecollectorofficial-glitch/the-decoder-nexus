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
