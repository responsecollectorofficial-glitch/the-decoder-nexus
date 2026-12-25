"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  BookMarked,
  Database,
  FileSearch,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { AUTH_MESSAGES, BRAND } from "@/lib/constants";
import {
  checkAdminExists,
  isSupabaseConfigured,
  loginAdmin,
  registerOneTimeAdmin,
  validateAccessCode,
} from "@/lib/supabase";
import type { AuthSession } from "@/lib/types";

interface AccessGateProps {
  onAuthenticated: (session: AuthSession) => void;
  externalNotice?: string | null;
  onClearExternalNotice?: () => void;
}

type GateTab = "code" | "admin";

export function AccessGate({
  onAuthenticated,
  externalNotice,
  onClearExternalNotice,
}: AccessGateProps) {
  const [activeTab, setActiveTab] = useState<GateTab>("code");
  const supabaseReady = isSupabaseConfigured();

  // Admin table inspection state
  const [checkingAdmin, setCheckingAdmin] = useState(supabaseReady);
  const [adminExists, setAdminExists] = useState<boolean>(true);
  const [adminLoadError, setAdminLoadError] = useState<string | null>(null);

  // Code Login state
  const [codeInput, setCodeInput] = useState("");
  const [codeSubmitting, setCodeSubmitting] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);

  // Admin Setup / Login state
  const [adminName, setAdminName] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [adminSubmitting, setAdminSubmitting] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabaseReady) {
      setCheckingAdmin(false);
      return;
    }

    let cancelled = false;
    (async () => {
      const res = await checkAdminExists();
      if (cancelled) return;
      if (res.error && res.configured) {
        setAdminLoadError(res.error);
      } else {
        setAdminExists(res.exists);
        setAdminLoadError(null);
      }
      setCheckingAdmin(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [supabaseReady]);

  const handleCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCodeError(null);
    onClearExternalNotice?.();

    if (!supabaseReady) {
      setCodeError(
        "Supabase is not yet configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to continue."
      );
      return;
    }

    const cleaned = codeInput.replace(/\D/g, "").slice(0, 6);
    if (cleaned.length !== 6) {
      setCodeError(AUTH_MESSAGES.invalidCode);
      return;
    }

    setCodeSubmitting(true);
    const outcome = await validateAccessCode(cleaned);
    setCodeSubmitting(false);

    if (outcome.status === "active") {
      onAuthenticated({
        role: "code",
        code: outcome.record.code,
        label: outcome.record.label,
        loggedInAt: new Date().toISOString(),
      });
      return;
    }

    if (outcome.status === "deactivated") {
      setCodeError(AUTH_MESSAGES.deactivatedCode);
      return;
    }

    if (outcome.status === "invalid") {
      setCodeError(AUTH_MESSAGES.invalidCode);
      return;
    }

    setCodeError(
      `Unable to verify access code right now (${outcome.message}). Please try again.`
    );
  };

  const handleAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    onClearExternalNotice?.();

    if (adminPassword !== confirmPassword) {
      setAdminError("Passwords do not match. Please re-enter carefully.");
      return;
    }

    setAdminSubmitting(true);
    const res = await registerOneTimeAdmin(adminName, adminPassword);
    setAdminSubmitting(false);

    if (!res.ok) {
      setAdminError(res.error || "Unable to complete Admin Setup.");
      // Refresh admin existence in case row was just registered
      const recheck = await checkAdminExists();
      if (recheck.exists) setAdminExists(true);
      return;
    }

    // Permanently lock registration in UI immediately
    setAdminExists(true);
    onAuthenticated({
      role: "admin",
      adminName: res.adminName || adminName.trim(),
      loggedInAt: new Date().toISOString(),
    });
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    onClearExternalNotice?.();

    if (!adminName.trim() || !adminPassword) {
      setAdminError("Enter both Admin Name and Password.");
      return;
    }

    setAdminSubmitting(true);
    const res = await loginAdmin(adminName, adminPassword);
    setAdminSubmitting(false);

    if (!res.ok) {
      setAdminError(res.error || "Invalid credentials.");
      return;
    }

    onAuthenticated({
      role: "admin",
      adminName: res.adminName || adminName.trim(),
      loggedInAt: new Date().toISOString(),
    });
  };

  return (
    <div className="space-y-8">
      {/* Deactivated / Forced Logout Banner */}
      {externalNotice && (
        <div
          role="alert"
          className="max-w-xl mx-auto flex items-start gap-3 px-4 py-3.5 bg-crimson-bg border border-crimson-border rounded-sm text-sm text-crimson shadow-card"
        >
          <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-semibold leading-snug">{externalNotice}</p>
          </div>
        </div>
      )}

      {/* Supabase Missing Config Fallback Notice */}
      {!supabaseReady && (
        <div
          role="status"
          className="max-w-3xl mx-auto flex items-start gap-3 px-4 py-4 bg-amberwarn-bg border border-amberwarn-border rounded-sm text-xs sm:text-[13px] text-amberwarn"
        >
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold text-ink">
              Supabase Access Gate Not Yet Configured
            </p>
            <p className="leading-relaxed">
              Add{" "}
              <code className="font-mono text-[11px] bg-surface border border-amberwarn-border px-1 py-0.5 rounded-sm text-ink">
                NEXT_PUBLIC_SUPABASE_URL
              </code>{" "}
              and{" "}
              <code className="font-mono text-[11px] bg-surface border border-amberwarn-border px-1 py-0.5 rounded-sm text-ink">
                NEXT_PUBLIC_SUPABASE_ANON_KEY
              </code>{" "}
              in <code className="font-mono text-[11px]">.env.local</code> (or Vercel Environment Variables) and run{" "}
              <code className="font-mono text-[11px]">supabase/schema.sql</code> in your Supabase SQL Editor to enable Admin Lock and 6-digit subscriber codes.
            </p>
          </div>
        </div>
      )}

      {/* Main Split: Platform Overview (Public) + Access Gate */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start max-w-5xl mx-auto">
        {/* Left: Public Institutional Platform Overview */}
        <section className="lg:col-span-6 space-y-5 pt-1">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-navy font-semibold">
              Authorized Access Portal
            </p>
            <h2 className="mt-2 font-serif text-3xl sm:text-[34px] leading-tight font-semibold text-ink tracking-tight">
              Public Record Cross-Examination for Verified Investigators
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ink-muted">
              {BRAND.name} pairs Boolean <code className="font-mono text-xs bg-surface border border-rule px-1 py-0.5 rounded-sm text-ink">OR</code> query bundling with automated dual-provider record search and strict verbatim proof extraction — keeping every investigation, dossier, and API key strictly inside your own browser.
            </p>
          </div>

          <div className="space-y-3 pt-2 border-t border-rule">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-sm bg-surface border border-rule flex items-center justify-center shrink-0 mt-0.5">
                <FileSearch className="w-4 h-4 text-navy" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-[13px] font-semibold text-ink">
                  Official &amp; Court Record Sweeps
                </h3>
                <p className="text-xs text-ink-muted leading-relaxed mt-0.5">
                  Prioritizes <code className="font-mono text-[11px]">.gov</code>, <code className="font-mono text-[11px]">.gov.in</code>, <code className="font-mono text-[11px]">.nic.in</code>, court databases, election affidavits, and downloadable PDFs.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-sm bg-surface border border-rule flex items-center justify-center shrink-0 mt-0.5">
                <ShieldCheck className="w-4 h-4 text-verified" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-[13px] font-semibold text-ink">
                  Verbatim Proof Cards — Zero Speculation
                </h3>
                <p className="text-xs text-ink-muted leading-relaxed mt-0.5">
                  Every intersection links directly to its source document alongside the exact quoted sentence establishing the connection.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-sm bg-surface border border-rule flex items-center justify-center shrink-0 mt-0.5">
                <BookMarked className="w-4 h-4 text-navy" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-[13px] font-semibold text-ink">
                  Private Case Board &amp; Newsroom Exports
                </h3>
                <p className="text-xs text-ink-muted leading-relaxed mt-0.5">
                  Organize leads into local browser Case Folders and export publication-ready Markdown, CSV, or printable PDF dossiers.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-sm bg-surface border border-rule flex items-center justify-center shrink-0 mt-0.5">
                <Database className="w-4 h-4 text-ink-subtle" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-[13px] font-semibold text-ink">
                  Minimal Access-Only Backend
                </h3>
                <p className="text-xs text-ink-muted leading-relaxed mt-0.5">
                  Supabase is used exclusively for Admin authentication and 6-digit access code validation — never for search logs or dossiers.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Right: Editorial Access Gate Card */}
        <section className="lg:col-span-6">
          <div className="bg-surface border border-rule rounded-sm shadow-card overflow-hidden">
            {/* Two Gate Tabs */}
            <div
              role="tablist"
              aria-label="Access Gate Options"
              className="grid grid-cols-2 border-b border-rule bg-paper/70"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "code"}
                onClick={() => {
                  setActiveTab("code");
                  setAdminError(null);
                }}
                className={`py-3.5 px-4 text-[13px] font-semibold inline-flex items-center justify-center gap-2 border-b-2 transition-colors ${
                  activeTab === "code"
                    ? "border-navy text-navy bg-surface"
                    : "border-transparent text-ink-muted hover:text-ink"
                }`}
              >
                <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Code Login</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "admin"}
                onClick={() => {
                  setActiveTab("admin");
                  setCodeError(null);
                }}
                className={`py-3.5 px-4 text-[13px] font-semibold inline-flex items-center justify-center gap-2 border-b-2 transition-colors ${
                  activeTab === "admin"
                    ? "border-navy text-navy bg-surface"
                    : "border-transparent text-ink-muted hover:text-ink"
                }`}
              >
                <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Admin Login</span>
              </button>
            </div>

            {/* Code Login Panel */}
            {activeTab === "code" && (
              <form onSubmit={handleCodeSubmit} className="p-6 sm:p-7 space-y-5">
                <div>
                  <h3 className="font-serif text-xl font-semibold text-ink">
                    Subscriber Access Code
                  </h3>
                  <p className="mt-1 text-xs text-ink-muted leading-relaxed">
                    Enter your authorized 6-digit numeric access code to enter the{" "}
                    <strong className="text-ink">Investigate</strong> and{" "}
                    <strong className="text-ink">Case Board</strong> desk.
                  </p>
                </div>

                {/* Directly visible subscribe notice */}
                <div className="flex items-start gap-2.5 px-3.5 py-3 bg-navy-soft border border-rule-strong rounded-sm text-xs text-ink">
                  <Mail className="w-4 h-4 text-navy shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="leading-relaxed">
                    Contact{" "}
                    <a
                      href={`mailto:${AUTH_MESSAGES.subscribeContactEmail}`}
                      className="font-mono font-semibold text-navy underline underline-offset-2"
                    >
                      {AUTH_MESSAGES.subscribeContactEmail}
                    </a>{" "}
                    to subscribe and get the code.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="access-code-input"
                    className="block text-xs font-semibold uppercase tracking-wider text-ink mb-1.5"
                  >
                    Enter 6-digit access code
                  </label>
                  <input
                    id="access-code-input"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    autoComplete="one-time-code"
                    value={codeInput}
                    onChange={(e) =>
                      setCodeInput(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    placeholder="000000"
                    className="w-full px-4 py-3 font-mono text-2xl tracking-[0.45em] text-center bg-paper/60 border border-rule-strong rounded-sm text-ink placeholder:text-ink-subtle/40 focus:bg-surface focus:border-navy transition-colors"
                  />
                </div>

                {codeError && (
                  <p
                    role="alert"
                    className="text-xs font-medium text-crimson bg-crimson-bg border border-crimson-border rounded-sm px-3.5 py-2.5 leading-relaxed"
                  >
                    {codeError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={codeSubmitting || !supabaseReady}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-navy hover:bg-navy-hover disabled:opacity-55 disabled:cursor-not-allowed rounded-sm transition-colors"
                >
                  {codeSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Verifying Access Code…
                    </>
                  ) : (
                    <>
                      <KeyRound className="w-4 h-4" />
                      Unlock Investigation Desk
                    </>
                  )}
                </button>
              </form>
            )}

            {/* Admin Panel (One-Time Setup OR Locked Login) */}
            {activeTab === "admin" && (
              <div className="p-6 sm:p-7 space-y-5">
                {checkingAdmin ? (
                  <div className="py-8 flex items-center justify-center gap-2 text-xs font-mono text-ink-muted">
                    <Loader2 className="w-4 h-4 animate-spin text-navy" />
                    Checking Admin lock status…
                  </div>
                ) : adminLoadError ? (
                  <div className="space-y-3">
                    <div
                      role="alert"
                      className="text-xs text-crimson bg-crimson-bg border border-crimson-border rounded-sm px-3.5 py-3 leading-relaxed"
                    >
                      <strong className="block mb-1">
                        Could not query Supabase table <code>admin_account</code>.
                      </strong>
                      {adminLoadError}
                    </div>
                    <p className="text-[11px] text-ink-muted">
                      Ensure you have executed{" "}
                      <code className="font-mono">supabase/schema.sql</code> in your Supabase SQL Editor.
                    </p>
                  </div>
                ) : !adminExists ? (
                  /* ONE-TIME ADMIN SETUP (shown ONLY when admin_account is empty) */
                  <form onSubmit={handleAdminSetup} className="space-y-4">
                    <div>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider font-semibold bg-amberwarn-bg text-amberwarn border border-amberwarn-border rounded-sm mb-2">
                        One-Time Setup · Owner Only
                      </span>
                      <h3 className="font-serif text-xl font-semibold text-ink">
                        Register Administrator Account
                      </h3>
                      <p className="mt-1 text-xs text-ink-muted leading-relaxed">
                        Create the single permanent Admin account for {BRAND.name}. The password is salted and hashed with <code className="font-mono">SHA-256</code> before storage. Once registered, further setup and password changes are permanently disabled.
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="setup-admin-name"
                        className="block text-xs font-semibold uppercase tracking-wider text-ink mb-1.5"
                      >
                        Admin Name
                      </label>
                      <input
                        id="setup-admin-name"
                        type="text"
                        required
                        value={adminName}
                        onChange={(e) => setAdminName(e.target.value)}
                        placeholder="e.g., Editor-in-Chief"
                        className="w-full px-3.5 py-2.5 text-sm bg-paper/50 border border-rule-strong rounded-sm text-ink focus:bg-surface focus:border-navy"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="setup-admin-password"
                        className="block text-xs font-semibold uppercase tracking-wider text-ink mb-1.5"
                      >
                        Password
                      </label>
                      <input
                        id="setup-admin-password"
                        type="password"
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        placeholder="Minimum 8 characters"
                        className="w-full px-3.5 py-2.5 text-sm bg-paper/50 border border-rule-strong rounded-sm text-ink focus:bg-surface focus:border-navy"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="setup-admin-confirm"
                        className="block text-xs font-semibold uppercase tracking-wider text-ink mb-1.5"
                      >
                        Confirm Password
                      </label>
                      <input
                        id="setup-admin-confirm"
                        type="password"
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="w-full px-3.5 py-2.5 text-sm bg-paper/50 border border-rule-strong rounded-sm text-ink focus:bg-surface focus:border-navy"
                      />
                    </div>

                    {adminError && (
                      <p
                        role="alert"
                        className="text-xs font-medium text-crimson bg-crimson-bg border border-crimson-border rounded-sm px-3.5 py-2.5"
                      >
                        {adminError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={adminSubmitting || !supabaseReady}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-navy hover:bg-navy-hover disabled:opacity-55 disabled:cursor-not-allowed rounded-sm transition-colors"
                    >
                      {adminSubmitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Registering Admin…
                        </>
                      ) : (
                        <>
                          <Lock className="w-4 h-4" />
                          Complete One-Time Admin Setup
                        </>
                      )}
                    </button>
                  </form>
                ) : (
                  /* PERMANENT ADMIN LOGIN (shown forever after 1 row exists) */
                  <form onSubmit={handleAdminLogin} className="space-y-4">
                    <div>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider font-semibold bg-verified-bg text-verified border border-verified-border rounded-sm mb-2">
                        Owner Lock Active · Registration Closed
                      </span>
                      <h3 className="font-serif text-xl font-semibold text-ink">
                        Administrator Sign In
                      </h3>
                      <p className="mt-1 text-xs text-ink-muted leading-relaxed">
                        Sign in to manage API keys, quotas, failover settings, and subscriber 6-digit access codes.
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="login-admin-name"
                        className="block text-xs font-semibold uppercase tracking-wider text-ink mb-1.5"
                      >
                        Admin Name
                      </label>
                      <input
                        id="login-admin-name"
                        type="text"
                        required
                        autoComplete="username"
                        value={adminName}
                        onChange={(e) => setAdminName(e.target.value)}
                        placeholder="Enter Admin Name"
                        className="w-full px-3.5 py-2.5 text-sm bg-paper/50 border border-rule-strong rounded-sm text-ink focus:bg-surface focus:border-navy"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="login-admin-password"
                        className="block text-xs font-semibold uppercase tracking-wider text-ink mb-1.5"
                      >
                        Password
                      </label>
                      <input
                        id="login-admin-password"
                        type="password"
                        required
                        autoComplete="current-password"
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        placeholder="Enter password"
                        className="w-full px-3.5 py-2.5 text-sm bg-paper/50 border border-rule-strong rounded-sm text-ink focus:bg-surface focus:border-navy"
                      />
                    </div>

                    {adminError && (
                      <p
                        role="alert"
                        className="text-xs font-medium text-crimson bg-crimson-bg border border-crimson-border rounded-sm px-3.5 py-2.5"
                      >
                        {adminError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={adminSubmitting || !supabaseReady}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-navy hover:bg-navy-hover disabled:opacity-55 disabled:cursor-not-allowed rounded-sm transition-colors"
                    >
                      {adminSubmitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Verifying Credentials…
                        </>
                      ) : (
                        <>
                          <Lock className="w-4 h-4" />
                          Sign In as Admin
                        </>
                      )}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
