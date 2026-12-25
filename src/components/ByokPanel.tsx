"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Sparkles,
} from "lucide-react";
import type { ApiKeysConfig } from "@/lib/types";

interface ByokPanelProps {
  apiKeys: ApiKeysConfig;
  onSaveKeys: (keys: ApiKeysConfig) => void;
  heading?: string;
  subtitle?: string;
}

export function ApiKeyQuickGuide() {
  return (
    <div className="bg-paper border border-rule rounded-sm px-3.5 py-3 space-y-1.5 text-[11.5px] leading-relaxed text-ink-muted">
      <p className="font-mono text-[10px] uppercase tracking-wider font-semibold text-navy">
        How to Get Your API Keys
      </p>
      <ul className="space-y-1">
        <li>
          <strong className="text-ink">Gemini:</strong> Sign in at{" "}
          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-navy underline underline-offset-2"
          >
            aistudio.google.com/apikey
          </a>{" "}
          → click <em>Create API key</em> → copy.
        </li>
        <li>
          <strong className="text-ink">Tavily:</strong> Sign in at{" "}
          <a
            href="https://app.tavily.com"
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-navy underline underline-offset-2"
          >
            app.tavily.com
          </a>{" "}
          → copy your API key from the dashboard.
        </li>
        <li>
          <strong className="text-ink">Serper.dev:</strong> Sign in at{" "}
          <a
            href="https://serper.dev/api-key"
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-navy underline underline-offset-2"
          >
            serper.dev/api-key
          </a>{" "}
          → copy your API key from the dashboard.
        </li>
      </ul>
    </div>
  );
}

export function ByokPanel({
  apiKeys,
  onSaveKeys,
  heading = "Weekly Token Allowance Reached for This Search",
  subtitle = "Choose how you would like to continue investigating:",
}: ByokPanelProps) {
  const [geminiKey, setGeminiKey] = useState(apiKeys.geminiKey);
  const [tavilyKey, setTavilyKey] = useState(apiKeys.tavilyKey);
  const [serperKey, setSerperKey] = useState(apiKeys.serperKey);

  const [showGemini, setShowGemini] = useState(false);
  const [showTavily, setShowTavily] = useState(false);
  const [showSerper, setShowSerper] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);

    const g = geminiKey.trim();
    const t = tavilyKey.trim();
    const s = serperKey.trim();

    if (!g || !t || !s) {
      setError(
        "Please paste all three keys (Gemini, Tavily, and Serper.dev) to unlock unlimited BYOK access."
      );
      return;
    }

    onSaveKeys({ geminiKey: g, tavilyKey: t, serperKey: s });
    setSavedMsg(
      "All 3 keys saved locally in your browser. Unlimited BYOK access and Usage & Quotas are now unlocked."
    );
  };

  return (
    <section className="bg-surface border border-amberwarn-border rounded-sm shadow-card overflow-hidden">
      <div className="px-5 py-4 bg-amberwarn-bg border-b border-amberwarn-border">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-amberwarn font-semibold">
          Token Limit Notice · Choose How to Continue
        </p>
        <h3 className="mt-1 font-serif text-xl font-semibold text-ink">
          {heading}
        </h3>
        <p className="mt-0.5 text-xs text-ink-muted">{subtitle}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-rule">
        {/* Option 1: BYOK */}
        <form onSubmit={handleSave} className="lg:col-span-8 p-5 space-y-4">
          <div className="flex items-start gap-2.5">
            <KeyRound className="w-4 h-4 text-navy shrink-0 mt-0.5" />
            <div>
              <h4 className="text-sm font-semibold text-ink">
                1. Enter Your Own API Keys (Full Unlimited Access)
              </h4>
              <p className="text-[11.5px] text-ink-muted mt-0.5">
                Stored strictly in your browser&apos;s{" "}
                <code className="font-mono">localStorage</code>. Runs unlimited investigations without touching the server token balance.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Gemini */}
            <div>
              <label
                htmlFor="byok-gemini"
                className="block text-[11px] font-semibold uppercase tracking-wider text-ink mb-1"
              >
                Gemini Key
              </label>
              <div className="relative">
                <input
                  id="byok-gemini"
                  type={showGemini ? "text" : "password"}
                  value={geminiKey}
                  onChange={(e) => setGeminiKey(e.target.value)}
                  placeholder="AIzaSy..."
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full font-mono text-xs pl-2.5 pr-8 py-2 bg-paper/50 border border-rule-strong rounded-sm text-ink focus:bg-surface focus:border-navy"
                />
                <button
                  type="button"
                  onClick={() => setShowGemini((v) => !v)}
                  aria-label={showGemini ? "Hide Gemini key" : "Show Gemini key"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-subtle hover:text-navy"
                >
                  {showGemini ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {/* Tavily */}
            <div>
              <label
                htmlFor="byok-tavily"
                className="block text-[11px] font-semibold uppercase tracking-wider text-ink mb-1"
              >
                Tavily Key
              </label>
              <div className="relative">
                <input
                  id="byok-tavily"
                  type={showTavily ? "text" : "password"}
                  value={tavilyKey}
                  onChange={(e) => setTavilyKey(e.target.value)}
                  placeholder="tvly-..."
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full font-mono text-xs pl-2.5 pr-8 py-2 bg-paper/50 border border-rule-strong rounded-sm text-ink focus:bg-surface focus:border-navy"
                />
                <button
                  type="button"
                  onClick={() => setShowTavily((v) => !v)}
                  aria-label={showTavily ? "Hide Tavily key" : "Show Tavily key"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-subtle hover:text-navy"
                >
                  {showTavily ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {/* Serper.dev */}
            <div>
              <label
                htmlFor="byok-serper"
                className="block text-[11px] font-semibold uppercase tracking-wider text-ink mb-1"
              >
                Serper.dev Key
              </label>
              <div className="relative">
                <input
                  id="byok-serper"
                  type={showSerper ? "text" : "password"}
                  value={serperKey}
                  onChange={(e) => setSerperKey(e.target.value)}
                  placeholder="X-API-KEY..."
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full font-mono text-xs pl-2.5 pr-8 py-2 bg-paper/50 border border-rule-strong rounded-sm text-ink focus:bg-surface focus:border-navy"
                />
                <button
                  type="button"
                  onClick={() => setShowSerper((v) => !v)}
                  aria-label={showSerper ? "Hide Serper key" : "Show Serper key"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-subtle hover:text-navy"
                >
                  {showSerper ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

          <ApiKeyQuickGuide />

          {error && (
            <p role="alert" className="text-xs font-medium text-crimson">
              {error}
            </p>
          )}
          {savedMsg && (
            <p
              role="status"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-verified"
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              {savedMsg}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="inline-flex items-center gap-1 text-[11px] text-ink-subtle">
              <Lock className="w-3 h-3" />
              Keys never leave your browser except to run your searches.
            </span>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-navy hover:bg-navy-hover rounded-sm transition-colors"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Save Keys &amp; Unlock Unlimited
            </button>
          </div>
        </form>

        {/* Option 2: Subscriber Pro */}
        <div className="lg:col-span-4 p-5 bg-paper/40 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-navy shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-semibold text-ink">
                  2. Subscriber Pro (Coming Soon)
                </h4>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-ink-muted">
              Prefer not to manage your own API keys? The upcoming{" "}
              <strong className="text-ink">Subscriber Pro</strong> tier will include higher weekly search allowances and cloud-synced Case Board storage across all your devices.
            </p>
          </div>

          <div className="border-t border-rule pt-3 text-[11px] text-ink-subtle">
            Weekly free allowance resets automatically 7 days after your first search.
          </div>
        </div>
      </div>
    </section>
  );
}
