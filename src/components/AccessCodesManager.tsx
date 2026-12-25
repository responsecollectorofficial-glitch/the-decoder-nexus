"use client";

import { useCallback, useEffect, useState } from "react";
import {
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  Trash2,
} from "lucide-react";
import {
  computeTokenBalance,
  createAccessCode,
  deleteAccessCode,
  isSupabaseConfigured,
  listAccessCodes,
  toggleAccessCodeStatus,
} from "@/lib/supabase";
import type { AccessCodeRecord } from "@/lib/types";

export function AccessCodesManager() {
  const [codes, setCodes] = useState<AccessCodeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [newCode, setNewCode] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const configured = isSupabaseConfigured();

  const refreshCodes = useCallback(async () => {
    if (!configured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    const res = await listAccessCodes();
    if (res.error) {
      setLoadError(res.error);
    } else {
      setCodes(res.codes);
    }
    setLoading(false);
  }, [configured]);

  useEffect(() => {
    void refreshCodes();
  }, [refreshCodes]);

  const generateRandomCode = () => {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    const value = String(arr[0] % 1000000).padStart(6, "0");
    setNewCode(value);
    setFormError(null);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const cleaned = newCode.replace(/\D/g, "");
    if (cleaned.length !== 6) {
      setFormError("Enter exactly 6 numeric digits (0-9).");
      return;
    }

    setCreating(true);
    const res = await createAccessCode(cleaned, newLabel);
    setCreating(false);

    if (!res.ok || !res.record) {
      setFormError(res.error || "Unable to create access code.");
      return;
    }

    setCodes((prev) => [res.record!, ...prev]);
    setNewCode("");
    setNewLabel("");
    setFormSuccess(`Access code ${res.record.code} created and activated.`);
    setTimeout(() => setFormSuccess(null), 3000);
  };

  const handleToggle = async (record: AccessCodeRecord) => {
    setBusyId(record.id);
    setLoadError(null);
    const nextActive = !record.is_active;
    const res = await toggleAccessCodeStatus(record.id, nextActive);
    setBusyId(null);

    if (!res.ok) {
      setLoadError(res.error || "Failed to update code status.");
      return;
    }

    setCodes((prev) =>
      prev.map((c) => (c.id === record.id ? { ...c, is_active: nextActive } : c))
    );
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    setLoadError(null);
    const res = await deleteAccessCode(id);
    setBusyId(null);
    setConfirmDeleteId(null);

    if (!res.ok) {
      setLoadError(res.error || "Failed to delete access code.");
      return;
    }

    setCodes((prev) => prev.filter((c) => c.id !== id));
  };

  return (
    <section className="bg-surface border border-rule rounded-sm shadow-card overflow-hidden">
      <div className="px-5 py-4 border-b border-rule bg-paper/50 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <KeyRound className="w-4 h-4 text-navy shrink-0 mt-1" aria-hidden="true" />
          <div>
            <h3 className="font-serif text-lg font-semibold text-ink">
              Access Codes Manager
            </h3>
            <p className="text-xs text-ink-muted mt-0.5">
              Issue, deactivate, or delete 6-digit subscriber codes stored in Supabase. Deactivating a code immediately logs out active users on their next check or search.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void refreshCodes()}
          disabled={loading || !configured}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ink-muted bg-surface border border-rule rounded-sm hover:border-navy hover:text-navy disabled:opacity-50 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {!configured ? (
        <div className="p-5 text-xs text-amberwarn bg-amberwarn-bg">
          Supabase environment variables are missing. Configure{" "}
          <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
          <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to manage subscriber codes.
        </div>
      ) : (
        <div className="p-5 space-y-5">
          {/* Add Code Form */}
          <form
            onSubmit={handleCreate}
            className="bg-paper/60 border border-rule rounded-sm p-4 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-4">
                <label
                  htmlFor="new-access-code"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-ink mb-1"
                >
                  6-Digit Code <span className="text-crimson">*</span>
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="new-access-code"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    value={newCode}
                    onChange={(e) =>
                      setNewCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    placeholder="482910"
                    className="w-full px-3 py-2 font-mono text-sm tracking-widest bg-surface border border-rule-strong rounded-sm text-ink focus:border-navy"
                  />
                  <button
                    type="button"
                    onClick={generateRandomCode}
                    title="Generate random 6-digit code"
                    className="px-2.5 py-2 text-[11px] font-mono font-semibold text-navy bg-surface border border-rule-strong rounded-sm hover:border-navy hover:bg-navy-tint shrink-0"
                  >
                    Rand
                  </button>
                </div>
              </div>

              <div className="sm:col-span-5">
                <label
                  htmlFor="new-code-label"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-ink mb-1"
                >
                  Label{" "}
                  <span className="font-normal normal-case text-ink-subtle">
                    (Optional)
                  </span>
                </label>
                <input
                  id="new-code-label"
                  type="text"
                  maxLength={60}
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder="e.g., Subscriber 01"
                  className="w-full px-3 py-2 text-sm bg-surface border border-rule-strong rounded-sm text-ink focus:border-navy"
                />
              </div>

              <div className="sm:col-span-3">
                <button
                  type="submit"
                  disabled={creating}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-navy hover:bg-navy-hover disabled:opacity-55 rounded-sm transition-colors h-[38px]"
                >
                  {creating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  Add Code
                </button>
              </div>
            </div>

            {formError && (
              <p role="alert" className="text-xs font-medium text-crimson">
                {formError}
              </p>
            )}
            {formSuccess && (
              <p role="status" className="text-xs font-medium text-verified">
                {formSuccess}
              </p>
            )}
          </form>

          {loadError && (
            <p
              role="alert"
              className="text-xs font-medium text-crimson bg-crimson-bg border border-crimson-border rounded-sm px-3.5 py-2.5"
            >
              {loadError}
            </p>
          )}

          {/* Codes Table */}
          {loading ? (
            <div className="py-8 flex items-center justify-center gap-2 text-xs font-mono text-ink-muted">
              <Loader2 className="w-4 h-4 animate-spin text-navy" />
              Loading access codes from Supabase…
            </div>
          ) : codes.length === 0 ? (
            <div className="py-8 text-center border border-dashed border-rule-strong rounded-sm bg-paper/40">
              <p className="text-sm font-medium text-ink">
                No subscriber access codes created yet
              </p>
              <p className="text-xs text-ink-muted mt-1">
                Add a 6-digit code above to grant a subscriber access to Investigate and Case Board.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-rule rounded-sm">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-paper border-b border-rule text-[11px] font-mono uppercase tracking-wider text-ink-muted">
                    <th className="px-4 py-2.5 font-semibold">Code</th>
                    <th className="px-4 py-2.5 font-semibold">Label</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 font-semibold">Weekly Tokens</th>
                    <th className="px-4 py-2.5 font-semibold">Query Breakdown (2T / 3T)</th>
                    <th className="px-4 py-2.5 font-semibold">Created Date</th>
                    <th className="px-4 py-2.5 font-semibold text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule bg-surface">
                  {codes.map((item) => {
                    const isBusy = busyId === item.id;
                    const confirming = confirmDeleteId === item.id;
                    const bal = computeTokenBalance(item);
                    return (
                      <tr key={item.id} className="hover:bg-paper/40">
                        <td className="px-4 py-3 font-mono text-sm font-semibold tracking-widest text-ink">
                          {item.code}
                        </td>
                        <td className="px-4 py-3 text-ink-muted">
                          {item.label || (
                            <span className="italic text-ink-subtle">Unlabeled</span>
                          )}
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
                              Deactivated
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              bal.tokensRemaining < 2
                                ? "text-crimson"
                                : bal.tokensRemaining === 2
                                  ? "text-amberwarn"
                                  : "text-verified"
                            }`}
                          >
                            {bal.tokensRemaining} / {bal.tokensLimit}
                          </span>
                          {bal.quotaResetAt && (
                            <span className="block text-[10px] text-ink-subtle">
                              Resets{" "}
                              {new Date(bal.quotaResetAt).toLocaleDateString("en-IN", {
                                day: "2-digit",
                                month: "short",
                              })}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] whitespace-nowrap">
                          <span className="block text-ink font-medium">
                            W: {item.weekly_2_token_queries ?? 0} (2T) |{" "}
                            {item.weekly_3_token_queries ?? 0} (3T)
                          </span>
                          <span className="block text-[10px] text-ink-subtle">
                            Total: {item.total_2_token_queries ?? 0} (2T) |{" "}
                            {item.total_3_token_queries ?? 0} (3T)
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-ink-muted whitespace-nowrap">
                          {new Date(item.created_at).toLocaleDateString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {confirming ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDelete(item.id)}
                                className="px-2 py-1 text-[11px] font-semibold text-white bg-crimson rounded-sm hover:opacity-90"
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
                                  "Deactivate"
                                ) : (
                                  "Activate"
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmDeleteId(item.id)}
                                aria-label={`Delete code ${item.code}`}
                                className="p-1.5 text-ink-subtle hover:text-crimson border border-rule rounded-sm bg-surface hover:border-crimson-border transition-colors"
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
