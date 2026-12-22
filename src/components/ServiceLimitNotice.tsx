"use client";

import { useState } from "react";
import {
  AlertOctagon,
  Check,
  Copy,
  ExternalLink,
  Settings,
} from "lucide-react";
import type { ConstructedQuery, ProviderFailureDetail } from "@/lib/types";

interface ServiceLimitNoticeProps {
  message?: string;
  providerErrors: ProviderFailureDetail[];
  queriesConstructed: ConstructedQuery[];
  onOpenSettings?: () => void;
}

export function ServiceLimitNotice({
  message,
  providerErrors,
  queriesConstructed,
  onOpenSettings,
}: ServiceLimitNoticeProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (id: string, queryString: string) => {
    try {
      await navigator.clipboard.writeText(queryString);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <section
      role="alert"
      className="bg-surface border border-crimson-border rounded-sm shadow-card overflow-hidden"
    >
      {/* Top Crimson Accent Banner */}
      <div className="bg-crimson-bg border-b border-crimson-border px-5 py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <AlertOctagon className="w-5 h-5 text-crimson shrink-0 mt-0.5" />
          <div>
            <p className="font-mono text-[11px] uppercase tracking-widest font-semibold text-crimson">
              Service Limit Notice · All Search Providers Exhausted
            </p>
            <h2 className="mt-1 font-serif text-xl font-semibold text-ink">
              Automated Search Paused — Manual Dorks Ready at ₹0
            </h2>
            <p className="mt-1 text-sm text-ink-muted max-w-2xl">
              {message ||
                "Both Tavily and Serper.dev failed or reached their available quotas. Every Boolean Google Dork query below is ready to copy or open directly in Google Search."}
            </p>
          </div>
        </div>

        {onOpenSettings ? (
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center justify-center gap-2 shrink-0 px-3.5 py-2 text-xs font-semibold text-white bg-navy hover:bg-navy-hover rounded-sm transition-colors"
          >
            <Settings className="w-3.5 h-3.5" />
            Open Settings &amp; Quotas
          </button>
        ) : (
          <p className="text-[11px] font-medium text-ink-muted bg-surface border border-rule rounded-sm px-3 py-2 max-w-[240px]">
            Contact <span className="font-mono text-navy">thedecoderjournal@gmail.com</span> if automated search remains paused.
          </p>
        )}
      </div>

      {/* Diagnostic breakdown */}
      {providerErrors.length > 0 && (
        <div className="px-5 py-4 border-b border-rule bg-paper/50">
          <h3 className="text-[11px] font-mono uppercase tracking-wider font-semibold text-ink-muted mb-2.5">
            Provider Failure Diagnostics
          </h3>
          <ul className="space-y-2">
            {providerErrors.map((err) => (
              <li
                key={err.provider}
                className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 text-sm bg-surface border border-rule rounded-sm px-3.5 py-2.5"
              >
                <span className="font-mono text-xs font-semibold uppercase text-crimson min-w-[96px]">
                  {err.provider === "tavily" ? "Tavily" : "Serper.dev"}
                </span>
                <span className="text-ink-muted text-[13px]">{err.reason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Copyable Google Dorks */}
      <div className="px-5 py-5 space-y-4">
        <div>
          <h3 className="font-serif text-lg font-semibold text-ink">
            Ready-to-Run Boolean Google Dorks
          </h3>
          <p className="text-xs text-ink-muted mt-0.5">
            Execute these surgical queries directly in Google Search without consuming any API credits.
          </p>
        </div>

        <div className="space-y-3">
          {queriesConstructed.map((q) => (
            <div
              key={q.id}
              className="border border-rule rounded-sm p-4 bg-paper/40 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink">{q.label}</span>
                <span className="text-[11px] text-ink-muted">{q.purpose}</span>
              </div>

              <pre className="font-mono text-[12px] leading-relaxed text-ink bg-surface border border-rule rounded-sm px-3 py-2.5 overflow-x-auto whitespace-pre-wrap break-words">
                {q.queryString}
              </pre>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy(q.id, q.queryString)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ink border border-rule-strong rounded-sm bg-surface hover:border-navy hover:text-navy transition-colors"
                >
                  {copiedId === q.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-verified" />
                      Copied Query
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy Boolean Query
                    </>
                  )}
                </button>
                <a
                  href={q.googleSearchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-navy hover:bg-navy-hover rounded-sm transition-colors"
                >
                  Open Directly in Google Search
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
