import {
  OFFICIAL_EXTENDED_CLAUSE,
  OFFICIAL_PRIMARY_CLAUSE,
  PAPER_TRAIL_MAINSTREAM_EXCLUSIONS,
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
 * Wraps every Primary Keyword in double quotes for strict matching in Tavily/Serper
 * so generic articles that ignore them do not dominate results.
 */
export function buildStrictPrimaryGroup(keywords: string[]): string {
  const clean = normalizeKeywords(keywords);
  if (clean.length === 0) return "";
  return clean.map((k) => quotePhrase(k)).filter(Boolean).join(" ");
}

/**
 * Bundles multiple secondary/supporting clue keywords into a single parenthesized
 * Boolean OR group so investigating many clues consumes only 1 search credit.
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
  keywords?: string[];
  primaryKeywords?: string[];
  secondaryKeywords?: string[];
  dateWindow?: DateWindow;
  sourceScope: SourceScope;
  maxQueries: 2 | 3;
  excludedDomains: string[];
  mode?: "standard" | "deeper";
}

/**
 * Constructs strictly 2 or 3 surgical boolean queries (or 1 targeted query when mode === "deeper").
 * Primary Keywords are strictly quoted so search engines prioritize exact matches.
 */
export function buildInvestigationQueries(
  input: BuildQueriesInput
): ConstructedQuery[] {
  const entA = quotePhrase(input.entityA);
  const entB = quotePhrase(input.entityB);

  const primaryList = normalizeKeywords(
    input.primaryKeywords && input.primaryKeywords.length > 0
      ? input.primaryKeywords
      : []
  );
  const secondaryList = normalizeKeywords(
    input.secondaryKeywords && input.secondaryKeywords.length > 0
      ? input.secondaryKeywords
      : input.primaryKeywords && input.primaryKeywords.length > 0
        ? []
        : input.keywords ?? []
  );

  const strictPrimaryGroup = buildStrictPrimaryGroup(primaryList);
  const secondaryOrGroup = buildBooleanOrGroup(secondaryList);

  const strictCore = [entA, entB, strictPrimaryGroup].filter(Boolean).join(" ");
  const hybridCore = [entA, entB, strictPrimaryGroup, secondaryOrGroup]
    .filter(Boolean)
    .join(" ");

  const dateBounds = parseDateWindow(input.dateWindow);
  const exclusions = buildExclusionClause(input.excludedDomains);

  const appendDate = (base: string) =>
    [base, dateBounds.googleClause].filter(Boolean).join(" ").trim();

  // Deeper single-credit sweep used by "Run Deeper (+1 Search)"
  if (input.mode === "deeper") {
    const deeperTavily =
      input.sourceScope === "official"
        ? `${strictCore} (affidavit OR report OR minutes OR order OR notice OR circular OR filing OR tender OR gazette)`
        : exclusions
          ? `${strictCore} ${exclusions}`
          : `${strictCore} (report OR record OR filing OR investigation OR document)`;
    const deeperGoogle = appendDate(deeperTavily);
    return [
      {
        id: "q-deeper",
        label: "Query +1 · Deeper Sweep",
        purpose:
          input.sourceScope === "official"
            ? "Broadened primary filing & record sweep preserving strict Primary Keywords"
            : "Broadened independent & open-record sweep preserving strict Primary Keywords",
        queryString: deeperGoogle,
        tavilyQuery: deeperTavily,
        startDate: dateBounds.startDate,
        endDate: dateBounds.endDate,
        googleSearchUrl: buildGoogleSearchUrl(deeperGoogle),
      },
    ];
  }

  // Query 1: General Web / News / Investigative sweep matching Primary + Secondary keywords
  const q1Base =
    input.sourceScope === "independent" && exclusions && input.maxQueries === 2
      ? `${hybridCore} ${exclusions}`
      : hybridCore;
  const q1Google = appendDate(q1Base);

  const query1: ConstructedQuery = {
    id: "q-1",
    label:
      input.sourceScope === "open"
        ? "Query 1 · General Web & News (Hybrid)"
        : "Query 1 · Direct Co-occurrence",
    purpose:
      input.sourceScope === "independent" && input.maxQueries === 2
        ? "Direct link sweep with strict Primary Keywords excluding mainstream domains"
        : "General web, news & investigative journalism matching strict Primary + Secondary keywords",
    queryString: q1Google,
    tavilyQuery: q1Base,
    startDate: dateBounds.startDate,
    endDate: dateBounds.endDate,
    googleSearchUrl: buildGoogleSearchUrl(q1Google),
  };

  // Query 2: Dedicated Paper-Trail Dork Query (PDFs, gov.in, nic.in, egazette, court, parliament, edu)
  // Excludes mainstream news aggregators and prefers Serper.dev (raw Google operator fidelity)
  const officialClause =
    input.sourceScope === "official"
      ? OFFICIAL_EXTENDED_CLAUSE
      : OFFICIAL_PRIMARY_CLAUSE;
  const paperTrailExclusions = buildExclusionClause([
    ...PAPER_TRAIL_MAINSTREAM_EXCLUSIONS,
    ...input.excludedDomains,
  ]);
  const q2Core = input.sourceScope === "open" ? strictCore : hybridCore;
  const q2Base = `${q2Core} ${officialClause} ${paperTrailExclusions}`.trim();
  const q2Google = appendDate(q2Base);

  const query2: ConstructedQuery = {
    id: "q-2",
    label: "Query 2 · Paper-Trail Dork (PDF & Official Records)",
    purpose:
      "Targets raw PDFs, gov.in, nic.in, egazette.gov.in, indiankanoon.org, sansad.in, gov & edu while excluding mainstream news",
    queryString: q2Google,
    tavilyQuery: q2Base,
    startDate: dateBounds.startDate,
    endDate: dateBounds.endDate,
    googleSearchUrl: buildGoogleSearchUrl(q2Google),
    preferSerper: true,
  };

  if (input.maxQueries === 2) {
    return [query1, query2];
  }

  // Query 3: Independent / non-mainstream sweep applying -site: exclusions + Primary/Secondary keywords
  const q3Base = exclusions
    ? `${hybridCore} ${exclusions}`
    : `${hybridCore} (blog OR investigation OR archive OR report)`;
  const q3Google = appendDate(q3Base);

  const query3: ConstructedQuery = {
    id: "q-3",
    label: "Query 3 · Independent Sweep",
    purpose: exclusions
      ? "Surfaces smaller outlets, registries & independent reporting by excluding blocklisted domains"
      : "Secondary open-web sweep targeting archives, blogs, and investigative reports",
    queryString: q3Google,
    tavilyQuery: q3Base,
    startDate: dateBounds.startDate,
    endDate: dateBounds.endDate,
    googleSearchUrl: buildGoogleSearchUrl(q3Google),
    preferSerper: true,
  };

  return [query1, query2, query3];
}
