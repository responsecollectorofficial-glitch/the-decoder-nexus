"use client";

import { useState } from "react";
import { Check, ChevronDown, Copy, ExternalLink, Terminal } from "lucide-react";
import type { ExecutedQueryLog, SearchProviderId } from "@/lib/types";

interface QueryAccordionProps {
  queriesExecuted: ExecutedQueryLog[];
  providerUsed: SearchProviderId | "mixed" | "none";
  totalSourcesRetrieved: number;
  uniqueSourcesAnalyzed: number;
  creditsDelta: { tavily: number; serper: number; gemini: number };
}

function formatProvider(p: SearchProviderId | "mixed" | "none"): string {
  if (p === "tavily") return "Tavily Search";
  if (p === "serper") return "Serper.dev";
  if (p === "mixed") return "Tavily + Serper.dev Failover";
  return "None";
}

export function QueryAccordion({
  queriesExecuted,
  providerUsed,
  totalSourcesRetrieved,
  uniqueSourcesAnalyzed,
  creditsDelta,
}: QueryAccordionProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (queriesExecuted.length === 0) return null;

  const totalSearchCredits = creditsDelta.tavily + creditsDelta.serper;

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <details className="group bg-surface border border-rule rounded-sm shadow-card no-print">
      <summary className="cursor-pointer select-none px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-paper/70 transition-colors">
        <div className="flex items-center gap-2.5 min-w-0">
          <Terminal className="w-4 h-4 text-navy shrink-0" aria-hidden="true" />
          <span className="text-[13px] font-semibold text-ink">
            View Exact Queries Executed
          </span>
          <span className="hidden sm:inline-block font-mono text-[11px] text-ink-muted">
            · {queriesExecuted.length} quer{queriesExecuted.length === 1 ? "y" : "ies"} ·{" "}
            {formatProvider(providerUsed)} · {totalSearchCredits} credit
            {totalSearchCredits === 1 ? "" : "s"} used
          </span>
        </div>
        <ChevronDown
          className="w-4 h-4 text-ink-muted shrink-0 transition-transform duration-200 group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>

      <div className="border-t border-rule px-4 sm:px-5 py-4 space-y-4 bg-paper/40">
        {/* Summary strip */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-mono text-ink-muted pb-3 border-b border-rule">
          <span>
            <strong className="text-ink">Provider:</strong> {formatProvider(providerUsed)}
          </span>
          <span>
            <strong className="text-ink">Records Fetched:</strong> {totalSourcesRetrieved}
          </span>
          <span>
            <strong className="text-ink">Unique Analyzed:</strong> {uniqueSourcesAnalyzed}
          </span>
          <span>
            <strong className="text-ink">Credits:</strong> Tavily {creditsDelta.tavily} ·
            Serper {creditsDelta.serper} · Gemini {creditsDelta.gemini}
          </span>
        </div>

        {/* Individual query entries */}
        <div className="space-y-3">
          {queriesExecuted.map((q) => (
            <div
              key={q.id}
              className="bg-surface border border-rule rounded-sm p-3.5 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-ink">{q.label}</span>
                  <span
                    className={`font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded-sm border ${
                      q.status === "ok"
                        ? "bg-verified-bg text-verified border-verified-border"
                        : "bg-crimson-bg text-crimson border-crimson-border"
                    }`}
                  >
                    {q.status === "ok" ? q.providerUsed : "failed"}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-ink-muted">
                  {q.resultCount} result{q.resultCount === 1 ? "" : "s"} · {q.creditsConsumed}{" "}
                  credit{q.creditsConsumed === 1 ? "" : "s"}
                </span>
              </div>

              <pre className="font-mono text-[12px] leading-relaxed text-ink bg-paper border border-rule rounded-sm px-3 py-2 overflow-x-auto whitespace-pre-wrap break-words">
                {q.queryString}
              </pre>

              {q.error && (
                <p className="text-xs text-crimson font-medium">{q.error}</p>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => handleCopy(q.id, q.queryString)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-ink-muted border border-rule rounded-sm bg-surface hover:border-navy hover:text-navy transition-colors"
                >
                  {copiedId === q.id ? (
                    <>
                      <Check className="w-3 h-3 text-verified" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      Copy Query
                    </>
                  )}
                </button>
                <a
                  href={q.googleSearchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-navy border border-rule rounded-sm bg-surface hover:bg-navy-tint transition-colors"
                >
                  Open in Google
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>
    </details>
  );
}
