import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  ANALYST_SYSTEM_PROMPT,
  AUTH_MESSAGES,
  DEEP_TOKEN_COST,
  STANDARD_TOKEN_COST,
  TOKEN_RESET_DAYS,
  WEEKLY_TOKEN_LIMIT,
} from "@/lib/constants";
import {
  buildInvestigationQueries,
  normalizeKeywords,
} from "@/lib/query-builder";
import { incrementGlobalApiUsage } from "@/lib/usage-server";
import type {
  ConnectionType,
  ConstructedQuery,
  CreditsDelta,
  ExecutedQueryLog,
  InvestigateRequest,
  InvestigateResponse,
  NormalizedSearchDoc,
  ProofIntersection,
  ProviderFailureDetail,
  SearchProviderId,
  SourceType,
  TokenBalanceInfo,
} from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const SEARCH_TIMEOUT_MS = 18000;
const GEMINI_TIMEOUT_MS = 35000;
const MAX_DOCS_TO_GEMINI = 14;
const MAX_CHARS_PER_DOC = 2400;
const MAX_TOTAL_CONTEXT_CHARS = 32000;

interface ProviderCallResult {
  ok: boolean;
  docs: NormalizedSearchDoc[];
  statusCode?: number;
  error?: string;
  shouldFailover?: boolean;
}

function safeHttpUrl(raw: unknown): string {
  if (typeof raw !== "string") return "";
  try {
    const u = new URL(raw.trim());
    if (u.protocol === "http:" || u.protocol === "https:") {
      return u.toString();
    }
    return "";
  } catch {
    return "";
  }
}

function canonicalizeUrl(raw: string): string {
  try {
    const u = new URL(raw);
    u.hash = "";
    const dropParams = [
      "utm_source",
      "utm_medium",
      "utm_campaign",
      "utm_term",
      "utm_content",
      "fbclid",
      "gclid",
      "ref",
    ];
    dropParams.forEach((p) => u.searchParams.delete(p));
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    const path = u.pathname.replace(/\/+$/, "") || "/";
    const search = u.searchParams.toString();
    return `${host}${path}${search ? `?${search}` : ""}`;
  } catch {
    return raw.toLowerCase().trim();
  }
}

function stripBoilerplate(text: string): string {
  if (!text) return "";
  const cleaned = text
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\r\n/g, "\n");

  // Drop common navigation/cookie/footer noise lines
  const noisePattern =
    /^(accept cookies|cookie policy|subscribe now|sign in|log in|follow us on|share this article|all rights reserved|advertisement|skip to main content|read more:|click here|copyright ©)/i;

  const lines = cleaned
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l.length > 0 && !noisePattern.test(l));

  return lines.join(" ").replace(/\s+/g, " ").trim();
}

/**
 * Keeps the most evidence-rich excerpt around entity/keyword occurrences so Gemini
 * sees actual intersections rather than top-of-page menu text.
 */
function extractFocusedExcerpt(
  text: string,
  terms: string[],
  maxChars: number
): string {
  const cleaned = stripBoilerplate(text);
  if (cleaned.length <= maxChars) return cleaned;

  const lower = cleaned.toLowerCase();
  const hitPositions: number[] = [];

  for (const term of terms) {
    const t = term.toLowerCase().trim();
    if (t.length < 2) continue;
    let idx = lower.indexOf(t);
    let count = 0;
    while (idx !== -1 && count < 3) {
      hitPositions.push(idx);
      idx = lower.indexOf(t, idx + t.length);
      count += 1;
    }
  }

  if (hitPositions.length === 0) {
    return `${cleaned.slice(0, maxChars)}…`;
  }

  hitPositions.sort((a, b) => a - b);

  const windows: Array<[number, number]> = [];
  const half = 360;
  for (const pos of hitPositions) {
    const start = Math.max(0, pos - half);
    const end = Math.min(cleaned.length, pos + half);
    const prev = windows[windows.length - 1];
    if (prev && start <= prev[1] + 60) {
      prev[1] = Math.max(prev[1], end);
    } else {
      windows.push([start, end]);
    }
  }

  const slices: string[] = [];
  let used = 0;
  for (const [start, end] of windows) {
    if (used >= maxChars) break;
    const chunk = cleaned.slice(start, Math.min(end, start + (maxChars - used)));
    slices.push(chunk);
    used += chunk.length + 5;
  }

  return slices.join(" […] ").slice(0, maxChars);
}

function classifyHttpError(status: number, bodyText: string, providerLabel: string): string {
  const snippet = bodyText.replace(/\s+/g, " ").trim().slice(0, 140);
  if (status === 401 || status === 403) {
    return `${providerLabel} authentication rejected (${status}). Check your API key.`;
  }
  if (status === 429) {
    return `${providerLabel} rate limit reached (429 Too Many Requests).`;
  }
  if (status === 432 || status === 433) {
    return `${providerLabel} credit/plan limit exceeded (${status}).`;
  }
  if (status >= 500) {
    return `${providerLabel} temporary server error (${status}).`;
  }
  if (/quota|credit|limit|exceed|balance|insufficient/i.test(snippet)) {
    return `${providerLabel} quota exceeded (${status}): ${snippet}`;
  }
  return `${providerLabel} request failed (${status})${snippet ? `: ${snippet}` : "."}`;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function runTavilyQuery(
  query: ConstructedQuery,
  apiKey: string
): Promise<ProviderCallResult> {
  if (!apiKey.trim()) {
    return {
      ok: false,
      docs: [],
      error: "Tavily API key not configured.",
      shouldFailover: true,
    };
  }

  const payload: Record<string, unknown> = {
    query: query.tavilyQuery,
    search_depth: "basic",
    include_raw_content: true,
    max_results: 10,
  };

  if (query.startDate) payload.start_date = query.startDate;
  if (query.endDate) payload.end_date = query.endDate;

  try {
    const res = await fetchWithTimeout(
      "https://api.tavily.com/search",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey.trim()}`,
        },
        body: JSON.stringify(payload),
      },
      SEARCH_TIMEOUT_MS
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return {
        ok: false,
        docs: [],
        statusCode: res.status,
        error: classifyHttpError(res.status, errText, "Tavily"),
        shouldFailover: true,
      };
    }

    const data = (await res.json()) as {
      results?: Array<{
        title?: string;
        url?: string;
        content?: string;
        raw_content?: string | null;
        published_date?: string;
      }>;
    };

    const docs: NormalizedSearchDoc[] = (data.results ?? [])
      .map((r): NormalizedSearchDoc | null => {
        const url = safeHttpUrl(r.url);
        if (!url) return null;
        const body =
          (typeof r.raw_content === "string" && r.raw_content.trim().length > 80
            ? `${r.content ?? ""}\n${r.raw_content}`
            : r.content ?? "") || "";
        return {
          title: (r.title || url).trim(),
          url,
          canonicalUrl: canonicalizeUrl(url),
          content: body,
          publishedDate: r.published_date || undefined,
          provider: "tavily",
          queryLabel: query.label,
        };
      })
      .filter((d): d is NormalizedSearchDoc => d !== null);

    return { ok: true, docs };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return {
      ok: false,
      docs: [],
      error: isAbort
        ? "Tavily request timed out after 18s."
        : "Tavily network error or unreachable.",
      shouldFailover: true,
    };
  }
}

async function runSerperQuery(
  query: ConstructedQuery,
  apiKey: string
): Promise<ProviderCallResult> {
  if (!apiKey.trim()) {
    return {
      ok: false,
      docs: [],
      error: "Serper.dev API key not configured.",
      shouldFailover: true,
    };
  }

  try {
    const res = await fetchWithTimeout(
      "https://google.serper.dev/search",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-KEY": apiKey.trim(),
        },
        body: JSON.stringify({
          q: query.queryString,
          num: 10,
        }),
      },
      SEARCH_TIMEOUT_MS
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return {
        ok: false,
        docs: [],
        statusCode: res.status,
        error: classifyHttpError(res.status, errText, "Serper.dev"),
        shouldFailover: true,
      };
    }

    const data = (await res.json()) as {
      organic?: Array<{
        title?: string;
        link?: string;
        snippet?: string;
        date?: string;
        attributes?: Record<string, string>;
      }>;
    };

    const docs: NormalizedSearchDoc[] = (data.organic ?? [])
      .map((r): NormalizedSearchDoc | null => {
        const url = safeHttpUrl(r.link);
        if (!url) return null;
        const attrs = r.attributes
          ? Object.entries(r.attributes)
              .map(([k, v]) => `${k}: ${v}`)
              .join(" | ")
          : "";
        return {
          title: (r.title || url).trim(),
          url,
          canonicalUrl: canonicalizeUrl(url),
          content: [r.snippet ?? "", attrs].filter(Boolean).join(" "),
          publishedDate: r.date || undefined,
          provider: "serper",
          queryLabel: query.label,
        };
      })
      .filter((d): d is NormalizedSearchDoc => d !== null);

    return { ok: true, docs };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return {
      ok: false,
      docs: [],
      error: isAbort
        ? "Serper.dev request timed out after 18s."
        : "Serper.dev network error or unreachable.",
      shouldFailover: true,
    };
  }
}

function executeProvider(
  provider: SearchProviderId,
  query: ConstructedQuery,
  apiKeys: InvestigateRequest["apiKeys"]
): Promise<ProviderCallResult> {
  if (provider === "tavily") {
    return runTavilyQuery(query, apiKeys.tavilyKey);
  }
  return runSerperQuery(query, apiKeys.serperKey);
}

const VALID_CONNECTIONS: Set<ConnectionType> = new Set([
  "Direct Link",
  "Shared Intermediary",
  "Official Filing",
  "Co-mention",
]);

const VALID_SOURCES: Set<SourceType> = new Set([
  "Gov/PDF",
  "Court Record",
  "Independent",
  "News",
]);

function safeParseGeminiJson(rawText: string): {
  intersections: ProofIntersection[];
  refinementSuggestions: string[];
} {
  let candidate = rawText.trim();

  // Strip optional markdown code fences defensively
  if (candidate.startsWith("```")) {
    candidate = candidate.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
  }

  // Fallback slice to outermost JSON object if extra text leaked
  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  if (firstBrace > 0 && lastBrace > firstBrace) {
    candidate = candidate.slice(firstBrace, lastBrace + 1);
  }

  const parsed = JSON.parse(candidate) as {
    intersections?: Array<Record<string, unknown>>;
    refinementSuggestions?: unknown[];
  };

  const rawItems = Array.isArray(parsed.intersections)
    ? parsed.intersections.slice(0, 3)
    : [];

  const intersections: ProofIntersection[] = [];
  rawItems.forEach((item, idx) => {
    if (!item || typeof item !== "object") return;
    const url = safeHttpUrl(item.sourceUrl);
    const title = typeof item.title === "string" ? item.title.trim() : "";
    const summary = typeof item.summary === "string" ? item.summary.trim() : "";
    const proofQuote =
      typeof item.proofQuote === "string" ? item.proofQuote.trim() : "";

    if (!title || !summary || !proofQuote || !url) return;

    const connRaw =
      typeof item.connectionType === "string" ? item.connectionType.trim() : "";
    const connectionType: ConnectionType = VALID_CONNECTIONS.has(
      connRaw as ConnectionType
    )
      ? (connRaw as ConnectionType)
      : "Co-mention";

    const srcRaw =
      typeof item.sourceType === "string" ? item.sourceType.trim() : "";
    const sourceType: SourceType = VALID_SOURCES.has(srcRaw as SourceType)
      ? (srcRaw as SourceType)
      : /\.pdf($|\?)/i.test(url) || /\.(gov|gov\.in|nic\.in)\b/i.test(url)
        ? "Gov/PDF"
        : /indiankanoon\.org|court|judiciary/i.test(url)
          ? "Court Record"
          : "Independent";

    const pivotEntities = Array.isArray(item.pivotEntities)
      ? item.pivotEntities
          .filter((p): p is string => typeof p === "string")
          .map((p) => p.trim())
          .filter((p) => p.length > 1)
          .slice(0, 2)
      : [];

    intersections.push({
      id: `proof-${Date.now().toString(36)}-${idx}`,
      title,
      connectionType,
      sourceType,
      summary,
      proofQuote,
      sourceTitle:
        typeof item.sourceTitle === "string" && item.sourceTitle.trim()
          ? item.sourceTitle.trim()
          : new URL(url).hostname,
      sourceUrl: url,
      date:
        typeof item.date === "string" && item.date.trim()
          ? item.date.trim()
          : "Undated",
      pivotEntities,
    });
  });

  const refinementSuggestions = Array.isArray(parsed.refinementSuggestions)
    ? parsed.refinementSuggestions
        .filter((s): s is string => typeof s === "string")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 2)
    : [];

  return { intersections, refinementSuggestions };
}

export async function POST(req: NextRequest) {
  let body: InvestigateRequest;
  try {
    body = (await req.json()) as InvestigateRequest;
  } catch {
    return NextResponse.json<InvestigateResponse>(
      {
        status: "INVALID_INPUT",
        message: "Malformed JSON payload.",
        providerUsed: "none",
        failoverTriggered: false,
        providerErrors: [],
        queriesConstructed: [],
        queriesExecuted: [],
        totalSourcesRetrieved: 0,
        uniqueSourcesAnalyzed: 0,
        intersections: [],
        refinementSuggestions: [],
        creditsDelta: { tavily: 0, serper: 0, gemini: 0 },
        executedAt: new Date().toISOString(),
      },
      { status: 400 }
    );
  }

  const entityA = typeof body.entityA === "string" ? body.entityA.trim() : "";
  const entityB = typeof body.entityB === "string" ? body.entityB.trim() : "";
  const primaryKeywords = normalizeKeywords(
    Array.isArray(body.primaryKeywords) ? body.primaryKeywords : []
  );
  const secondaryKeywords = normalizeKeywords(
    Array.isArray(body.secondaryKeywords)
      ? body.secondaryKeywords
      : primaryKeywords.length === 0 && Array.isArray(body.keywords)
        ? body.keywords
        : []
  );
  const allKeywords = normalizeKeywords([...primaryKeywords, ...secondaryKeywords]);
  const maxQueries: 2 | 3 = body.maxQueries === 3 ? 3 : 2;
  const sourceScope =
    body.sourceScope === "independent" || body.sourceScope === "open"
      ? body.sourceScope
      : "official";
  const excludedDomains = Array.isArray(body.excludedDomains)
    ? body.excludedDomains.filter((d): d is string => typeof d === "string")
    : [];
  const failoverOrder =
    body.failoverOrder === "serper-first" ? "serper-first" : "tavily-first";
  const clientKeys = {
    geminiKey:
      typeof body.apiKeys?.geminiKey === "string" ? body.apiKeys.geminiKey.trim() : "",
    tavilyKey:
      typeof body.apiKeys?.tavilyKey === "string" ? body.apiKeys.tavilyKey.trim() : "",
    serperKey:
      typeof body.apiKeys?.serperKey === "string" ? body.apiKeys.serperKey.trim() : "",
  };

  // True BYOK mode only when the user supplies all 3 of their own keys
  const usingByok = Boolean(
    clientKeys.geminiKey && clientKeys.tavilyKey && clientKeys.serperKey
  );

  // Merge with server-side Vercel env vars (NEVER returned or exposed to client)
  const apiKeys = {
    geminiKey: clientKeys.geminiKey || (process.env.GEMINI_API_KEY?.trim() ?? ""),
    tavilyKey: clientKeys.tavilyKey || (process.env.TAVILY_API_KEY?.trim() ?? ""),
    serperKey: clientKeys.serperKey || (process.env.SERPER_API_KEY?.trim() ?? ""),
  };

  const isAdminRequest = body.authRole === "admin";
  const accessCode =
    typeof body.accessCode === "string" ? body.accessCode.trim() : "";
  const tokenCost =
    body.mode === "deeper"
      ? STANDARD_TOKEN_COST
      : maxQueries === 3
        ? DEEP_TOKEN_COST
        : STANDARD_TOKEN_COST;

  if (!entityA || !entityB) {
    return NextResponse.json<InvestigateResponse>(
      {
        status: "INVALID_INPUT",
        message: "Both Entity A and Entity B are required to locate factual intersections.",
        providerUsed: "none",
        failoverTriggered: false,
        providerErrors: [],
        queriesConstructed: [],
        queriesExecuted: [],
        totalSourcesRetrieved: 0,
        uniqueSourcesAnalyzed: 0,
        intersections: [],
        refinementSuggestions: [],
        creditsDelta: { tavily: 0, serper: 0, gemini: 0 },
        usedByok: usingByok,
        executedAt: new Date().toISOString(),
      },
      { status: 400 }
    );
  }

  // Server-side 5-token weekly currency check BEFORE calling Gemini, Tavily, or Serper.dev
  // Admin and full 3-key BYOK users are exempt from the token limit.
  let tokenBalance: TokenBalanceInfo | undefined;
  let tokenRowId: string | null = null;
  let pendingUsedAfterDeduction = 0;
  let pendingResetAt: string | null = null;
  let pendingWeekly2T = 0;
  let pendingWeekly3T = 0;
  let pendingTotal2T = 0;
  let pendingTotal3T = 0;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";

  const serverSupabase =
    supabaseUrl && supabaseAnonKey
      ? createClient(supabaseUrl, supabaseAnonKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : null;

  if (!isAdminRequest && !usingByok) {
    if (!/^[0-9]{6}$/.test(accessCode)) {
      return NextResponse.json<InvestigateResponse>(
        {
          status: "CODE_DEACTIVATED",
          message: AUTH_MESSAGES.invalidCode,
          providerUsed: "none",
          failoverTriggered: false,
          providerErrors: [],
          queriesConstructed: [],
          queriesExecuted: [],
          totalSourcesRetrieved: 0,
          uniqueSourcesAnalyzed: 0,
          intersections: [],
          refinementSuggestions: [],
          creditsDelta: { tavily: 0, serper: 0, gemini: 0 },
          usedByok: false,
          executedAt: new Date().toISOString(),
        },
        { status: 401 }
      );
    }

    if (!serverSupabase) {
      return NextResponse.json<InvestigateResponse>(
        {
          status: "TOKEN_EXHAUSTED",
          message:
            "Token verification service is not configured. Provide all 3 personal API keys to continue.",
          providerUsed: "none",
          failoverTriggered: false,
          providerErrors: [],
          queriesConstructed: [],
          queriesExecuted: [],
          totalSourcesRetrieved: 0,
          uniqueSourcesAnalyzed: 0,
          intersections: [],
          refinementSuggestions: [],
          creditsDelta: { tavily: 0, serper: 0, gemini: 0 },
          usedByok: false,
          executedAt: new Date().toISOString(),
        },
        { status: 503 }
      );
    }

    const { data: codeRow, error: codeErr } = await serverSupabase
      .from("access_codes")
      .select(
        "id, code, is_active, tokens_used, quota_reset_at, weekly_2_token_queries, weekly_3_token_queries, total_2_token_queries, total_3_token_queries"
      )
      .eq("code", accessCode)
      .maybeSingle();

    if (codeErr) {
      return NextResponse.json<InvestigateResponse>(
        {
          status: "GEMINI_ERROR",
          message: `Could not verify weekly token balance (${codeErr.message}).`,
          providerUsed: "none",
          failoverTriggered: false,
          providerErrors: [],
          queriesConstructed: [],
          queriesExecuted: [],
          totalSourcesRetrieved: 0,
          uniqueSourcesAnalyzed: 0,
          intersections: [],
          refinementSuggestions: [],
          creditsDelta: { tavily: 0, serper: 0, gemini: 0 },
          usedByok: false,
          executedAt: new Date().toISOString(),
        },
        { status: 500 }
      );
    }

    if (!codeRow || !codeRow.is_active) {
      return NextResponse.json<InvestigateResponse>(
        {
          status: "CODE_DEACTIVATED",
          message: AUTH_MESSAGES.deactivatedCode,
          providerUsed: "none",
          failoverTriggered: false,
          providerErrors: [],
          queriesConstructed: [],
          queriesExecuted: [],
          totalSourcesRetrieved: 0,
          uniqueSourcesAnalyzed: 0,
          intersections: [],
          refinementSuggestions: [],
          creditsDelta: { tavily: 0, serper: 0, gemini: 0 },
          usedByok: false,
          executedAt: new Date().toISOString(),
        },
        { status: 403 }
      );
    }

    const now = new Date();
    const rawResetAt = codeRow.quota_reset_at as string | null;
    const isExpired = rawResetAt
      ? now.getTime() >= new Date(rawResetAt).getTime()
      : false;

    const effectiveUsed = isExpired
      ? 0
      : Math.max(0, Number(codeRow.tokens_used ?? 0));
    const effectiveWeekly2T = isExpired
      ? 0
      : Math.max(0, Number(codeRow.weekly_2_token_queries ?? 0));
    const effectiveWeekly3T = isExpired
      ? 0
      : Math.max(0, Number(codeRow.weekly_3_token_queries ?? 0));
    const currentTotal2T = Math.max(0, Number(codeRow.total_2_token_queries ?? 0));
    const currentTotal3T = Math.max(0, Number(codeRow.total_3_token_queries ?? 0));
    const effectiveResetAt = isExpired ? null : rawResetAt;
    const remaining = Math.max(0, WEEKLY_TOKEN_LIMIT - effectiveUsed);

    if (isExpired) {
      // Reset ONLY weekly fields; permanent total_* counters are never reset
      await serverSupabase
        .from("access_codes")
        .update({
          tokens_used: 0,
          weekly_2_token_queries: 0,
          weekly_3_token_queries: 0,
          quota_reset_at: null,
        })
        .eq("id", codeRow.id);
    }

    tokenBalance = {
      tokensUsed: effectiveUsed,
      tokensLimit: WEEKLY_TOKEN_LIMIT,
      tokensRemaining: remaining,
      quotaResetAt: effectiveResetAt,
    };

    if (remaining < tokenCost) {
      return NextResponse.json<InvestigateResponse>(
        {
          status: "TOKEN_EXHAUSTED",
          message: `Insufficient weekly tokens (${remaining} / ${WEEKLY_TOKEN_LIMIT} left; this search requires ${tokenCost}). Add your own Gemini, Tavily, and Serper.dev API keys for unlimited access.`,
          providerUsed: "none",
          failoverTriggered: false,
          providerErrors: [],
          queriesConstructed: [],
          queriesExecuted: [],
          totalSourcesRetrieved: 0,
          uniqueSourcesAnalyzed: 0,
          intersections: [],
          refinementSuggestions: [],
          creditsDelta: { tavily: 0, serper: 0, gemini: 0 },
          tokenBalance,
          usedByok: false,
          executedAt: new Date().toISOString(),
        },
        { status: 402 }
      );
    }

    tokenRowId = String(codeRow.id);
    pendingUsedAfterDeduction = effectiveUsed + tokenCost;
    pendingWeekly2T = effectiveWeekly2T + (tokenCost === 2 ? 1 : 0);
    pendingWeekly3T = effectiveWeekly3T + (tokenCost === 3 ? 1 : 0);
    pendingTotal2T = currentTotal2T + (tokenCost === 2 ? 1 : 0);
    pendingTotal3T = currentTotal3T + (tokenCost === 3 ? 1 : 0);
    pendingResetAt =
      effectiveResetAt ??
      new Date(
        now.getTime() + TOKEN_RESET_DAYS * 24 * 60 * 60 * 1000
      ).toISOString();
  }

  const queriesConstructed = buildInvestigationQueries({
    entityA,
    entityB,
    keywords: allKeywords,
    primaryKeywords,
    secondaryKeywords,
    dateWindow: body.dateWindow,
    sourceScope,
    maxQueries,
    excludedDomains,
    mode: body.mode === "deeper" ? "deeper" : "standard",
  });

  const primaryProvider: SearchProviderId =
    failoverOrder === "serper-first" ? "serper" : "tavily";
  const secondaryProvider: SearchProviderId =
    primaryProvider === "tavily" ? "serper" : "tavily";

  const providerLabel = (id: SearchProviderId) =>
    id === "tavily" ? "Tavily" : "Serper.dev";

  const creditsDelta: CreditsDelta = { tavily: 0, serper: 0, gemini: 0 };
  const queriesExecuted: ExecutedQueryLog[] = [];
  const collectedDocs: NormalizedSearchDoc[] = [];
  const failureMap = new Map<SearchProviderId, ProviderFailureDetail>();

  let currentPrimaryDead = false;
  let currentSecondaryDead = false;
  let failoverTriggered = false;
  let failoverReason: string | undefined;
  const providersThatSucceeded = new Set<SearchProviderId>();

  const isParallelDeepMode = maxQueries === 3 && body.mode !== "deeper";

  if (isParallelDeepMode) {
    // 3-Token (Deep) Mode: Run BOTH Tavily and Serper.dev simultaneously via Promise.allSettled()
    const [tavilySettled, serperSettled] = await Promise.allSettled([
      Promise.all(queriesConstructed.map((q) => executeProvider("tavily", q, apiKeys))),
      Promise.all(queriesConstructed.map((q) => executeProvider("serper", q, apiKeys))),
    ]);

    const providerBatches: Array<{
      provider: SearchProviderId;
      settled: PromiseSettledResult<ProviderCallResult[]>;
    }> = [
      { provider: "tavily", settled: tavilySettled },
      { provider: "serper", settled: serperSettled },
    ];

    let tavilyCallsMade = 0;
    let serperCallsMade = 0;

    for (const { provider, settled } of providerBatches) {
      if (settled.status === "rejected") {
        const reason = `${providerLabel(provider)} parallel execution failed.`;
        console.warn(`[investigate parallel] provider=${provider} reason=${reason}`);
        failureMap.set(provider, { provider, reason });
        continue;
      }

      settled.value.forEach((res, idx) => {
        const query = queriesConstructed[idx];
        if (res.ok) {
          creditsDelta[provider] += 1;
          if (provider === "tavily") tavilyCallsMade += 1;
          if (provider === "serper") serperCallsMade += 1;
          providersThatSucceeded.add(provider);
          collectedDocs.push(...res.docs);
          queriesExecuted.push({
            id: `${query.id}-${provider}`,
            label: `${query.label} (${providerLabel(provider)})`,
            queryString: query.queryString,
            googleSearchUrl: query.googleSearchUrl,
            providerUsed: provider,
            resultCount: res.docs.length,
            creditsConsumed: 1,
            status: "ok",
          });
        } else {
          const reason = res.error || `${providerLabel(provider)} unavailable.`;
          console.warn(
            `[investigate parallel] provider=${provider} status=${res.statusCode ?? "n/a"} query=${query.id} reason=${reason}`
          );
          if (!failureMap.has(provider)) {
            failureMap.set(provider, {
              provider,
              reason,
              statusCode: res.statusCode,
            });
          }
          queriesExecuted.push({
            id: `${query.id}-${provider}`,
            label: `${query.label} (${providerLabel(provider)})`,
            queryString: query.queryString,
            googleSearchUrl: query.googleSearchUrl,
            providerUsed: provider,
            resultCount: 0,
            creditsConsumed: 0,
            status: "failed",
            error: reason,
          });
        }
      });
    }

    // Increment both providers' actual usage counters accurately in Supabase
    if (!usingByok) {
      const updates: Promise<void>[] = [];
      if (tavilyCallsMade > 0) {
        updates.push(incrementGlobalApiUsage("tavily", tavilyCallsMade));
      }
      if (serperCallsMade > 0) {
        updates.push(incrementGlobalApiUsage("serper", serperCallsMade));
      }
      if (updates.length > 0) {
        await Promise.all(updates);
      }
    }
  } else {
    // 2-Token (Standard) Mode: Strictly respect user's configured failover order
    // (Tavily → Serper.dev by default), calling secondary only if primary fails or returns empty
    for (const query of queriesConstructed) {
      let primaryReturnedEmpty = false;

      if (!currentPrimaryDead) {
        const res = await executeProvider(primaryProvider, query, apiKeys);
        if (res.ok) {
          creditsDelta[primaryProvider] += 1;
          if (!usingByok) {
            await incrementGlobalApiUsage(primaryProvider, 1);
          }
          providersThatSucceeded.add(primaryProvider);
          if (res.docs.length > 0) {
            collectedDocs.push(...res.docs);
            queriesExecuted.push({
              id: query.id,
              label: query.label,
              queryString: query.queryString,
              googleSearchUrl: query.googleSearchUrl,
              providerUsed: primaryProvider,
              resultCount: res.docs.length,
              creditsConsumed: 1,
              status: "ok",
            });
            continue;
          }
          primaryReturnedEmpty = true;
          failoverReason = `${providerLabel(primaryProvider)} returned 0 results; checked ${providerLabel(secondaryProvider)}.`;
          queriesExecuted.push({
            id: query.id,
            label: query.label,
            queryString: query.queryString,
            googleSearchUrl: query.googleSearchUrl,
            providerUsed: primaryProvider,
            resultCount: 0,
            creditsConsumed: 1,
            status: "ok",
          });
        } else {
          // Primary failed — record failure, log upstream error (no keys logged), and trigger failover
          currentPrimaryDead = true;
          const reason =
            res.error || `${providerLabel(primaryProvider)} unavailable.`;
          console.warn(
            `[investigate failover] primary=${primaryProvider} status=${res.statusCode ?? "n/a"} switching_to=${secondaryProvider} reason=${reason}`
          );
          failureMap.set(primaryProvider, {
            provider: primaryProvider,
            reason,
            statusCode: res.statusCode,
          });
          failoverReason = reason;
        }
      }

      // Attempt secondary provider only as automatic fallback (on failure or 0 results)
      if (!currentSecondaryDead) {
        failoverTriggered = true;
        const res = await executeProvider(secondaryProvider, query, apiKeys);
        if (res.ok) {
          creditsDelta[secondaryProvider] += 1;
          if (!usingByok) {
            await incrementGlobalApiUsage(secondaryProvider, 1);
          }
          providersThatSucceeded.add(secondaryProvider);
          collectedDocs.push(...res.docs);
          queriesExecuted.push({
            id: primaryReturnedEmpty ? `${query.id}-fallback` : query.id,
            label: primaryReturnedEmpty
              ? `${query.label} (${providerLabel(secondaryProvider)} Fallback)`
              : query.label,
            queryString: query.queryString,
            googleSearchUrl: query.googleSearchUrl,
            providerUsed: secondaryProvider,
            resultCount: res.docs.length,
            creditsConsumed: 1,
            status: "ok",
          });
          continue;
        }

        currentSecondaryDead = true;
        const secReason =
          res.error || `${providerLabel(secondaryProvider)} unavailable.`;
        failureMap.set(secondaryProvider, {
          provider: secondaryProvider,
          reason: secReason,
          statusCode: res.statusCode,
        });
      }

      if (primaryReturnedEmpty) continue;

      // Both providers failed for this query
      queriesExecuted.push({
        id: query.id,
        label: query.label,
        queryString: query.queryString,
        googleSearchUrl: query.googleSearchUrl,
        providerUsed: "none",
        resultCount: 0,
        creditsConsumed: 0,
        status: "failed",
        error: "Both search providers unavailable or exhausted.",
      });
    }
  }

  const providerErrors = Array.from(failureMap.values());
  const providerUsed: InvestigateResponse["providerUsed"] =
    providersThatSucceeded.size === 0
      ? "none"
      : providersThatSucceeded.size > 1
        ? "mixed"
        : Array.from(providersThatSucceeded)[0];

  // Total exhaustion fallback when zero providers succeeded (no tokens deducted)
  if (providersThatSucceeded.size === 0) {
    return NextResponse.json<InvestigateResponse>({
      status: "ALL_PROVIDERS_EXHAUSTED",
      message:
        "Both configured search providers are unavailable, missing keys, or have reached their limits. You can still execute the generated Boolean Google Dorks directly below at zero cost.",
      providerUsed: "none",
      failoverTriggered,
      failoverReason,
      providerErrors,
      queriesConstructed,
      queriesExecuted,
      totalSourcesRetrieved: 0,
      uniqueSourcesAnalyzed: 0,
      intersections: [],
      refinementSuggestions: [],
      creditsDelta,
      tokenBalance,
      usedByok: usingByok,
      executedAt: new Date().toISOString(),
    });
  }

  // Deduplicate documents by canonical URL
  const dedupedMap = new Map<string, NormalizedSearchDoc>();
  for (const doc of collectedDocs) {
    const existing = dedupedMap.get(doc.canonicalUrl);
    if (!existing || doc.content.length > existing.content.length) {
      dedupedMap.set(doc.canonicalUrl, doc);
    }
  }
  const uniqueDocs = Array.from(dedupedMap.values());

  // Require Gemini key for strict fact extraction
  if (!apiKeys.geminiKey.trim()) {
    return NextResponse.json<InvestigateResponse>({
      status: "GEMINI_ERROR",
      message:
        `Retrieved ${uniqueDocs.length} unique record${uniqueDocs.length === 1 ? "" : "s"}, but no Gemini API key is configured to verify verbatim intersections. Add a free Gemini key in Settings & Quotas.`,
      providerUsed,
      failoverTriggered,
      failoverReason,
      providerErrors,
      queriesConstructed,
      queriesExecuted,
      totalSourcesRetrieved: collectedDocs.length,
      uniqueSourcesAnalyzed: uniqueDocs.length,
      intersections: [],
      refinementSuggestions: [],
      creditsDelta,
      tokenBalance,
      usedByok: usingByok,
      executedAt: new Date().toISOString(),
    });
  }

  // Short-circuit if search providers returned zero documents
  if (uniqueDocs.length === 0) {
    return NextResponse.json<InvestigateResponse>({
      status: "EMPTY",
      providerUsed,
      failoverTriggered,
      failoverReason,
      providerErrors,
      queriesConstructed,
      queriesExecuted,
      totalSourcesRetrieved: 0,
      uniqueSourcesAnalyzed: 0,
      intersections: [],
      refinementSuggestions: [
        `Try alternate spellings, initials, or corporate registry names for "${entityA}" and "${entityB}".`,
        `Broaden the clue keywords or expand the date window to capture older filings.`,
      ],
      creditsDelta,
      tokenBalance,
      usedByok: usingByok,
      executedAt: new Date().toISOString(),
    });
  }

  // Strict 3-tier relevance ranking:
  //   Tier 1 (Top): Matches ALL Primary keywords + one or more Secondary keywords
  //   Tier 2:       Matches ALL Primary keywords (boosted for official/gov/primary-record domains)
  //   Tier 3:       Matches partial Primary or Secondary keywords
  const focusTerms = [entityA, entityB, ...primaryKeywords, ...secondaryKeywords];
  const pdfPattern = /\.pdf($|\?|#)/i;
  const officialRecordPattern =
    /\.(gov|gov\.in|nic\.in)\b|egazette\.gov\.in|sansad\.in|eci\.gov\.in|myneta\.info|indiankanoon\.org|usaspending\.gov/i;
  const eduOrgPattern = /\.(edu|org)(\.[a-z]{2})?\b/i;

  const scoredDocs = uniqueDocs
    .map((doc) => {
      const hay = `${doc.title} ${doc.content}`.toLowerCase();
      const titleLower = doc.title.toLowerCase();
      const isPdf = pdfPattern.test(doc.url);
      const isOfficial = officialRecordPattern.test(doc.url);
      const isEduOrg = !isOfficial && eduOrgPattern.test(doc.url);

      const primaryMatched = primaryKeywords.filter((k) =>
        hay.includes(k.toLowerCase())
      ).length;
      const secondaryMatched = secondaryKeywords.filter((k) =>
        hay.includes(k.toLowerCase())
      ).length;
      const matchesAllPrimary =
        primaryKeywords.length > 0 && primaryMatched === primaryKeywords.length;

      let tier: 1 | 2 | 3 = 3;
      let score = 1000;
      if (matchesAllPrimary && secondaryMatched > 0) {
        tier = 1;
        score = 3000;
      } else if (matchesAllPrimary) {
        tier = 2;
        score = 2000;
      }

      // Bonus weights prioritizing actual paper trails, PDFs, gov/court/parliament, edu/org
      if (hay.includes(entityA.toLowerCase())) score += 80;
      if (hay.includes(entityB.toLowerCase())) score += 80;
      if (isPdf) score += 260;
      if (isOfficial) score += 220;
      if (isEduOrg) score += 110;
      score += primaryMatched * 60;
      score += secondaryMatched * 25;
      if (primaryKeywords.some((k) => titleLower.includes(k.toLowerCase()))) {
        score += 40;
      }

      return { doc, score, tier, primaryMatched, secondaryMatched, isOfficial: isOfficial || isPdf, isPdf, isEduOrg };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_DOCS_TO_GEMINI);

  let totalChars = 0;
  const formattedSources: string[] = [];
  for (let i = 0; i < scoredDocs.length; i += 1) {
    const { doc, tier, primaryMatched, secondaryMatched, isOfficial } =
      scoredDocs[i];
    const remaining = MAX_TOTAL_CONTEXT_CHARS - totalChars;
    if (remaining < 300) break;
    const excerpt = extractFocusedExcerpt(
      doc.content,
      focusTerms,
      Math.min(MAX_CHARS_PER_DOC, remaining)
    );
    const block = [
      `[SOURCE ${i + 1}]`,
      `Relevance Tier: Tier ${tier} (${primaryMatched}/${primaryKeywords.length} Primary, ${secondaryMatched}/${secondaryKeywords.length} Secondary${isOfficial ? ", Official/Primary Record" : ""})`,
      `Title: ${doc.title}`,
      `URL: ${doc.url}`,
      doc.publishedDate ? `Date: ${doc.publishedDate}` : "Date: Undated",
      `Query Origin: ${doc.queryLabel}`,
      `Text: ${excerpt || "(No body snippet returned)"}`,
    ].join("\n");
    formattedSources.push(block);
    totalChars += block.length;
  }

  const userPrompt = [
    `INVESTIGATION TARGET`,
    `Entity A: ${entityA}`,
    `Entity B: ${entityB}`,
    `Primary Keywords (REQUIRED / TOP PRIORITY): ${primaryKeywords.length > 0 ? primaryKeywords.join(", ") : "(none specified)"}`,
    `Secondary Keywords (OPTIONAL / SUPPORTING CONTEXT): ${secondaryKeywords.length > 0 ? secondaryKeywords.join(", ") : "(none specified)"}`,
    `Source Scope: ${sourceScope === "open" ? "Complete Web (Hybrid: General Web + Official/Gov/Primary Records)" : sourceScope}`,
    "",
    `STRICT ANALYST PRIORITY RULES:`,
    `1. Analyze ONLY the ${formattedSources.length} retrieved source excerpts below. Every proofQuote MUST be copied verbatim from the provided source text.`,
    `2. Strongly prioritize primary-source paper trails — PDFs, gov.in, nic.in, egazette.gov.in, sansad.in, eci.gov.in, myneta.info, indiankanoon.org, .gov, .edu, and .org documents — over mainstream news articles.`,
    `3. DROP or deprioritize generic news articles that only connect Entity A and Entity B without directly addressing the Primary Keywords.`,
    `4. Only include an intersection when Entity A and Entity B explicitly connect or co-occur in the same source text.`,
    "",
    formattedSources.join("\n\n---\n\n"),
  ].join("\n");

  try {
    const geminiRes = await fetchWithTimeout(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKeys.geminiKey.trim(),
        },
        body: JSON.stringify({
          system_instruction: {
            parts: [{ text: ANALYST_SYSTEM_PROMPT }],
          },
          contents: [
            {
              role: "user",
              parts: [{ text: userPrompt }],
            },
          ],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.1,
          },
        }),
      },
      GEMINI_TIMEOUT_MS
    );

    if (!geminiRes.ok) {
      const errText = await geminiRes.text().catch(() => "");
      return NextResponse.json<InvestigateResponse>({
        status: "GEMINI_ERROR",
        message: classifyHttpError(geminiRes.status, errText, "Gemini 3 Flash"),
        providerUsed,
        failoverTriggered,
        failoverReason,
        providerErrors,
        queriesConstructed,
        queriesExecuted,
        totalSourcesRetrieved: collectedDocs.length,
        uniqueSourcesAnalyzed: formattedSources.length,
        intersections: [],
        refinementSuggestions: [],
        creditsDelta,
        tokenBalance,
        usedByok: usingByok,
        executedAt: new Date().toISOString(),
      });
    }

    creditsDelta.gemini += 1;
    if (!usingByok) {
      await incrementGlobalApiUsage("gemini", 1);
    }

    const geminiJson = (await geminiRes.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const rawModelText =
      geminiJson.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? "")
        .join("") ?? "";

    if (!rawModelText.trim()) {
      return NextResponse.json<InvestigateResponse>({
        status: "GEMINI_ERROR",
        message:
          "Gemini returned an empty response. Please retry or review the executed queries manually.",
        providerUsed,
        failoverTriggered,
        failoverReason,
        providerErrors,
        queriesConstructed,
        queriesExecuted,
        totalSourcesRetrieved: collectedDocs.length,
        uniqueSourcesAnalyzed: formattedSources.length,
        intersections: [],
        refinementSuggestions: [],
        creditsDelta,
        executedAt: new Date().toISOString(),
      });
    }

    let parsed;
    try {
      parsed = safeParseGeminiJson(rawModelText);
    } catch {
      return NextResponse.json<InvestigateResponse>({
        status: "GEMINI_ERROR",
        message:
          "Gemini response could not be parsed as strict JSON. Please retry the investigation.",
        providerUsed,
        failoverTriggered,
        failoverReason,
        providerErrors,
        queriesConstructed,
        queriesExecuted,
        totalSourcesRetrieved: collectedDocs.length,
        uniqueSourcesAnalyzed: formattedSources.length,
        intersections: [],
        refinementSuggestions: [],
        creditsDelta,
        tokenBalance,
        usedByok: usingByok,
        executedAt: new Date().toISOString(),
      });
    }

    // Deduct weekly tokens AND increment weekly + permanent 2T/3T query counters
    // ONLY after both search AND Gemini extraction succeed cleanly.
    if (tokenRowId && serverSupabase) {
      await serverSupabase
        .from("access_codes")
        .update({
          tokens_used: pendingUsedAfterDeduction,
          quota_reset_at: pendingResetAt,
          weekly_2_token_queries: pendingWeekly2T,
          weekly_3_token_queries: pendingWeekly3T,
          total_2_token_queries: pendingTotal2T,
          total_3_token_queries: pendingTotal3T,
        })
        .eq("id", tokenRowId);

      tokenBalance = {
        tokensUsed: pendingUsedAfterDeduction,
        tokensLimit: WEEKLY_TOKEN_LIMIT,
        tokensRemaining: Math.max(0, WEEKLY_TOKEN_LIMIT - pendingUsedAfterDeduction),
        quotaResetAt: pendingResetAt,
      };
    }

    return NextResponse.json<InvestigateResponse>({
      status: parsed.intersections.length > 0 ? "OK" : "EMPTY",
      providerUsed,
      failoverTriggered,
      failoverReason,
      providerErrors,
      queriesConstructed,
      queriesExecuted,
      totalSourcesRetrieved: collectedDocs.length,
      uniqueSourcesAnalyzed: formattedSources.length,
      intersections: parsed.intersections,
      refinementSuggestions:
        parsed.refinementSuggestions.length > 0
          ? parsed.refinementSuggestions
          : [
              `Search "${entityA}" with known subsidiaries, trusts, or family members alongside "${entityB}".`,
              `Remove narrow keyword constraints or switch to Official & Primary Records for direct filings.`,
            ],
      creditsDelta,
      tokenBalance,
      usedByok: usingByok,
      executedAt: new Date().toISOString(),
    });
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return NextResponse.json<InvestigateResponse>({
      status: "GEMINI_ERROR",
      message: isAbort
        ? "Gemini analysis timed out after 35s."
        : "Unable to reach Gemini API. Check your network and API key.",
      providerUsed,
      failoverTriggered,
      failoverReason,
      providerErrors,
      queriesConstructed,
      queriesExecuted,
      totalSourcesRetrieved: collectedDocs.length,
      uniqueSourcesAnalyzed: formattedSources.length,
      intersections: [],
      refinementSuggestions: [],
      creditsDelta,
      tokenBalance,
      usedByok: usingByok,
      executedAt: new Date().toISOString(),
    });
  }
}
