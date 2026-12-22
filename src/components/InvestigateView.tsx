"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Globe,
  Loader2,
  Newspaper,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import {
  DEEP_TOKEN_COST,
  MONTH_OPTIONS,
  STANDARD_TOKEN_COST,
  SUGGESTED_CLUE_KEYWORDS,
  WEEKLY_TOKEN_LIMIT,
  buildYearOptions,
} from "@/lib/constants";
import {
  buildBooleanOrGroup,
  buildStrictPrimaryGroup,
  normalizeKeywords,
} from "@/lib/query-builder";
import type {
  ApiKeysConfig,
  AppSettings,
  CaseFolder,
  CreditsDelta,
  DateWindow,
  InvestigateResponse,
  ProofIntersection,
  SavedProofCard,
  SourceScope,
  TokenBalanceInfo,
} from "@/lib/types";
import { ByokPanel } from "./ByokPanel";
import { ProofCard } from "./ProofCard";
import { QueryAccordion } from "./QueryAccordion";
import { ServiceLimitNotice } from "./ServiceLimitNotice";

interface InvestigateViewProps {
  settings: AppSettings;
  folders: CaseFolder[];
  savedCards: SavedProofCard[];
  entityA: string;
  entityB: string;
  onEntityAChange: (value: string) => void;
  onEntityBChange: (value: string) => void;
  onSaveToFolder: (
    card: ProofIntersection,
    folderId: string,
    pair: { entityA: string; entityB: string }
  ) => void;
  onRemoveSaved: (cardId: string) => void;
  onPivotEntity: (name: string, slot: "A" | "B") => void;
  onApplyCredits: (delta: CreditsDelta) => void;
  onSaveByokKeys: (keys: ApiKeysConfig) => void;
  onOpenSettings?: () => void;
  onBeforeInvestigate?: () => Promise<boolean>;
  isAdmin?: boolean;
  hasFullByok?: boolean;
  accessCode?: string;
  tokenBalance?: TokenBalanceInfo | null;
  onTokenBalanceUpdate?: (bal: TokenBalanceInfo) => void;
  onCodeDeactivated?: (message: string) => void;
  onRunComplete: (res: InvestigateResponse) => void;
}

const LOADING_STEPS = [
  { id: 1, label: "1. Bundling boolean queries" },
  { id: 2, label: "2. Searching live records" },
  { id: 3, label: "3. Extracting verbatim proof" },
];

const SCOPE_OPTIONS: Array<{
  id: SourceScope;
  title: string;
  description: string;
  icon: typeof FileText;
}> = [
  {
    id: "official",
    title: "Official & Primary Records",
    description: "Gov portals, courts, affidavits & raw PDFs",
    icon: FileText,
  },
  {
    id: "independent",
    title: "Independent & Small Sites",
    description: "Excludes major news & encyclopedia domains",
    icon: Newspaper,
  },
  {
    id: "open",
    title: "Complete Web (Hybrid)",
    description: "Combines general web/news + official gov, court & affidavit records",
    icon: Globe,
  },
];

const INITIAL_DATE_WINDOW: DateWindow = {
  fromMonth: "",
  fromYear: "",
  toMonth: "",
  toYear: "",
};

export function InvestigateView({
  settings,
  folders,
  savedCards,
  entityA,
  entityB,
  onEntityAChange,
  onEntityBChange,
  onSaveToFolder,
  onRemoveSaved,
  onPivotEntity,
  onApplyCredits,
  onSaveByokKeys,
  onOpenSettings,
  onBeforeInvestigate,
  isAdmin = false,
  hasFullByok = false,
  accessCode,
  tokenBalance = null,
  onTokenBalanceUpdate,
  onCodeDeactivated,
  onRunComplete,
}: InvestigateViewProps) {
  const [primaryKeywords, setPrimaryKeywords] = useState<string[]>([]);
  const [primaryDraft, setPrimaryDraft] = useState("");
  const [secondaryKeywords, setSecondaryKeywords] = useState<string[]>([
    "tender",
    "trust",
    "donation",
    "bank",
    "funds",
  ]);
  const [secondaryDraft, setSecondaryDraft] = useState("");
  const [dateWindow, setDateWindow] = useState<DateWindow>(INITIAL_DATE_WINDOW);
  const [sourceScope, setSourceScope] = useState<SourceScope>("official");
  const [maxQueries, setMaxQueries] = useState<2 | 3>(2);
  const [showManualByok, setShowManualByok] = useState(false);

  const selectedTokenCost =
    maxQueries === 3 ? DEEP_TOKEN_COST : STANDARD_TOKEN_COST;
  const remainingTokens = tokenBalance?.tokensRemaining ?? WEEKLY_TOKEN_LIMIT;
  const isTokenLimited = !isAdmin && !hasFullByok;
  const insufficientForSelected =
    isTokenLimited && remainingTokens < selectedTokenCost;
  const insufficientForAny =
    isTokenLimited && remainingTokens < STANDARD_TOKEN_COST;

  const [isLoading, setIsLoading] = useState(false);
  const [activeStep, setActiveStep] = useState<1 | 2 | 3>(1);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [result, setResult] = useState<InvestigateResponse | null>(null);
  const [lastPair, setLastPair] = useState<{ entityA: string; entityB: string }>({
    entityA: "",
    entityB: "",
  });

  const resultsRef = useRef<HTMLDivElement>(null);
  const yearOptions = useMemo(() => buildYearOptions(), []);

  // Advance visual progress indicator smoothly during live runs
  useEffect(() => {
    if (!isLoading) return;
    setActiveStep(1);
    const t1 = setTimeout(() => setActiveStep(2), 900);
    const t2 = setTimeout(() => setActiveStep(3), 4200);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [isLoading]);

  const savedFolderLookup = useMemo(() => {
    const map = new Map<string, string>();
    savedCards.forEach((c) => {
      map.set(c.sourceUrl + "::" + c.title, c.folderId);
      map.set(c.id, c.folderId);
    });
    return map;
  }, [savedCards]);

  const commitPrimaryDraft = (raw: string): string[] => {
    const pieces = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (pieces.length === 0) return primaryKeywords;
    const merged = normalizeKeywords([...primaryKeywords, ...pieces]);
    setPrimaryKeywords(merged);
    setPrimaryDraft("");
    return merged;
  };

  const commitSecondaryDraft = (raw: string): string[] => {
    const pieces = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (pieces.length === 0) return secondaryKeywords;
    const merged = normalizeKeywords([...secondaryKeywords, ...pieces]);
    setSecondaryKeywords(merged);
    setSecondaryDraft("");
    return merged;
  };

  const handlePrimaryKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      if (primaryDraft.trim()) {
        commitPrimaryDraft(primaryDraft);
      }
    } else if (e.key === "Backspace" && !primaryDraft && primaryKeywords.length > 0) {
      setPrimaryKeywords((prev) => prev.slice(0, -1));
    }
  };

  const handleSecondaryKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      if (secondaryDraft.trim()) {
        commitSecondaryDraft(secondaryDraft);
      }
    } else if (
      e.key === "Backspace" &&
      !secondaryDraft &&
      secondaryKeywords.length > 0
    ) {
      setSecondaryKeywords((prev) => prev.slice(0, -1));
    }
  };

  const addSuggestedSecondary = (kw: string) => {
    setSecondaryKeywords((prev) => normalizeKeywords([...prev, kw]));
  };

  const removePrimaryKeyword = (kw: string) => {
    setPrimaryKeywords((prev) => prev.filter((item) => item !== kw));
  };

  const removeSecondaryKeyword = (kw: string) => {
    setSecondaryKeywords((prev) => prev.filter((item) => item !== kw));
  };

  const livePrimaryPreview = useMemo(() => {
    const combined = normalizeKeywords([
      ...primaryKeywords,
      ...primaryDraft.split(",").map((s) => s.trim()),
    ]);
    return buildStrictPrimaryGroup(combined);
  }, [primaryKeywords, primaryDraft]);

  const liveSecondaryPreview = useMemo(() => {
    const combined = normalizeKeywords([
      ...secondaryKeywords,
      ...secondaryDraft.split(",").map((s) => s.trim()),
    ]);
    return buildBooleanOrGroup(combined);
  }, [secondaryKeywords, secondaryDraft]);

  const executeInvestigation = async (mode: "standard" | "deeper") => {
    setValidationError(null);
    const cleanA = entityA.trim();
    const cleanB = entityB.trim();
    if (!cleanA || !cleanB) {
      setValidationError(
        "Enter both Entity A and Entity B to search for verified factual intersections."
      );
      return;
    }

    const finalPrimary = primaryDraft.trim()
      ? commitPrimaryDraft(primaryDraft)
      : primaryKeywords;
    const finalSecondary = secondaryDraft.trim()
      ? commitSecondaryDraft(secondaryDraft)
      : secondaryKeywords;

    if (finalPrimary.length === 0) {
      setValidationError(
        "Enter at least one Primary Keyword (required) to strictly prioritize relevant records."
      );
      return;
    }

    if (insufficientForSelected && mode === "standard") {
      setValidationError(
        `Insufficient weekly tokens (${remainingTokens} / ${WEEKLY_TOKEN_LIMIT} remaining; this mode requires ${selectedTokenCost}). Enter your own 3 API keys below for unlimited access.`
      );
      return;
    }

    if (isTokenLimited && mode === "deeper" && remainingTokens < STANDARD_TOKEN_COST) {
      setValidationError(
        `Insufficient weekly tokens (${remainingTokens} / ${WEEKLY_TOKEN_LIMIT} remaining). Enter your own 3 API keys below for unlimited access.`
      );
      return;
    }

    // Live access code verification before running investigation
    if (onBeforeInvestigate) {
      const allowed = await onBeforeInvestigate();
      if (!allowed) return;
    }

    setIsLoading(true);
    setLastPair({ entityA: cleanA, entityB: cleanB });

    try {
      const res = await fetch("/api/investigate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entityA: cleanA,
          entityB: cleanB,
          primaryKeywords: finalPrimary,
          secondaryKeywords: finalSecondary,
          keywords: [...finalPrimary, ...finalSecondary],
          dateWindow,
          sourceScope,
          maxQueries,
          excludedDomains: settings.excludedDomains,
          failoverOrder: settings.failoverOrder,
          apiKeys: settings.apiKeys,
          mode,
          authRole: isAdmin ? "admin" : "code",
          accessCode: isAdmin ? undefined : accessCode,
        }),
      });

      const data = (await res.json()) as InvestigateResponse;

      if (data.tokenBalance && onTokenBalanceUpdate) {
        onTokenBalanceUpdate(data.tokenBalance);
      }

      if (data.status === "CODE_DEACTIVATED") {
        onCodeDeactivated?.(data.message || "Code deactivated by the admin. Contact thedecoderjournal@gmail.com.");
        return;
      }

      if (data.creditsDelta) {
        onApplyCredits(data.creditsDelta);
      }

      setResult(data);
      onRunComplete(data);

      setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
    } catch {
      setResult({
        status: "GEMINI_ERROR",
        message: "Network error while contacting the investigation API endpoint.",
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
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void executeInvestigation("standard");
  };

  const clearDateWindow = () => setDateWindow(INITIAL_DATE_WINDOW);

  const hasDateFilter = Boolean(
    dateWindow.fromYear || dateWindow.toYear || dateWindow.fromMonth || dateWindow.toMonth
  );

  const failoverText =
    result?.failoverTriggered && result.providerUsed !== "none"
      ? result.providerUsed === "serper"
        ? "Tavily limit reached or unavailable — seamlessly completed via Serper.dev."
        : result.providerUsed === "tavily"
          ? "Serper.dev limit reached or unavailable — seamlessly completed via Tavily."
          : "Primary search switched mid-run — seamlessly completed via failover provider."
      : null;

  return (
    <div className="space-y-8">
      {/* Centered Editorial Research Desk */}
      <section className="max-w-4xl mx-auto">
        {/* Visitor Weekly Token Balance Banner (6-digit code users) */}
        {!isAdmin && (
          <div
            className={`mb-5 px-4 py-3 border rounded-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
              hasFullByok
                ? "bg-verified-bg border-verified-border text-verified"
                : remainingTokens < STANDARD_TOKEN_COST
                  ? "bg-crimson-bg border-crimson-border text-crimson"
                  : remainingTokens === STANDARD_TOKEN_COST
                    ? "bg-amberwarn-bg border-amberwarn-border text-amberwarn"
                    : "bg-navy-soft border-rule-strong text-ink"
            }`}
          >
            {hasFullByok ? (
              <p className="font-semibold">
                BYOK Unlimited Active — Using your personal Gemini, Tavily, and Serper.dev keys (server tokens untouched)
              </p>
            ) : (
              <p className="font-mono font-semibold">
                Weekly Balance: {remainingTokens} / {WEEKLY_TOKEN_LIMIT} Tokens (Standard: {STANDARD_TOKEN_COST} • Deep: {DEEP_TOKEN_COST})
              </p>
            )}

            <div className="flex items-center gap-3 shrink-0">
              {!hasFullByok && tokenBalance?.quotaResetAt && (
                <span className="font-mono text-[11px] opacity-85">
                  Resets{" "}
                  {new Date(tokenBalance.quotaResetAt).toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              )}
              {hasFullByok && onOpenSettings ? (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="font-semibold underline underline-offset-2"
                >
                  Usage &amp; Quotas
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowManualByok((v) => !v)}
                  className="font-semibold text-navy underline underline-offset-2"
                >
                  {showManualByok ? "Hide API Key Form" : "Use your own API keys"}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Exhausted or Voluntary BYOK Panel */}
        {!isAdmin && !hasFullByok && (insufficientForSelected || showManualByok) && (
          <div className="mb-6">
            <ByokPanel
              apiKeys={settings.apiKeys}
              onSaveKeys={(keys) => {
                onSaveByokKeys(keys);
                setShowManualByok(false);
                setValidationError(null);
              }}
              heading={
                insufficientForAny
                  ? remainingTokens === 1
                    ? "1 Token Left — Insufficient for Another Server Search"
                    : "Weekly Server Tokens Exhausted (0 / 5 Remaining)"
                  : insufficientForSelected
                    ? `Deep Search Needs ${DEEP_TOKEN_COST} Tokens (${remainingTokens} Left)`
                    : "Bring Your Own API Keys (Unlimited Access)"
              }
              subtitle={
                insufficientForAny
                  ? "Standard requires 2 tokens and Deep requires 3 tokens. Choose an option below to continue:"
                  : insufficientForSelected
                    ? "Switch back to Standard (2 Tokens), enter your own 3 API keys for unlimited runs, or wait for Subscriber Pro:"
                    : "Paste all three keys below to unlock unlimited searches and the personal Usage & Quotas meter:"
              }
            />
          </div>
        )}

        <div className="mb-5 text-center sm:text-left">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-navy font-semibold">
            Research Desk · Public Record Cross-Examination
          </p>
          <h2 className="mt-1 font-serif text-2xl sm:text-[28px] font-semibold text-ink tracking-tight">
            Trace Verified Intersections Between Two Entities
          </h2>
          <p className="mt-1.5 text-sm text-ink-muted max-w-2xl">
            Every clue keyword is bundled into a single Boolean{" "}
            <code className="font-mono text-xs bg-surface border border-rule px-1 py-0.5 rounded-sm text-ink">
              OR
            </code>{" "}
            query so you interrogate official filings, courts, and independent records while protecting monthly search credits.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-surface border border-rule rounded-sm shadow-card overflow-hidden"
        >
          <div className="p-5 sm:p-7 space-y-6">
            {/* Entities Pair */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
              <div>
                <label
                  htmlFor="entity-a"
                  className="block text-xs font-semibold uppercase tracking-wider text-ink mb-1.5"
                >
                  Entity A <span className="text-crimson">*</span>
                </label>
                <input
                  id="entity-a"
                  type="text"
                  value={entityA}
                  onChange={(e) => onEntityAChange(e.target.value)}
                  placeholder="e.g., Minister, Ministry, Public Figure, Firm"
                  className="w-full px-3.5 py-2.5 text-sm bg-paper/50 border border-rule-strong rounded-sm text-ink placeholder:text-ink-subtle/70 focus:bg-surface focus:border-navy transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="entity-b"
                  className="block text-xs font-semibold uppercase tracking-wider text-ink mb-1.5"
                >
                  Entity B <span className="text-crimson">*</span>
                </label>
                <input
                  id="entity-b"
                  type="text"
                  value={entityB}
                  onChange={(e) => onEntityBChange(e.target.value)}
                  placeholder="e.g., Contractor, Bill, Trust, NGO, Event"
                  className="w-full px-3.5 py-2.5 text-sm bg-paper/50 border border-rule-strong rounded-sm text-ink placeholder:text-ink-subtle/70 focus:bg-surface focus:border-navy transition-colors"
                />
              </div>
            </div>

            {/* Primary Keywords (Required / Strict Match) */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="primary-keywords"
                  className="text-xs font-semibold uppercase tracking-wider text-ink"
                >
                  Primary Keywords <span className="text-crimson">*</span>{" "}
                  <span className="font-normal normal-case text-ink-subtle">
                    (Required / Top Priority — strictly quoted in queries)
                  </span>
                </label>
                {primaryKeywords.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setPrimaryKeywords([])}
                    className="text-[11px] font-medium text-ink-subtle hover:text-crimson transition-colors"
                  >
                    Clear primary
                  </button>
                )}
              </div>

              <div className="min-h-[46px] p-2 bg-paper/50 border border-navy/40 rounded-sm focus-within:bg-surface focus-within:border-navy focus-within:ring-1 focus-within:ring-navy/20 flex flex-wrap items-center gap-1.5 transition-colors">
                {primaryKeywords.map((kw) => (
                  <span
                    key={kw}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-navy text-white rounded-sm"
                  >
                    &ldquo;{kw}&rdquo;
                    <button
                      type="button"
                      onClick={() => removePrimaryKeyword(kw)}
                      aria-label={`Remove primary keyword ${kw}`}
                      className="text-white/75 hover:text-white transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                <input
                  id="primary-keywords"
                  type="text"
                  value={primaryDraft}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val.includes(",")) {
                      commitPrimaryDraft(val);
                    } else {
                      setPrimaryDraft(val);
                    }
                  }}
                  onKeyDown={handlePrimaryKeyDown}
                  onBlur={() => {
                    if (primaryDraft.trim()) {
                      commitPrimaryDraft(primaryDraft);
                    }
                  }}
                  placeholder={
                    primaryKeywords.length === 0
                      ? "e.g., Supriya Sule, affidavit (comma-separated)"
                      : "Add primary term + Enter"
                  }
                  className="flex-1 min-w-[200px] px-1.5 py-1 text-sm bg-transparent border-0 text-ink placeholder:text-ink-subtle/70 focus:outline-none"
                />
              </div>
              <p className="mt-1 text-[11px] text-ink-subtle">
                Records matching <strong>all</strong> Primary Keywords are ranked Tier 1 (with Secondary) or Tier 2 (especially gov/court/PDF records).
              </p>
            </div>

            {/* Secondary Keywords (Optional / Supporting Context) */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="secondary-keywords"
                  className="text-xs font-semibold uppercase tracking-wider text-ink"
                >
                  Secondary Keywords{" "}
                  <span className="font-normal normal-case text-ink-subtle">
                    (Optional / Supporting Context — bundled as Boolean OR)
                  </span>
                </label>
                {secondaryKeywords.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSecondaryKeywords([])}
                    className="text-[11px] font-medium text-ink-subtle hover:text-crimson transition-colors"
                  >
                    Clear secondary
                  </button>
                )}
              </div>

              <div className="min-h-[44px] p-2 bg-paper/50 border border-rule-strong rounded-sm focus-within:bg-surface focus-within:border-navy focus-within:ring-1 focus-within:ring-navy/20 flex flex-wrap items-center gap-1.5 transition-colors">
                {secondaryKeywords.map((kw) => (
                  <span
                    key={kw}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-navy-soft text-navy border border-rule-strong rounded-sm"
                  >
                    {kw}
                    <button
                      type="button"
                      onClick={() => removeSecondaryKeyword(kw)}
                      aria-label={`Remove secondary keyword ${kw}`}
                      className="text-navy/60 hover:text-crimson transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                <input
                  id="secondary-keywords"
                  type="text"
                  value={secondaryDraft}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val.includes(",")) {
                      commitSecondaryDraft(val);
                    } else {
                      setSecondaryDraft(val);
                    }
                  }}
                  onKeyDown={handleSecondaryKeyDown}
                  onBlur={() => {
                    if (secondaryDraft.trim()) {
                      commitSecondaryDraft(secondaryDraft);
                    }
                  }}
                  placeholder={
                    secondaryKeywords.length === 0
                      ? "tender, trust, donation, bank, funds..."
                      : "Add supporting clue + Enter"
                  }
                  className="flex-1 min-w-[180px] px-1.5 py-1 text-sm bg-transparent border-0 text-ink placeholder:text-ink-subtle/70 focus:outline-none"
                />
              </div>

              {/* Quick Suggestions */}
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-ink-subtle mr-1">Quick add:</span>
                {SUGGESTED_CLUE_KEYWORDS.filter(
                  (s) =>
                    !secondaryKeywords.some(
                      (k) => k.toLowerCase() === s.toLowerCase()
                    )
                ).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => addSuggestedSecondary(s)}
                    className="inline-flex items-center gap-0.5 px-2 py-0.5 text-[11px] font-medium text-ink-muted bg-paper border border-rule rounded-sm hover:border-navy hover:text-navy transition-colors"
                  >
                    <Plus className="w-2.5 h-2.5" />
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {/* Optional Date Window */}
            <div className="border-t border-rule pt-5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-ink">
                  Date Window{" "}
                  <span className="font-normal normal-case text-ink-subtle">
                    (Optional)
                  </span>
                </span>
                {hasDateFilter && (
                  <button
                    type="button"
                    onClick={clearDateWindow}
                    className="text-[11px] font-medium text-ink-subtle hover:text-crimson transition-colors"
                  >
                    Clear dates
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <span className="text-[11px] font-mono text-ink-subtle uppercase tracking-wider">
                    From
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      aria-label="From month"
                      value={dateWindow.fromMonth}
                      onChange={(e) =>
                        setDateWindow((prev) => ({
                          ...prev,
                          fromMonth: e.target.value,
                        }))
                      }
                      className="px-2.5 py-2 text-xs bg-paper/50 border border-rule-strong rounded-sm text-ink focus:bg-surface focus:border-navy"
                    >
                      {MONTH_OPTIONS.map((m) => (
                        <option key={m.value || "any"} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="From year"
                      value={dateWindow.fromYear}
                      onChange={(e) =>
                        setDateWindow((prev) => ({
                          ...prev,
                          fromYear: e.target.value,
                        }))
                      }
                      className="px-2.5 py-2 text-xs font-mono bg-paper/50 border border-rule-strong rounded-sm text-ink focus:bg-surface focus:border-navy"
                    >
                      <option value="">Any year</option>
                      {yearOptions.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="text-[11px] font-mono text-ink-subtle uppercase tracking-wider">
                    To
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      aria-label="To month"
                      value={dateWindow.toMonth}
                      onChange={(e) =>
                        setDateWindow((prev) => ({
                          ...prev,
                          toMonth: e.target.value,
                        }))
                      }
                      className="px-2.5 py-2 text-xs bg-paper/50 border border-rule-strong rounded-sm text-ink focus:bg-surface focus:border-navy"
                    >
                      {MONTH_OPTIONS.map((m) => (
                        <option key={m.value || "any"} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="To year"
                      value={dateWindow.toYear}
                      onChange={(e) =>
                        setDateWindow((prev) => ({
                          ...prev,
                          toYear: e.target.value,
                        }))
                      }
                      className="px-2.5 py-2 text-xs font-mono bg-paper/50 border border-rule-strong rounded-sm text-ink focus:bg-surface focus:border-navy"
                    >
                      <option value="">Any year</option>
                      {yearOptions.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* Source Scope Segmented Control */}
            <div className="border-t border-rule pt-5">
              <span className="block text-xs font-semibold uppercase tracking-wider text-ink mb-2.5">
                Source Scope
              </span>
              <div
                role="radiogroup"
                aria-label="Source Scope"
                className="grid grid-cols-1 md:grid-cols-3 gap-2.5"
              >
                {SCOPE_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = sourceScope === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setSourceScope(opt.id)}
                      className={`text-left p-3 border rounded-sm transition-all flex items-start gap-2.5 ${
                        active
                          ? "bg-navy-soft border-navy text-ink shadow-sm"
                          : "bg-paper/40 border-rule-strong text-ink-muted hover:border-navy/50 hover:bg-surface"
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          active ? "text-navy" : "text-ink-subtle"
                        }`}
                        aria-hidden="true"
                      />
                      <div>
                        <p
                          className={`text-[13px] font-semibold leading-tight ${
                            active ? "text-navy" : "text-ink"
                          }`}
                        >
                          {opt.title}
                        </p>
                        <p className="mt-1 text-[11px] leading-snug text-ink-muted">
                          {opt.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Budget Control + Live Query Preview */}
            <div className="border-t border-rule pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="block text-xs font-semibold uppercase tracking-wider text-ink mb-1.5">
                  Investigation Mode &amp; Search Budget
                </span>
                <div
                  role="radiogroup"
                  aria-label="Investigation Mode"
                  className="inline-flex border border-rule-strong rounded-sm overflow-hidden bg-paper"
                >
                  {([2, 3] as const).map((n) => {
                    const active = maxQueries === n;
                    const cost = n === 3 ? DEEP_TOKEN_COST : STANDARD_TOKEN_COST;
                    const modeLabel = n === 2 ? "Standard" : "Deep";
                    return (
                      <button
                        key={n}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setMaxQueries(n)}
                        className={`px-4 py-1.5 text-xs font-mono font-semibold transition-colors ${
                          active
                            ? "bg-navy text-white"
                            : "text-ink-muted hover:text-ink hover:bg-surface"
                        }`}
                      >
                        {modeLabel} · {n} Queries
                        {!isAdmin && !hasFullByok ? ` (${cost} Tokens)` : ""}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="sm:text-right">
                <span className="block text-[10px] font-mono uppercase tracking-wider text-ink-subtle">
                  {!isAdmin && !hasFullByok ? "Token Cost for This Run" : "Estimated Credit Cost"}
                </span>
                <span className="font-mono text-sm font-semibold text-ink">
                  {!isAdmin && !hasFullByok
                    ? `${selectedTokenCost} Weekly Token${selectedTokenCost > 1 ? "s" : ""} · ${maxQueries} Search Credits`
                    : `${maxQueries} Search Credit${maxQueries > 1 ? "s" : ""} · 1 Gemini Run`}
                </span>
              </div>
            </div>

            {/* Subtle live Boolean preview */}
            {(entityA.trim() ||
              entityB.trim() ||
              livePrimaryPreview ||
              liveSecondaryPreview) && (
              <div className="bg-paper border border-rule rounded-sm px-3.5 py-2.5">
                <span className="block text-[10px] font-mono uppercase tracking-wider text-ink-subtle mb-1">
                  Bundled Core Boolean Preview (Strict Primary + Supporting OR)
                </span>
                <p className="font-mono text-[12px] text-ink break-words">
                  {entityA.trim() ? `"${entityA.trim()}"` : `"Entity A"`}{" "}
                  {entityB.trim() ? `"${entityB.trim()}"` : `"Entity B"`}{" "}
                  {livePrimaryPreview && (
                    <span className="font-semibold text-navy">
                      {livePrimaryPreview}{" "}
                    </span>
                  )}
                  {liveSecondaryPreview}
                </p>
              </div>
            )}

            {validationError && (
              <p
                role="alert"
                className="text-xs font-medium text-crimson bg-crimson-bg border border-crimson-border rounded-sm px-3.5 py-2.5"
              >
                {validationError}
              </p>
            )}
          </div>

          {/* Submit Footer Bar */}
          <div className="px-5 sm:px-7 py-4 border-t border-rule bg-paper/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {isAdmin && onOpenSettings ? (
              <p className="text-[11px] text-ink-muted">
                Failover order:{" "}
                <strong className="font-mono text-ink">
                  {settings.failoverOrder === "tavily-first"
                    ? "Tavily → Serper.dev"
                    : "Serper.dev → Tavily"}
                </strong>
                {" · "}
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="text-navy underline underline-offset-2 hover:text-navy-hover"
                >
                  Manage keys &amp; quotas
                </button>
              </p>
            ) : (
              <p className="text-[11px] text-ink-muted">
                Authorized session active · Dual-provider search with automatic failover
              </p>
            )}

            <button
              type="submit"
              disabled={isLoading || insufficientForSelected}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-navy hover:bg-navy-hover disabled:opacity-55 disabled:cursor-not-allowed rounded-sm shadow-sm transition-colors"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  Investigating…
                </>
              ) : insufficientForSelected ? (
                <>
                  <Search className="w-4 h-4" aria-hidden="true" />
                  Insufficient Tokens ({remainingTokens} Left)
                </>
              ) : (
                <>
                  <Search className="w-4 h-4" aria-hidden="true" />
                  Find Verified Intersections
                  {!isAdmin && !hasFullByok ? ` (${selectedTokenCost} Tokens)` : ""}
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      {/* Step-by-step live loading indicator */}
      {isLoading && (
        <section
          aria-live="polite"
          className="max-w-4xl mx-auto bg-surface border border-rule rounded-sm shadow-card p-6"
        >
          <div className="flex items-center gap-2.5 mb-4">
            <Loader2 className="w-4 h-4 text-navy animate-spin" />
            <p className="font-serif text-lg font-semibold text-ink">
              Cross-examining live public records…
            </p>
          </div>
          <ol className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {LOADING_STEPS.map((step) => {
              const done = activeStep > step.id;
              const current = activeStep === step.id;
              return (
                <li
                  key={step.id}
                  className={`px-3.5 py-2.5 border rounded-sm text-xs font-mono flex items-center gap-2 transition-colors ${
                    done
                      ? "bg-verified-bg border-verified-border text-verified"
                      : current
                        ? "bg-navy-soft border-navy text-navy font-semibold animate-pulse-editorial"
                        : "bg-paper border-rule text-ink-subtle"
                  }`}
                >
                  {done ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : current ? (
                    <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                  ) : (
                    <span className="w-2 h-2 rounded-full bg-rule-strong shrink-0" />
                  )}
                  <span>{step.label}</span>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {/* Investigation Output Area */}
      {!isLoading && result && (
        <div ref={resultsRef} className="max-w-4xl mx-auto space-y-5">
          {/* Failover Alert Strip */}
          {failoverText && result.status !== "ALL_PROVIDERS_EXHAUSTED" && (
            <div
              role="status"
              className="flex items-start gap-2.5 px-4 py-3 bg-amberwarn-bg border border-amberwarn-border rounded-sm text-xs sm:text-[13px] text-amberwarn"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">{failoverText}</p>
                {result.failoverReason && (
                  <p className="mt-0.5 text-[12px] opacity-90">
                    Reason: {result.failoverReason}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Token Exhausted Notice */}
          {result.status === "TOKEN_EXHAUSTED" && !isAdmin && !hasFullByok && (
            <ByokPanel
              apiKeys={settings.apiKeys}
              onSaveKeys={(keys) => {
                onSaveByokKeys(keys);
                setResult(null);
              }}
              heading="Server Token Limit Reached"
              subtitle={result.message}
            />
          )}

          {/* Total Exhaustion Fallback */}
          {result.status === "ALL_PROVIDERS_EXHAUSTED" && (
            <ServiceLimitNotice
              message={result.message}
              providerErrors={result.providerErrors}
              queriesConstructed={result.queriesConstructed}
              onOpenSettings={isAdmin ? onOpenSettings : undefined}
            />
          )}

          {/* Gemini Error Notice */}
          {result.status === "GEMINI_ERROR" && (
            <div
              role="alert"
              className="bg-surface border border-crimson-border rounded-sm shadow-card p-5 space-y-3"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-crimson shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-serif text-lg font-semibold text-ink">
                    Verification Engine Needs Attention
                  </h3>
                  <p className="mt-1 text-sm text-ink-muted">{result.message}</p>
                </div>
              </div>
              {isAdmin && onOpenSettings && (
                <div className="flex flex-wrap gap-2 pl-8">
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white bg-navy hover:bg-navy-hover rounded-sm transition-colors"
                  >
                    Open Settings &amp; Quotas
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Verified Proof Cards */}
          {result.status === "OK" && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule pb-2.5">
                <h2 className="font-serif text-xl sm:text-2xl font-semibold text-ink">
                  Verified Proof Cards ({result.intersections.length})
                </h2>
                <p className="font-mono text-[11px] text-ink-muted">
                  Analyzed {result.uniqueSourcesAnalyzed} unique source
                  {result.uniqueSourcesAnalyzed === 1 ? "" : "s"} ·{" "}
                  {lastPair.entityA} ↔ {lastPair.entityB}
                </p>
              </div>

              <div className="space-y-4">
                {result.intersections.map((card) => {
                  const key = card.sourceUrl + "::" + card.title;
                  const savedFolderId =
                    savedFolderLookup.get(key) ??
                    savedFolderLookup.get(card.id) ??
                    null;
                  return (
                    <ProofCard
                      key={card.id}
                      card={card}
                      entityA={lastPair.entityA}
                      entityB={lastPair.entityB}
                      folders={folders}
                      savedFolderId={savedFolderId}
                      onSaveToFolder={(c, folderId) =>
                        onSaveToFolder(c, folderId, lastPair)
                      }
                      onRemoveSaved={onRemoveSaved}
                      onPivotEntity={onPivotEntity}
                    />
                  );
                })}
              </div>
            </section>
          )}

          {/* Honest Empty State */}
          {result.status === "EMPTY" && (
            <section className="bg-surface border border-rule rounded-sm shadow-card p-6 sm:p-8 text-center space-y-4">
              <div className="mx-auto w-10 h-10 rounded-full bg-paper border border-rule flex items-center justify-center">
                <Sparkles className="w-5 h-5 text-navy" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-serif text-xl font-semibold text-ink">
                  No verified direct intersection found in these documents
                </h3>
                <p className="mt-1.5 text-sm text-ink-muted max-w-xl mx-auto">
                  The Decoder™ Nexus scanned {result.uniqueSourcesAnalyzed} unique record
                  {result.uniqueSourcesAnalyzed === 1 ? "" : "s"} and refused to speculate where explicit textual links were absent.
                </p>
              </div>

              {result.refinementSuggestions.length > 0 && (
                <div className="max-w-xl mx-auto text-left bg-paper border border-rule rounded-sm p-4 space-y-2">
                  <p className="font-mono text-[11px] uppercase tracking-wider font-semibold text-navy">
                    Recommended Follow-Up Angles
                  </p>
                  <ul className="list-disc pl-5 space-y-1.5 text-sm text-ink-muted">
                    {result.refinementSuggestions.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => void executeInvestigation("deeper")}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-navy hover:bg-navy-hover rounded-sm transition-colors"
                >
                  <Search className="w-3.5 h-3.5" />
                  Run Deeper (+1 Search)
                </button>
              </div>
            </section>
          )}

          {/* Query Transparency Accordion */}
          {result.queriesExecuted.length > 0 && (
            <QueryAccordion
              queriesExecuted={result.queriesExecuted}
              providerUsed={result.providerUsed}
              totalSourcesRetrieved={result.totalSourcesRetrieved}
              uniqueSourcesAnalyzed={result.uniqueSourcesAnalyzed}
              creditsDelta={result.creditsDelta}
            />
          )}
        </div>
      )}
    </div>
  );
}
