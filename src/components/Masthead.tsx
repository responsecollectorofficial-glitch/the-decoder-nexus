"use client";

import {
  BookMarked,
  LogOut,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { BRAND } from "@/lib/constants";
import type {
  AppSettings,
  AuthSession,
  ServerKeyStatus,
  TabId,
  TokenBalanceInfo,
} from "@/lib/types";

interface MastheadProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  settings: AppSettings;
  serverKeyStatus: ServerKeyStatus | null;
  savedCount: number;
  lastFailoverActive: boolean;
  lastProviderUsed: "tavily" | "serper" | "mixed" | "none" | null;
  authSession: AuthSession | null;
  hasFullByok: boolean;
  tokenBalance: TokenBalanceInfo | null;
  onLogout: () => void;
}

interface StatusPillInfo {
  label: string;
  tone: "ready" | "failover" | "needed";
  title: string;
}

function deriveStatusPill(
  settings: AppSettings,
  serverKeyStatus: ServerKeyStatus | null,
  lastFailoverActive: boolean,
  lastProviderUsed: MastheadProps["lastProviderUsed"]
): StatusPillInfo {
  const hasGemini = Boolean(
    settings.apiKeys.geminiKey.trim() || serverKeyStatus?.gemini
  );
  const hasTavily = Boolean(
    settings.apiKeys.tavilyKey.trim() || serverKeyStatus?.tavily
  );
  const hasSerper = Boolean(
    settings.apiKeys.serperKey.trim() || serverKeyStatus?.serper
  );

  // While /api/status is still loading on initial mount, don't flash "Keys Needed"
  if (!serverKeyStatus && !hasGemini && !hasTavily && !hasSerper) {
    return {
      label: "Checking Status…",
      tone: "ready",
      title: "Checking server environment key configuration.",
    };
  }

  if (!hasGemini && !hasTavily && !hasSerper) {
    return {
      label: "Keys Needed",
      tone: "needed",
      title: "Add Gemini and at least one search API key in Settings & Quotas.",
    };
  }

  if (!hasTavily && !hasSerper) {
    return {
      label: "Search Key Needed",
      tone: "needed",
      title: "Add a Tavily or Serper.dev API key to run live record searches.",
    };
  }

  if (!hasGemini) {
    return {
      label: "Gemini Key Needed",
      tone: "needed",
      title: "Add a Gemini API key to extract verified Proof Cards from retrieved sources.",
    };
  }

  // Reflect live failover state from the most recent run if triggered
  if (lastFailoverActive && lastProviderUsed) {
    if (lastProviderUsed === "serper") {
      return {
        label: "Serper Failover Active",
        tone: "failover",
        title: "Primary search was unavailable; last run completed via Serper.dev failover.",
      };
    }
    if (lastProviderUsed === "tavily") {
      return {
        label: "Tavily Failover Active",
        tone: "failover",
        title: "Primary search was unavailable; last run completed via Tavily failover.",
      };
    }
    if (lastProviderUsed === "mixed") {
      return {
        label: "Dual Failover Active",
        tone: "failover",
        title: "Last run seamlessly switched providers mid-investigation.",
      };
    }
  }

  const tavilyExhausted =
    settings.quotas.tavilyUsed >= settings.quotas.tavilyCap;
  const serperExhausted =
    settings.quotas.serperUsed >= settings.quotas.serperCap;

  if (settings.failoverOrder === "tavily-first") {
    if (hasTavily && !tavilyExhausted) {
      return {
        label: "Tavily Primary Ready",
        tone: "ready",
        title: hasSerper
          ? "Tavily armed as primary; Serper.dev standing by for automatic failover."
          : "Tavily armed as primary (no failover key configured).",
      };
    }
    if (hasSerper && !serperExhausted) {
      return {
        label: "Serper Failover Active",
        tone: "failover",
        title: "Tavily key missing or quota reached; Serper.dev is armed.",
      };
    }
  } else {
    if (hasSerper && !serperExhausted) {
      return {
        label: "Serper Primary Ready",
        tone: "ready",
        title: hasTavily
          ? "Serper.dev armed as primary; Tavily standing by for automatic failover."
          : "Serper.dev armed as primary (no failover key configured).",
      };
    }
    if (hasTavily && !tavilyExhausted) {
      return {
        label: "Tavily Failover Active",
        tone: "failover",
        title: "Serper.dev key missing or quota reached; Tavily is armed.",
      };
    }
  }

  return {
    label: "Keys Needed",
    tone: "needed",
    title: "Configured search providers appear exhausted. Update keys or reset counters.",
  };
}

export function Masthead({
  activeTab,
  onSelectTab,
  settings,
  serverKeyStatus,
  savedCount,
  lastFailoverActive,
  lastProviderUsed,
  authSession,
  hasFullByok,
  tokenBalance,
  onLogout,
}: MastheadProps) {
  const pill = deriveStatusPill(
    settings,
    serverKeyStatus,
    lastFailoverActive,
    lastProviderUsed
  );
  const isAdmin = authSession?.role === "admin";
  const isAuthenticated = Boolean(authSession);
  const canViewQuotas = isAdmin || hasFullByok;

  const pillClasses =
    pill.tone === "ready"
      ? "bg-verified-bg text-verified border-verified-border"
      : pill.tone === "failover"
        ? "bg-amberwarn-bg text-amberwarn border-amberwarn-border"
        : "bg-crimson-bg text-crimson border-crimson-border";

  const PillIcon =
    pill.tone === "ready"
      ? ShieldCheck
      : pill.tone === "failover"
        ? TriangleAlert
        : ShieldAlert;

  const tabs: Array<{
    id: TabId;
    label: string;
    icon: typeof Search;
    badge?: number;
  }> = [
    { id: "investigate", label: "Investigate", icon: Search },
    {
      id: "case-board",
      label: "Case Board",
      icon: BookMarked,
      badge: savedCount > 0 ? savedCount : undefined,
    },
    ...(canViewQuotas
      ? [
          {
            id: "settings" as TabId,
            label: isAdmin ? "Settings & Quotas" : "Usage & Quotas",
            icon: Settings,
          },
        ]
      : []),
  ];

  return (
    <header className="bg-surface border-b border-rule no-print">
      {/* Ultra-subtle top institutional ribbon */}
      <div className="border-b border-rule bg-paper/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-8 flex items-center justify-between gap-4">
          <span className="small-caps-ribbon text-[10px] sm:text-[11px] font-semibold text-ink-muted whitespace-nowrap">
            {BRAND.ribbonLeft}
          </span>
          <span className="small-caps-ribbon text-[10px] sm:text-[11px] font-medium text-ink-subtle truncate text-right">
            {BRAND.ribbonRight}
          </span>
        </div>
      </div>

      {/* Main Masthead */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-4">
        <div
          className={`flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 ${
            isAuthenticated ? "pb-4 border-b-2 border-navy" : "pb-2 border-b-2 border-navy"
          }`}
        >
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-serif text-[28px] sm:text-[34px] leading-tight font-semibold tracking-tight text-ink">
                {BRAND.name}
              </h1>
              <span
                title="Early-access release — features and search depth are actively being upgraded."
                className="inline-flex items-center px-2 py-0.5 text-[10px] font-mono font-semibold uppercase tracking-[0.14em] text-navy bg-navy-soft border border-rule-strong rounded-full cursor-help select-none"
              >
                BETA
              </span>
            </div>
            <p className="mt-1 text-[13px] sm:text-[14px] font-medium text-ink-muted tracking-[0.01em]">
              {BRAND.subtitle}
            </p>
          </div>

          {isAuthenticated && (
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-end">
              {/* Live API Status Pill (Admin or full BYOK visitor) */}
              {canViewQuotas && (
                <button
                  type="button"
                  onClick={() => onSelectTab("settings")}
                  title={pill.title}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 border rounded-sm text-xs font-medium transition-colors hover:opacity-90 ${pillClasses}`}
                >
                  <PillIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="whitespace-nowrap">
                    {!isAdmin && hasFullByok ? "BYOK Unlimited" : pill.label}
                  </span>
                </button>
              )}

              {/* Visitor Weekly Token Pill */}
              {!isAdmin && !hasFullByok && tokenBalance && (
                <span
                  className={`inline-flex items-center px-2.5 py-1.5 border rounded-sm font-mono text-[11px] font-semibold ${
                    tokenBalance.tokensRemaining < 2
                      ? "bg-crimson-bg text-crimson border-crimson-border"
                      : tokenBalance.tokensRemaining === 2
                        ? "bg-amberwarn-bg text-amberwarn border-amberwarn-border"
                        : "bg-verified-bg text-verified border-verified-border"
                  }`}
                >
                  {tokenBalance.tokensRemaining} / {tokenBalance.tokensLimit} Tokens
                </span>
              )}

              {/* Active Role Badge */}
              <span
                className="inline-flex items-center px-2.5 py-1.5 border border-rule bg-paper rounded-sm font-mono text-[11px] font-medium text-ink-muted"
                title={
                  isAdmin
                    ? `Signed in as Admin: ${authSession?.adminName}`
                    : `Authorized access code ${authSession?.code}`
                }
              >
                {isAdmin
                  ? `Admin · ${authSession?.adminName || "Owner"}`
                  : `Code · ${authSession?.code}`}
              </span>

              {/* Log Out Button */}
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-rule-strong bg-surface rounded-sm text-xs font-medium text-ink hover:border-crimson hover:text-crimson transition-colors"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Log Out</span>
              </button>
            </div>
          )}
        </div>

        {/* Navigation Tabs (Authenticated Only) */}
        {isAuthenticated && (
          <nav
            aria-label="Primary sections"
            className="flex items-center gap-1 sm:gap-2 mt-2 -mb-4 overflow-x-auto"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectTab(tab.id)}
                  aria-current={isActive ? "page" : undefined}
                  className={`inline-flex items-center gap-2 px-3.5 py-3 text-[13px] font-medium border-b-2 whitespace-nowrap transition-colors ${
                    isActive
                      ? "border-navy text-navy font-semibold"
                      : "border-transparent text-ink-muted hover:text-ink hover:border-rule-strong"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                  {typeof tab.badge === "number" && (
                    <span
                      className={`font-mono text-[11px] px-1.5 py-0.5 rounded-sm border ${
                        isActive
                          ? "bg-navy text-white border-navy"
                          : "bg-navy-tint text-ink-muted border-rule"
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        )}
      </div>
    </header>
  );
}
