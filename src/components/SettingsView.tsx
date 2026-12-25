"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowRightLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import { DEFAULT_EXCLUDED_DOMAINS } from "@/lib/constants";
import { normalizeDomain } from "@/lib/query-builder";
import type {
  AppSettings,
  FailoverOrder,
  KeyTestResponse,
  ServerKeyStatus,
} from "@/lib/types";
import { AccessCodesManager } from "./AccessCodesManager";
import { ProAccessKeysManager } from "./ProAccessKeysManager";
import { ApiKeyQuickGuide } from "./ByokPanel";

interface SettingsViewProps {
  isAdmin?: boolean;
  settings: AppSettings;
  serverKeyStatus?: ServerKeyStatus | null;
  onUpdateSettings: (next: AppSettings) => void;
  onApplyCredits: (delta: { tavily: number; serper: number; gemini: number }) => void;
  onResetQuota: (provider: "tavily" | "serper" | "gemini") => void;
}

type ProviderKeyField = "geminiKey" | "tavilyKey" | "serperKey";

interface KeyStatus {
  testing: boolean;
  result?: KeyTestResponse;
}

export function SettingsView({
  isAdmin = true,
  settings,
  serverKeyStatus = null,
  onUpdateSettings,
  onApplyCredits,
  onResetQuota,
}: SettingsViewProps) {
  const [visibleKeys, setVisibleKeys] = useState<Record<ProviderKeyField, boolean>>({
    geminiKey: false,
    tavilyKey: false,
    serperKey: false,
  });

  const [testState, setTestState] = useState<
    Record<"gemini" | "tavily" | "serper", KeyStatus>
  >({
    gemini: { testing: false },
    tavily: { testing: false },
    serper: { testing: false },
  });

  const [domainDraft, setDomainDraft] = useState("");

  interface LiveGlobalUsage {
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
    serper: { used: number; cap: number; periodKey: string };
    gemini: { used: number; periodKey: string };
    updatedAt: string;
  }

  const [globalUsage, setGlobalUsage] = useState<LiveGlobalUsage | null>(null);
  const [usageLoading, setUsageLoading] = useState(false);
  const [usageError, setUsageError] = useState<string | null>(null);

  const fetchGlobalUsage = useCallback(async () => {
    if (!isAdmin) return;
    setUsageLoading(true);
    setUsageError(null);
    try {
      const res = await fetch(`/api/usage?t=${Date.now()}`, {
        cache: "no-store",
      });
      const data = (await res.json().catch(() => null)) as LiveGlobalUsage | null;
      if (!res.ok || !data) {
        setUsageError(
          data?.dbError
            ? `Supabase api_usage error: ${data.dbError}`
            : `Unable to refresh live usage (HTTP ${res.status}). Keeping last shown values.`
        );
        return;
      }

      if (data.dbError) {
        setUsageError(`Supabase api_usage error: ${data.dbError}`);
        return;
      }

      if (data.tavilyLiveError) {
        setUsageError(data.tavilyLiveError);
      }

      // Only overwrite counts when valid numeric values are returned
      setGlobalUsage((prev) => ({
        configured: data.configured,
        updatedAt: data.updatedAt,
        tavily: {
          used:
            typeof data.tavily?.used === "number" && Number.isFinite(data.tavily.used)
              ? data.tavily.used
              : (prev?.tavily.used ?? 0),
          cap:
            typeof data.tavily?.cap === "number" && Number.isFinite(data.tavily.cap)
              ? data.tavily.cap
              : (prev?.tavily.cap ?? settings.quotas.tavilyCap),
          periodKey: data.tavily?.periodKey || prev?.tavily.periodKey || "",
          liveAccountUsage:
            typeof data.tavily?.liveAccountUsage === "number" &&
            Number.isFinite(data.tavily.liveAccountUsage)
              ? data.tavily.liveAccountUsage
              : prev?.tavily.liveAccountUsage,
          liveAccountLimit:
            data.tavily?.liveAccountLimit !== undefined
              ? data.tavily.liveAccountLimit
              : prev?.tavily.liveAccountLimit,
        },
        serper: {
          used:
            typeof data.serper?.used === "number" && Number.isFinite(data.serper.used)
              ? data.serper.used
              : (prev?.serper.used ?? 0),
          cap:
            typeof data.serper?.cap === "number" && Number.isFinite(data.serper.cap)
              ? data.serper.cap
              : (prev?.serper.cap ?? settings.quotas.serperCap),
          periodKey: data.serper?.periodKey || prev?.serper.periodKey || "total",
        },
        gemini: {
          used:
            typeof data.gemini?.used === "number" && Number.isFinite(data.gemini.used)
              ? data.gemini.used
              : (prev?.gemini.used ?? 0),
          periodKey: data.gemini?.periodKey || prev?.gemini.periodKey || "",
        },
      }));
    } catch {
      setUsageError("Network error while refreshing live usage. Keeping last shown values.");
    } finally {
      setUsageLoading(false);
    }
  }, [isAdmin, settings.quotas.serperCap, settings.quotas.tavilyCap]);

  useEffect(() => {
    if (isAdmin) {
      void fetchGlobalUsage();
    }
  }, [isAdmin, fetchGlobalUsage]);

  const handleReset = async (provider: "tavily" | "serper" | "gemini") => {
    if (isAdmin) {
      setUsageLoading(true);
      try {
        const res = await fetch("/api/usage", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ provider }),
        });
        if (res.ok) {
          const data = (await res.json()) as { usage?: LiveGlobalUsage };
          if (data.usage) setGlobalUsage(data.usage);
        }
      } finally {
        setUsageLoading(false);
      }
      return;
    }
    onResetQuota(provider);
  };

  const setKeyValue = (field: ProviderKeyField, value: string) => {
    onUpdateSettings({
      ...settings,
      apiKeys: {
        ...settings.apiKeys,
        [field]: value,
      },
    });
  };

  const toggleVisible = (field: ProviderKeyField) => {
    setVisibleKeys((prev) => ({ ...prev, [field]: !prev[field] }));
  };

  const handleTestKey = async (provider: "gemini" | "tavily" | "serper") => {
    const keyField: ProviderKeyField =
      provider === "gemini"
        ? "geminiKey"
        : provider === "tavily"
          ? "tavilyKey"
          : "serperKey";
    const apiKey = settings.apiKeys[keyField].trim();

    setTestState((prev) => ({
      ...prev,
      [provider]: { testing: true },
    }));

    try {
      const res = await fetch("/api/test-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, apiKey }),
      });
      const data = (await res.json()) as KeyTestResponse;
      setTestState((prev) => ({
        ...prev,
        [provider]: { testing: false, result: data },
      }));

      // Serper test ping consumes 1 credit when successful
      if (provider === "serper" && data.ok) {
        onApplyCredits({ tavily: 0, serper: 1, gemini: 0 });
      }
    } catch {
      setTestState((prev) => ({
        ...prev,
        [provider]: {
          testing: false,
          result: {
            ok: false,
            provider,
            message: "Network error while contacting key validation route.",
          },
        },
      }));
    }
  };

  const setFailoverOrder = (order: FailoverOrder) => {
    onUpdateSettings({ ...settings, failoverOrder: order });
  };

  const addDomain = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeDomain(domainDraft);
    if (!cleaned || !cleaned.includes(".")) return;
    if (settings.excludedDomains.includes(cleaned)) {
      setDomainDraft("");
      return;
    }
    onUpdateSettings({
      ...settings,
      excludedDomains: [...settings.excludedDomains, cleaned],
    });
    setDomainDraft("");
  };

  const removeDomain = (domain: string) => {
    onUpdateSettings({
      ...settings,
      excludedDomains: settings.excludedDomains.filter((d) => d !== domain),
    });
  };

  const resetDomains = () => {
    onUpdateSettings({
      ...settings,
      excludedDomains: [...DEFAULT_EXCLUDED_DOMAINS],
    });
  };

  const tavilyUsed = isAdmin
    ? Math.max(
        globalUsage?.tavily.liveAccountUsage ?? 0,
        globalUsage?.tavily.used ?? 0
      )
    : settings.quotas.tavilyUsed;
  const tavilyCap = isAdmin
    ? (globalUsage?.tavily.liveAccountLimit ?? globalUsage?.tavily.cap ?? settings.quotas.tavilyCap)
    : settings.quotas.tavilyCap;
  const serperUsed = isAdmin
    ? (globalUsage?.serper.used ?? 0)
    : settings.quotas.serperUsed;
  const serperCap = isAdmin
    ? (globalUsage?.serper.cap ?? settings.quotas.serperCap)
    : settings.quotas.serperCap;
  const geminiUsed = isAdmin
    ? (globalUsage?.gemini.used ?? 0)
    : settings.quotas.geminiRuns;

  const tavilyPct = Math.min(100, Math.round((tavilyUsed / Math.max(1, tavilyCap)) * 100));
  const serperPct = Math.min(100, Math.round((serperUsed / Math.max(1, serperCap)) * 100));

  const barColor = (pct: number) =>
    pct >= 90 ? "bg-crimson" : pct >= 70 ? "bg-amberwarn" : "bg-verified";

  const keyFields: Array<{
    provider: "gemini" | "tavily" | "serper";
    field: ProviderKeyField;
    label: string;
    roleBadge: string;
    placeholder: string;
    helper: string;
  }> = [
    {
      provider: "gemini",
      field: "geminiKey",
      label: "Gemini API Key",
      roleBadge: "Required · Fact Extraction",
      placeholder: "AIzaSy...",
      helper: "Powers strict verbatim Proof Card extraction via gemini-3-flash-preview. Key test uses 0 tokens.",
    },
    {
      provider: "tavily",
      field: "tavilyKey",
      label: "Tavily API Key",
      roleBadge:
        settings.failoverOrder === "tavily-first"
          ? "Primary Search · 1,000 / mo"
          : "Failover Search · 1,000 / mo",
      placeholder: "tvly-...",
      helper: "Retrieves clean full-page raw text for official PDFs and records. Key test uses 0 credits.",
    },
    {
      provider: "serper",
      field: "serperKey",
      label: "Serper.dev API Key",
      roleBadge:
        settings.failoverOrder === "serper-first"
          ? "Primary Search · 2,500 credits"
          : "Auto Failover · 2,500 credits",
      placeholder: "Paste Serper.dev X-API-KEY...",
      helper: "Google Search API backup triggered automatically on rate limit or quota exhaustion. Key test uses 1 credit.",
    },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-navy font-semibold">
          {isAdmin
            ? "Admin Dashboard · Access Control & Browser Vault"
            : "BYOK Workspace · Personal API Keys & Quotas"}
        </p>
        <h2 className="mt-1 font-serif text-2xl sm:text-[28px] font-semibold text-ink tracking-tight">
          {isAdmin
            ? "Settings, Quotas & Access Codes"
            : "Usage, Quotas & Personal API Keys"}
        </h2>
      </div>

      {/* Supabase-backed 6-Digit Access Codes Manager (Admin Only) */}
      {isAdmin && <AccessCodesManager />}

      {/* Supabase-backed Desktop (Pro) Access Keys Manager (Admin Only) */}
      {isAdmin && <ProAccessKeysManager />}

      {/* Privacy Notice */}
      <div className="flex items-start gap-3 px-4 py-3.5 bg-navy-soft border border-rule-strong rounded-sm text-sm">
        <Lock className="w-4 h-4 text-navy shrink-0 mt-0.5" aria-hidden="true" />
        <p className="text-ink-muted leading-relaxed text-[13px]">
          <strong className="text-ink">Zero-Server Privacy Guarantee:</strong> All API keys, quotas, case folders, and notes are stored{" "}
          <strong className="text-ink">100% locally in your browser&apos;s localStorage</strong>. Keys are sent only over HTTPS during an active search request and are never hardcoded, saved to disk, or logged on any server.
        </p>
      </div>

      {/* API Keys Card */}
      <section className="bg-surface border border-rule rounded-sm shadow-card overflow-hidden">
        <div className="px-5 py-4 border-b border-rule bg-paper/50 space-y-3">
          <div>
            <h3 className="font-serif text-lg font-semibold text-ink">
              Provider API Keys
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">
              Changes save automatically as you type.
            </p>
          </div>
          <ApiKeyQuickGuide />
        </div>

        <div className="divide-y divide-rule">
          {keyFields.map((cfg) => {
            const state = testState[cfg.provider];
            const isVisible = visibleKeys[cfg.field];
            const value = settings.apiKeys[cfg.field];
            const serverActive = Boolean(serverKeyStatus?.[cfg.provider]);

            return (
              <div key={cfg.provider} className="p-5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor={cfg.field}
                      className="text-sm font-semibold text-ink"
                    >
                      {cfg.label}
                    </label>
                    {serverActive && (
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 bg-verified-bg text-verified border border-verified-border rounded-sm">
                        <CheckCircle2 className="w-3 h-3" />
                        Server Env Active
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 bg-paper border border-rule rounded-sm text-ink-muted">
                    {cfg.roleBadge}
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <input
                      id={cfg.field}
                      type={isVisible ? "text" : "password"}
                      value={value}
                      onChange={(e) => setKeyValue(cfg.field, e.target.value)}
                      placeholder={cfg.placeholder}
                      autoComplete="off"
                      spellCheck={false}
                      className="w-full font-mono text-xs sm:text-[13px] pl-3 pr-10 py-2.5 bg-paper/50 border border-rule-strong rounded-sm text-ink focus:bg-surface focus:border-navy"
                    />
                    <button
                      type="button"
                      onClick={() => toggleVisible(cfg.field)}
                      aria-label={isVisible ? `Hide ${cfg.label}` : `Show ${cfg.label}`}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-ink-subtle hover:text-navy"
                    >
                      {isVisible ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={state.testing || !value.trim()}
                    onClick={() => void handleTestKey(cfg.provider)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-navy bg-surface border border-navy/30 hover:bg-navy hover:text-white disabled:opacity-45 disabled:cursor-not-allowed rounded-sm transition-colors shrink-0"
                  >
                    {state.testing ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Testing…
                      </>
                    ) : (
                      "Test Key"
                    )}
                  </button>
                </div>

                <p className="text-[11px] text-ink-subtle">{cfg.helper}</p>

                {state.result && (
                  <p
                    role="status"
                    className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-sm border ${
                      state.result.ok
                        ? "bg-verified-bg text-verified border-verified-border"
                        : "bg-crimson-bg text-crimson border-crimson-border"
                    }`}
                  >
                    {state.result.ok ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{state.result.message}</span>
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Failover Order Selector */}
      <section className="bg-surface border border-rule rounded-sm shadow-card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <ArrowRightLeft className="w-4 h-4 text-navy" />
          <h3 className="font-serif text-lg font-semibold text-ink">
            Automatic Search Failover Order
          </h3>
        </div>
        <p className="text-xs text-ink-muted">
          If the primary provider returns 401/403, 429 rate limit, 432/433 quota exceeded, or times out, The Decoder™ Nexus automatically routes the query to the backup provider without interrupting your run.
        </p>

        <div
          role="radiogroup"
          aria-label="Failover Order"
          className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1"
        >
          {(
            [
              {
                id: "tavily-first" as const,
                title: "Tavily → Serper.dev",
                subtitle: "Recommended default · Deeper raw content first, Google SERP failover",
              },
              {
                id: "serper-first" as const,
                title: "Serper.dev → Tavily",
                subtitle: "Google Dork precision first, Tavily raw-content failover",
              },
            ] as const
          ).map((opt) => {
            const active = settings.failoverOrder === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setFailoverOrder(opt.id)}
                className={`text-left p-3.5 border rounded-sm transition-colors ${
                  active
                    ? "bg-navy-soft border-navy text-ink"
                    : "bg-paper/40 border-rule-strong hover:border-navy/50"
                }`}
              >
                <p
                  className={`font-mono text-xs font-semibold ${
                    active ? "text-navy" : "text-ink"
                  }`}
                >
                  {opt.title}
                </p>
                <p className="mt-1 text-[11px] text-ink-muted">{opt.subtitle}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Live Quota Tracker */}
      <section className="bg-surface border border-rule rounded-sm shadow-card overflow-hidden">
        <div className="px-5 py-4 border-b border-rule bg-paper/50 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-serif text-lg font-semibold text-ink">
              {isAdmin
                ? "Global Live Credit & Usage Tracker"
                : "Personal Credit & Quota Tracker"}
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">
              {isAdmin
                ? "Live server totals tracked in Supabase across ALL users, access codes, Incognito tabs, and devices."
                : "Local estimates for your personal BYOK keys updated after every investigation run."}
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              disabled={usageLoading}
              onClick={() => void fetchGlobalUsage()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ink-muted bg-surface border border-rule rounded-sm hover:border-navy hover:text-navy disabled:opacity-50 transition-colors"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${usageLoading ? "animate-spin" : ""}`}
              />
              Refresh Live
            </button>
          )}
        </div>

        <div className="p-5 space-y-5">
          {isAdmin && usageError && (
            <p
              role="alert"
              className="text-xs text-crimson bg-crimson-bg border border-crimson-border rounded-sm px-3 py-2"
            >
              {usageError}
            </p>
          )}
          {/* Tavily Meter */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-ink">
                Tavily Search Credits (Monthly
                {isAdmin && globalUsage?.tavily.periodKey
                  ? ` · ${globalUsage.tavily.periodKey}`
                  : ""}
                )
              </span>
              <div className="flex items-center gap-3">
                <span className="font-mono text-ink">
                  {tavilyUsed} / {tavilyCap} ({tavilyPct}%)
                </span>
                <button
                  type="button"
                  onClick={() => void handleReset("tavily")}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-muted hover:text-navy"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              </div>
            </div>
            <div className="w-full h-2.5 bg-paper border border-rule rounded-sm overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${barColor(tavilyPct)}`}
                style={{ width: `${tavilyPct}%` }}
              />
            </div>
            <p className="text-[10px] font-mono text-ink-subtle">
              {isAdmin
                ? typeof globalUsage?.tavily.liveAccountUsage === "number"
                  ? `Synced live from Tavily /usage API · Supabase period counter: ${globalUsage.tavily.used}`
                  : `Tracked globally in Supabase (period: ${globalUsage?.tavily.periodKey ?? "loading…"})`
                : `Last reset: ${new Date(settings.quotas.tavilyLastReset).toLocaleDateString("en-IN", { dateStyle: "medium" })}`}
            </p>
          </div>

          {/* Serper Meter */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-ink">
                Serper.dev Search Credits{isAdmin ? " (Total Pool)" : ""}
              </span>
              <div className="flex items-center gap-3">
                <span className="font-mono text-ink">
                  {serperUsed} / {serperCap} ({serperPct}%)
                </span>
                <button
                  type="button"
                  onClick={() => void handleReset("serper")}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-muted hover:text-navy"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              </div>
            </div>
            <div className="w-full h-2.5 bg-paper border border-rule rounded-sm overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${barColor(serperPct)}`}
                style={{ width: `${serperPct}%` }}
              />
            </div>
            <p className="text-[10px] font-mono text-ink-subtle">
              {isAdmin
                ? `Tracked globally in Supabase (period: ${globalUsage?.serper.periodKey ?? "total"})`
                : `Last reset: ${new Date(settings.quotas.serperLastReset).toLocaleDateString("en-IN", { dateStyle: "medium" })}`}
            </p>
          </div>

          {/* Gemini Run Counter */}
          <div className="pt-3 border-t border-rule flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <span className="font-semibold text-ink">
                Gemini 3 Flash Extraction Runs
                {isAdmin && globalUsage?.gemini.periodKey
                  ? ` (Daily · ${globalUsage.gemini.periodKey})`
                  : ""}
              </span>
              <p className="text-[10px] font-mono text-ink-subtle">
                {isAdmin
                  ? `Tracked globally in Supabase · Last refreshed: ${
                      globalUsage?.updatedAt
                        ? new Date(globalUsage.updatedAt).toLocaleTimeString("en-IN")
                        : "loading…"
                    }`
                  : `Last reset: ${new Date(settings.quotas.geminiLastReset).toLocaleDateString("en-IN", { dateStyle: "medium" })}`}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono text-ink font-semibold">
                {geminiUsed} run{geminiUsed === 1 ? "" : "s"}
              </span>
              <button
                type="button"
                onClick={() => void handleReset("gemini")}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-muted hover:text-navy"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Excluded Mainstream Domains Editor */}
      <section className="bg-surface border border-rule rounded-sm shadow-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="font-serif text-lg font-semibold text-ink">
              Excluded Mainstream Domains
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">
              Automatically appended as <code className="font-mono">-site:</code>{" "}
              exclusions in <strong>Independent &amp; Small Sites</strong> mode and Query 3.
            </p>
          </div>

          <button
            type="button"
            onClick={resetDomains}
            className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-navy"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to Defaults
          </button>
        </div>

        <form onSubmit={addDomain} className="flex gap-2">
          <input
            type="text"
            value={domainDraft}
            onChange={(e) => setDomainDraft(e.target.value)}
            placeholder="e.g., bbc.com or example.org"
            className="flex-1 px-3 py-2 text-xs font-mono bg-paper/50 border border-rule-strong rounded-sm text-ink focus:bg-surface focus:border-navy"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-navy hover:bg-navy-hover rounded-sm transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Domain
          </button>
        </form>

        {settings.excludedDomains.length === 0 ? (
          <p className="text-xs text-ink-subtle italic">
            No domains excluded. Add domains above or reset to defaults.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {settings.excludedDomains.map((domain) => (
              <span
                key={domain}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono bg-paper border border-rule-strong rounded-sm text-ink"
              >
                {domain}
                <button
                  type="button"
                  onClick={() => removeDomain(domain)}
                  aria-label={`Remove ${domain}`}
                  className="text-ink-subtle hover:text-crimson"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="pt-2 border-t border-rule flex justify-end">
          <button
            type="button"
            onClick={() =>
              onUpdateSettings({ ...settings, excludedDomains: [] })
            }
            className="inline-flex items-center gap-1 text-[11px] text-ink-subtle hover:text-crimson"
          >
            <Trash2 className="w-3 h-3" />
            Clear exclusion list
          </button>
        </div>
      </section>
    </div>
  );
}
