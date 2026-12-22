import {
  OFFICIAL_EXTENDED_CLAUSE,
  OFFICIAL_PRIMARY_CLAUSE,
} from "./constants";
import type { ConstructedQuery, DateWindow, SourceScope } from "./types";

/**
 * Cleanly wraps an entity name in double quotes after stripping unsafe nested quotes.
 */
function quotePhrase(raw: string): string {
  const cleaned = raw.replace(/["“”]/g, "").replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  return `"${cleaned}"`;
}

/**
 * Sanitizes and deduplicates clue keywords.
 */
export function normalizeKeywords(keywords: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of keywords) {
    const cleaned = raw
      .replace(/["“”()]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
  }
  return out;
}

/**
 * Bundles multiple clue keywords into a single parenthesized Boolean OR group
 * so investigating many clues consumes only 1 search credit.
 */
export function buildBooleanOrGroup(keywords: string[]): string {
  const clean = normalizeKeywords(keywords);
  if (clean.length === 0) return "";
  if (clean.length === 1) {
    return clean[0].includes(" ") ? `"${clean[0]}"` : clean[0];
  }
  const terms = clean.map((k) => (k.includes(" ") ? `"${k}"` : k));
  return `(${terms.join(" OR ")})`;
}

/**
 * Cleans user-supplied domain entries for `-site:` exclusion syntax.
 */
export function normalizeDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0]
    .replace(/[^a-z0-9.-]/g, "");
}

export function buildExclusionClause(domains: string[]): string {
  const unique = Array.from(
    new Set(domains.map(normalizeDomain).filter((d) => d.includes(".")))
  );
  if (unique.length === 0) return "";
  return unique.map((d) => `-site:${d}`).join(" ");
}

function getLastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export interface ParsedDateBounds {
  startDate?: string;   // YYYY-MM-DD
  endDate?: string;     // YYYY-MM-DD
  googleClause: string; // e.g., "after:2022-01-01 before:2024-12-31"
}

export function parseDateWindow(dateWindow?: DateWindow): ParsedDateBounds {
  if (!dateWindow) return { googleClause: "" };

  const parts: string[] = [];
  let startDate: string | undefined;
  let endDate: string | undefined;

  const fromY = Number(dateWindow.fromYear);
  if (Number.isInteger(fromY) && fromY >= 1900 && fromY <= 2100) {
    const m =
      dateWindow.fromMonth && /^(0[1-9]|1[0-2])$/.test(dateWindow.fromMonth)
        ? dateWindow.fromMonth
        : "01";
    startDate = `${fromY}-${m}-01`;
    parts.push(`after:${startDate}`);
  }

  const toY = Number(dateWindow.toYear);
  if (Number.isInteger(toY) && toY >= 1900 && toY <= 2100) {
    const m =
      dateWindow.toMonth && /^(0[1-9]|1[0-2])$/.test(dateWindow.toMonth)
        ? dateWindow.toMonth
        : "12";
    const lastDay = String(getLastDayOfMonth(toY, Number(m))).padStart(2, "0");
    endDate = `${toY}-${m}-${lastDay}`;
    parts.push(`before:${endDate}`);
  }

  // Ensure start <= end if both set; otherwise swap cleanly
  if (startDate && endDate && startDate > endDate) {
    return {
      startDate: endDate,
      endDate: startDate,
      googleClause: `after:${endDate} before:${startDate}`,
    };
  }

  return {
    startDate,
    endDate,
    googleClause: parts.join(" "),
  };
}

export function buildGoogleSearchUrl(query: string): string {
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
}

export interface BuildQueriesInput {
  entityA: string;
  entityB: string;
  keywords: string[];
  dateWindow?: DateWindow;
  sourceScope: SourceScope;
  maxQueries: 2 | 3;
  excludedDomains: string[];
  mode?: "standard" | "deeper";
}

/**
 * Constructs strictly 2 or 3 surgical boolean queries (or 1 targeted query when mode === "deeper").
 */
export function buildInvestigationQueries(
  input: BuildQueriesInput
): ConstructedQuery[] {
  const entA = quotePhrase(input.entityA);
  const entB = quotePhrase(input.entityB);
  const keywordGroup = buildBooleanOrGroup(input.keywords);
  const coreParts = [entA, entB, keywordGroup].filter(Boolean);
  const core = coreParts.join(" ");

  const dateBounds = parseDateWindow(input.dateWindow);
  const exclusions = buildExclusionClause(input.excludedDomains);

  const appendDate = (base: string) =>
    [base, dateBounds.googleClause].filter(Boolean).join(" ").trim();

  // Deeper single-credit sweep used by "Run Deeper (+1 Search)"
  if (input.mode === "deeper") {
    const rawCoreNoOr = [entA, entB].filter(Boolean).join(" ");
    const deeperTavily =
      input.sourceScope === "official"
        ? `${rawCoreNoOr} (affidavit OR report OR minutes OR order OR notice OR circular OR filing)`
        : exclusions
          ? `${rawCoreNoOr} ${exclusions}`
          : `${rawCoreNoOr} (report OR record OR filing OR investigation OR document)`;
    const deeperGoogle = appendDate(deeperTavily);
    return [
      {
        id: "q-deeper",
        label: "Query +1 · Deeper Sweep",
        purpose:
          input.sourceScope === "official"
            ? "Broadened primary filing & record sweep without restrictive clue terms"
            : "Broadened independent & open-record co-occurrence sweep",
        queryString: deeperGoogle,
        tavilyQuery: deeperTavily,
        startDate: dateBounds.startDate,
        endDate: dateBounds.endDate,
        googleSearchUrl: buildGoogleSearchUrl(deeperGoogle),
      },
    ];
  }

  // Query 1: Direct Co-occurrence (respects scope when budget is 2)
  const q1Base =
    input.sourceScope === "independent" && exclusions && input.maxQueries === 2
      ? `${core} ${exclusions}`
      : core;
  const q1Google = appendDate(q1Base);

  const query1: ConstructedQuery = {
    id: "q-1",
    label: "Query 1 · Direct Co-occurrence",
    purpose:
      input.sourceScope === "independent" && input.maxQueries === 2
        ? "Direct link sweep excluding major mainstream & encyclopedia domains"
        : "Direct entity-pair co-occurrence with bundled Boolean OR keywords",
    queryString: q1Google,
    tavilyQuery: q1Base,
    startDate: dateBounds.startDate,
    endDate: dateBounds.endDate,
    googleSearchUrl: buildGoogleSearchUrl(q1Google),
  };

  // Query 2: Official & PDF Sweep
  const officialClause =
    input.sourceScope === "official"
      ? OFFICIAL_EXTENDED_CLAUSE
      : OFFICIAL_PRIMARY_CLAUSE;
  const q2Base = `${core} ${officialClause}`;
  const q2Google = appendDate(q2Base);

  const query2: ConstructedQuery = {
    id: "q-2",
    label: "Query 2 · Official & PDF Sweep",
    purpose:
      input.sourceScope === "official"
        ? "Deep sweep of .gov, .gov.in, .nic.in, court, election affidavit, spending & PDF records"
        : "Targets public filings, courts, government portals, and downloadable PDFs",
    queryString: q2Google,
    tavilyQuery: q2Base,
    startDate: dateBounds.startDate,
    endDate: dateBounds.endDate,
    googleSearchUrl: buildGoogleSearchUrl(q2Google),
  };

  if (input.maxQueries === 2) {
    return [query1, query2];
  }

  // Query 3: Independent / non-mainstream sweep applying -site: exclusions
  const q3Base = exclusions
    ? `${core} ${exclusions}`
    : `${core} (blog OR investigation OR archive OR report)`;
  const q3Google = appendDate(q3Base);

  const query3: ConstructedQuery = {
    id: "q-3",
    label: "Query 3 · Independent Sweep",
    purpose:
      exclusions
        ? "Surfaces smaller outlets, registries & independent reporting by excluding blocklisted domains"
        : "Secondary open-web sweep targeting archives, blogs, and investigative reports",
    queryString: q3Google,
    tavilyQuery: q3Base,
    startDate: dateBounds.startDate,
    endDate: dateBounds.endDate,
    googleSearchUrl: buildGoogleSearchUrl(q3Google),
  };

  return [query1, query2, query3];
}
