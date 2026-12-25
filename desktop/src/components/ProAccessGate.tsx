import { useState } from "react";
import { KeyRound, Loader2, Lock, ShieldAlert } from "lucide-react";
import { verifyProAccessKey } from "../api";

interface ProAccessGateProps {
  onVerified: (session: {
    key: string;
    label: string;
    keyPreview: string;
    verifiedAt: string;
  }) => void;
  lockNotice?: string | null;
}

export function ProAccessGate({ onVerified, lockNotice }: ProAccessGateProps) {
  const [keyInput, setKeyInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleaned = keyInput.trim().toUpperCase();
    if (cleaned.length < 8) {
      setError("Enter a valid Pro Access Key (e.g., DNX-PRO-XXXX-XXXX-XXXX).");
      return;
    }

    setSubmitting(true);
    const res = await verifyProAccessKey(cleaned);
    setSubmitting(false);

    if (!res.ok) {
      setError(res.message || "Invalid or revoked Pro Access Key.");
      return;
    }

    onVerified({
      key: cleaned,
      label: res.label || "Authorized Pro Desk",
      keyPreview: res.key_preview || "DNX-PRO-••••",
      verifiedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="min-h-screen bg-paper text-ink flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md bg-surface border border-rule-strong rounded-sm shadow-sm overflow-hidden">
        <div className="px-6 py-5 border-b-2 border-navy bg-paper/70">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-navy font-semibold">
            Veritas Sine Timore • Truth Without Fear
          </p>
          <h1 className="mt-1 font-serif text-2xl font-semibold text-ink">
            The Decoder™ Nexus — Desktop (Pro)
          </h1>
          <p className="mt-1 text-xs text-ink-muted">
            First-launch verification required. Keys are checked online against the verification server on every launch.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {lockNotice && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 bg-crimson-bg border border-crimson-border rounded-sm text-xs text-crimson font-medium"
            >
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{lockNotice}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="pro-access-key"
              className="block text-xs font-semibold uppercase tracking-wider text-ink mb-1.5"
            >
              Pro Access Key
            </label>
            <input
              id="pro-access-key"
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="DNX-PRO-XXXX-XXXX-XXXX"
              autoComplete="off"
              spellCheck={false}
              className="w-full font-mono text-sm px-3.5 py-2.5 bg-paper/50 border border-rule-strong rounded-sm text-ink focus:bg-surface focus:border-navy"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs font-medium text-crimson bg-crimson-bg border border-crimson-border rounded-sm px-3 py-2"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-navy hover:bg-navy-hover disabled:opacity-60 rounded-sm transition-colors"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Verifying Key…
              </>
            ) : (
              <>
                <KeyRound className="w-4 h-4" />
                Unlock Desktop (Pro)
              </>
            )}
          </button>

          <p className="text-[11px] text-ink-subtle flex items-center gap-1.5 pt-1">
            <Lock className="w-3 h-3 shrink-0" />
            Verified via public server check only. No elevated database secret is bundled in this app.
          </p>
        </form>
      </div>
    </div>
  );
}
