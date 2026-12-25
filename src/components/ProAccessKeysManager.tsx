"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  Copy,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  Trash2,
} from "lucide-react";
import {
  createProAccessKey,
  deleteProAccessKey,
  isSupabaseConfigured,
  listProAccessKeys,
  toggleProAccessKeyStatus,
  type ProAccessKeyRecord,
} from "@/lib/supabase";

export function ProAccessKeysManager() {
  const [keys, setKeys] = useState<ProAccessKeyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [label, setLabel] = useState("");
  const [customKey, setCustomKey] = useState("");
  const [creating, setCreating] = useState(false);
  const [newlyIssuedKey, setNewlyIssuedKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const configured = isSupabaseConfigured();

  const refreshKeys = useCallback(async () => {
    if (!configured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const res = await listProAccessKeys();
    if (res.error) setError(res.error);
    else setKeys(res.keys);
    setLoading(false);
  }, [configured]);

  useEffect(() => {
    void refreshKeys();
  }, [refreshKeys]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNewlyIssuedKey(null);
    setCreating(true);
    const res = await createProAccessKey(label, customKey || undefined);
    setCreating(false);

    if (!res.ok || !res.record) {
      setError(res.error || "Unable to create Pro Access Key.");
      return;
    }
    setKeys((prev) => [res.record!, ...prev]);
    setNewlyIssuedKey(res.plaintextKey || null);
    setLabel("");
    setCustomKey("");
  };

  const handleCopyIssued = async () => {
    if (!newlyIssuedKey) return;
    try {
      await navigator.clipboard.writeText(newlyIssuedKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleToggle = async (record: ProAccessKeyRecord) => {
    setBusyId(record.id);
    setError(null);
    const nextActive = !record.is_active;
    const res = await toggleProAccessKeyStatus(record.id, nextActive);
    setBusyId(null);
    if (!res.ok) {
      setError(res.error || "Failed to update Pro key status.");
      return;
    }
    setKeys((prev) =>
      prev.map((k) => (k.id === record.id ? { ...k, is_active: nextActive } : k))
    );
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    setError(null);
    const res = await deleteProAccessKey(id);
    setBusyId(null);
    setConfirmDeleteId(null);
    if (!res.ok) {
      setError(res.error || "Failed to delete Pro Access Key.");
      return;
    }
    setKeys((prev) => prev.filter((k) => k.id !== id));
  };

  return (
    <section className="bg-surface border border-rule rounded-sm shadow-card overflow-hidden">
      <div className="px-5 py-4 border-b border-rule bg-paper/50 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <KeyRound className="w-4 h-4 text-navy shrink-0 mt-1" aria-hidden="true" />
          <div>
            <h3 className="font-serif text-lg font-semibold text-ink">
              Desktop (Pro) Access Keys
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">
              Separate from Web (Lite) 6-digit codes. Stored hashed in <code className="font-mono">pro_access_keys</code> and re-checked on every Desktop (Pro) launch.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void refreshKeys()}
          disabled={loading || !configured}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ink-muted bg-surface border border-rule rounded-sm hover:border-navy hover:text-navy disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {configured && (
        <div className="p-5 space-y-4">
          <form onSubmit={handleCreate} className="bg-paper/60 border border-rule rounded-sm p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-4">
                <label htmlFor="pro-key-label" className="block text-[11px] font-semibold uppercase tracking-wider text-ink mb-1">
                  Label (Optional)
                </label>
                <input
                  id="pro-key-label"
                  type="text"
                  maxLength={60}
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="e.g., Newsroom Desk 01"
                  className="w-full px-3 py-2 text-sm bg-surface border border-rule-strong rounded-sm text-ink focus:border-navy"
                />
              </div>
              <div className="sm:col-span-5">
                <label htmlFor="pro-key-custom" className="block text-[11px] font-semibold uppercase tracking-wider text-ink mb-1">
                  Custom Key (Leave blank to auto-generate)
                </label>
                <input
                  id="pro-key-custom"
                  type="text"
                  value={customKey}
                  onChange={(e) => setCustomKey(e.target.value)}
                  placeholder="Auto: DNX-PRO-XXXX-XXXX-XXXX"
                  className="w-full px-3 py-2 font-mono text-xs bg-surface border border-rule-strong rounded-sm text-ink focus:border-navy"
                />
              </div>
              <div className="sm:col-span-3">
                <button
                  type="submit"
                  disabled={creating}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-navy hover:bg-navy-hover rounded-sm h-[38px] disabled:opacity-55"
                >
                  {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  Issue Pro Key
                </button>
              </div>
            </div>

            {newlyIssuedKey && (
              <div className="bg-verified-bg border border-verified-border rounded-sm p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-verified">
                <div>
                  <strong className="block">Copy this key now (only the hash is stored):</strong>
                  <code className="font-mono text-sm font-semibold text-ink">{newlyIssuedKey}</code>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyIssued()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-surface border border-verified-border rounded-sm font-semibold text-verified"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            )}
          </form>

          {error && (
            <p role="alert" className="text-xs text-crimson bg-crimson-bg border border-crimson-border rounded-sm px-3.5 py-2.5">
              {error}
            </p>
          )}

          {loading ? (
            <div className="py-6 flex items-center justify-center gap-2 text-xs font-mono text-ink-muted">
              <Loader2 className="w-4 h-4 animate-spin text-navy" />
              Loading Pro Access Keys…
            </div>
          ) : keys.length === 0 ? (
            <p className="py-6 text-center text-xs text-ink-muted border border-dashed border-rule-strong rounded-sm bg-paper/40">
              No Desktop (Pro) Access Keys issued yet.
            </p>
          ) : (
            <div className="overflow-x-auto border border-rule rounded-sm">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-paper border-b border-rule text-[11px] font-mono uppercase tracking-wider text-ink-muted">
                    <th className="px-4 py-2.5 font-semibold">Key Preview</th>
                    <th className="px-4 py-2.5 font-semibold">Label</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 font-semibold">Last Launch Check</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule bg-surface">
                  {keys.map((item) => {
                    const isBusy = busyId === item.id;
                    const confirming = confirmDeleteId === item.id;
                    return (
                      <tr key={item.id} className="hover:bg-paper/40">
                        <td className="px-4 py-3 font-mono font-semibold text-ink">
                          {item.key_preview}
                        </td>
                        <td className="px-4 py-3 text-ink-muted">
                          {item.label || <span className="italic text-ink-subtle">Unlabeled</span>}
                        </td>
                        <td className="px-4 py-3">
                          {item.is_active ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-verified-bg text-verified border border-verified-border rounded-sm">
                              <ShieldCheck className="w-3 h-3" />
                              Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-crimson-bg text-crimson border border-crimson-border rounded-sm">
                              <ShieldOff className="w-3 h-3" />
                              Revoked
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-ink-muted whitespace-nowrap">
                          {item.last_checked_at
                            ? new Date(item.last_checked_at).toLocaleString("en-IN")
                            : "Never"}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {confirming ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDelete(item.id)}
                                className="px-2 py-1 text-[11px] font-semibold text-white bg-crimson rounded-sm"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 text-[11px] text-ink-muted border border-rule bg-surface rounded-sm"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleToggle(item)}
                                className={`px-2.5 py-1 text-[11px] font-semibold border rounded-sm transition-colors disabled:opacity-50 ${
                                  item.is_active
                                    ? "text-crimson border-crimson-border bg-surface hover:bg-crimson-bg"
                                    : "text-verified border-verified-border bg-surface hover:bg-verified-bg"
                                }`}
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : item.is_active ? (
                                  "Revoke"
                                ) : (
                                  "Reactivate"
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmDeleteId(item.id)}
                                aria-label={`Delete Pro key ${item.key_preview}`}
                                className="p-1.5 text-ink-subtle hover:text-crimson border border-rule rounded-sm bg-surface hover:border-crimson-border"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
