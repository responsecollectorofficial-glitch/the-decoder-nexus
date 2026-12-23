import { useEffect, useState } from "react";
import {
  Activity,
  GitBranch,
  KeyRound,
  LogOut,
  Play,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import {
  checkWorkerHealth,
  createCase,
  fetchBlockQueue,
  fetchCaseReceipts,
  fetchCaseStats,
  triggerFollowOn,
  verifyProAccessKey,
} from "./api";
import { CaptchaQueueModal } from "./components/CaptchaQueueModal";
import { ProAccessGate } from "./components/ProAccessGate";
import { VaultExportPanel } from "./components/VaultExportPanel";
import { XRayDrawer } from "./components/XRayDrawer";
import type { BlockItem, CaseStats, EvidenceTier, XRayReceipt } from "./types";

const PRO_AUTH_STORAGE_KEY = "decoder_nexus_pro_auth_v1";

interface ProAuthSession {
  key: string;
  label: string;
  keyPreview: string;
  verifiedAt: string;
}

function loadStoredProSession(): ProAuthSession | null {
  try {
    const raw = window.localStorage.getItem(PRO_AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ProAuthSession>;
    if (!parsed || typeof parsed.key !== "string" || parsed.key.trim().length < 8) {
      return null;
    }
    return {
      key: parsed.key.trim().toUpperCase(),
      label: typeof parsed.label === "string" ? parsed.label : "Authorized Pro Desk",
      keyPreview:
        typeof parsed.keyPreview === "string" ? parsed.keyPreview : "DNX-PRO-••••",
      verifiedAt:
        typeof parsed.verifiedAt === "string"
          ? parsed.verifiedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function saveStoredProSession(session: ProAuthSession): void {
  try {
    window.localStorage.setItem(PRO_AUTH_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota errors
  }
}

function clearStoredProSession(): void {
  try {
    window.localStorage.removeItem(PRO_AUTH_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

const TIER_FILTERS: Array<{ id: "ALL" | EvidenceTier; label: string }> = [
  { id: "ALL", label: "All Receipts" },
  { id: "TIER_1_PRIMARY", label: "Tier 1 — Primary" },
  { id: "TIER_2_CORROBORATED", label: "Tier 2 — Corroborated" },
  { id: "TIER_3_UNVERIFIED", label: "Tier 3 — Unverified" },
  { id: "FILTERED_REVIEWED", label: "Filtered / Reviewed" },
];

export function App() {
  const [proSession, setProSession] = useState<ProAuthSession | null>(() =>
    loadStoredProSession()
  );
  const [authChecking, setAuthChecking] = useState<boolean>(() =>
    Boolean(loadStoredProSession())
  );
  const [lockNotice, setLockNotice] = useState<string | null>(null);

  const [workerOnline, setWorkerOnline] = useState(false);
  const [vaultPath, setVaultPath] = useState("nexus_vault.sqlite");
  const [caseId, setCaseId] = useState("case-seed-001");
  const [title, setTitle] = useState("");
  const [entities, setEntities] = useState("");
  const [keywords, setKeywords] = useState("tender, sanction, gazette, audit, affidavit");
  const [scope, setScope] = useState<"OFFICIAL_AUDIT_ONLY" | "COMPLETE_WEB">("COMPLETE_WEB");
  const [tierFilter, setTierFilter] = useState<"ALL" | EvidenceTier>("ALL");

  const [stats, setStats] = useState<CaseStats>({
    urls_frontier: 0,
    receipts_total: 0,
    pdfs_evicted: 0,
    pdfs_pinned: 0,
    tier_1: 0,
    tier_2: 0,
    tier_3: 0,
    filtered: 0,
    entities: 0,
    edges: 0,
    contradictions: 0,
    follow_on_jobs: 0,
    blocked_pending: 0,
  });
  const [receipts, setReceipts] = useState<XRayReceipt[]>([]);
  const [blocks, setBlocks] = useState<BlockItem[]>([]);
  const [selectedReceipt, setSelectedReceipt] = useState<XRayReceipt | null>(null);
  const [captchaOpen, setCaptchaOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const stored = loadStoredProSession();
    if (!stored) {
      setAuthChecking(false);
      return () => {
        active = false;
      };
    }

    setAuthChecking(true);
    void verifyProAccessKey(stored.key).then((res) => {
      if (!active) return;
      if (res.ok) {
        const refreshed: ProAuthSession = {
          ...stored,
          label: res.label || stored.label,
          keyPreview: res.key_preview || stored.keyPreview,
          verifiedAt: new Date().toISOString(),
        };
        saveStoredProSession(refreshed);
        setProSession(refreshed);
        setLockNotice(null);
      } else {
        clearStoredProSession();
        setProSession(null);
        setLockNotice(
          res.status === "revoked"
            ? res.message || "Your Pro Access Key was revoked by the admin."
            : res.status === "invalid"
              ? res.message || "Your Pro Access Key is invalid or was deleted."
              : res.message || "Unable to verify Pro Access Key on launch. Please re-enter your key."
        );
      }
      setAuthChecking(false);
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!proSession) return;
    void checkWorkerHealth().then((h) => {
      setWorkerOnline(Boolean(h.ok));
      if (h.vault_path) setVaultPath(h.vault_path);
    });
  }, [proSession]);

  const handleVerifiedSession = (session: ProAuthSession) => {
    saveStoredProSession(session);
    setLockNotice(null);
    setProSession(session);
  };

  const handleLockPro = () => {
    clearStoredProSession();
    setProSession(null);
    setLockNotice(null);
  };

  const refreshCase = async (id: string) => {
    if (!workerOnline) return;
    const [st, rc, bl] = await Promise.all([
      fetchCaseStats(id),
      fetchCaseReceipts(id),
      fetchBlockQueue(id),
    ]);
    setStats(st);
    setReceipts(rc);
    setBlocks(bl);
  };

  const handlePlanCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workerOnline) {
      setNotice("Python worker offline. Start it via: nexus-worker serve --db nexus_vault.sqlite");
      return;
    }
    const id = caseId.trim() || `case-${Date.now()}`;
    const res = await createCase({
      case_id: id,
      title: title.trim() || "Untitled Investigation",
      brief: "",
      target_entities: entities.split(",").map((s) => s.trim()).filter(Boolean),
      keywords: keywords.split(",").map((s) => s.trim()).filter(Boolean),
      aliases: [],
      scope_mode: scope,
    });
    if (res.ok) {
      setNotice(`Case planned (${res.planned_queries?.length ?? 0} multi-layer queries generated).`);
      await refreshCase(id);
    } else {
      setNotice(`Error: ${res.error}`);
    }
  };

  const visibleReceipts =
    tierFilter === "ALL" ? receipts : receipts.filter((r) => r.tier === tierFilter);

  if (authChecking) {
    return (
      <div className="min-h-screen bg-paper text-ink flex items-center justify-center p-6">
        <div className="bg-surface border border-rule-strong rounded-sm px-6 py-5 text-center space-y-1.5">
          <p className="font-serif text-lg font-semibold text-ink">
            Verifying Desktop (Pro) Access Key…
          </p>
          <p className="font-mono text-xs text-ink-muted">
            Checking online key status before unlocking workspace.
          </p>
        </div>
      </div>
    );
  }

  if (!proSession) {
    return (
      <ProAccessGate
        onVerified={handleVerifiedSession}
        lockNotice={lockNotice}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-paper text-ink">
      {/* Masthead */}
      <header className="bg-surface border-b border-rule px-6 py-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="font-serif text-2xl font-semibold text-ink">
              The Decoder™ Nexus
            </h1>
            <span className="font-mono text-[10px] font-semibold uppercase tracking-widest px-2 py-0.5 rounded-full bg-navy-soft text-navy border border-rule-strong">
              DESKTOP PRO
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-mono bg-paper border border-rule rounded-sm text-ink-muted">
              <KeyRound className="w-3 h-3 text-navy" />
              {proSession.keyPreview}
            </span>
            <button
              type="button"
              onClick={handleLockPro}
              title="Lock Desktop (Pro) and clear cached key"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-ink-muted bg-surface border border-rule rounded-sm hover:border-navy hover:text-navy"
            >
              <LogOut className="w-3.5 h-3.5" />
              Lock
            </button>
            <button
              type="button"
              onClick={() => setCaptchaOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-amberwarn-border bg-amberwarn-bg text-amberwarn rounded-sm"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              Block Queue ({stats.blocked_pending})
            </button>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono border rounded-sm ${
                workerOnline
                  ? "bg-verified-bg text-verified border-verified-border"
                  : "bg-crimson-bg text-crimson border-crimson-border"
              }`}
            >
              {workerOnline ? <ShieldCheck className="w-3.5 h-3.5" /> : <Terminal className="w-3.5 h-3.5" />}
              {workerOnline ? "Worker Online (127.0.0.1)" : "Worker Offline"}
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-6 space-y-6">
        {/* Live Telemetry Bar */}
        <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
          {[
            ["URLs Swept", stats.urls_frontier],
            ["PDFs RAM-Evicted", stats.pdfs_evicted],
            ["Pinned Locally", stats.pdfs_pinned],
            ["Tier-1 Primary", stats.tier_1],
            ["Graph Edges", stats.edges],
            ["Contradictions", stats.contradictions],
          ].map(([label, val]) => (
            <div key={String(label)} className="bg-surface border border-rule rounded-sm p-3">
              <span className="block font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                {label}
              </span>
              <span className="font-mono text-xl font-semibold text-ink">{val}</span>
            </div>
          ))}
        </section>

        {/* Intake Form */}
        <form onSubmit={handlePlanCase} className="bg-surface border border-rule rounded-sm p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif text-xl font-semibold text-ink flex items-center gap-2">
              <Activity className="w-4 h-4 text-navy" />
              Investigation Intake &amp; Scope Planner
            </h2>
            <div className="inline-flex border border-rule-strong rounded-sm overflow-hidden text-xs font-mono">
              {(["OFFICIAL_AUDIT_ONLY", "COMPLETE_WEB"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setScope(m)}
                  className={`px-3 py-1.5 font-semibold ${
                    scope === m ? "bg-navy text-white" : "bg-paper text-ink-muted"
                  }`}
                >
                  {m === "OFFICIAL_AUDIT_ONLY" ? "Track A Only" : "Complete Web (A+B)"}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Case Title (e.g., District Road Tender Audit)"
              className="px-3 py-2 text-sm bg-paper/50 border border-rule-strong rounded-sm"
            />
            <input
              value={entities}
              onChange={(e) => setEntities(e.target.value)}
              placeholder="Target Entities (comma-separated)"
              className="px-3 py-2 text-sm bg-paper/50 border border-rule-strong rounded-sm"
            />
            <input
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              placeholder="Keywords (tender, sanction, gazette...)"
              className="px-3 py-2 text-sm bg-paper/50 border border-rule-strong rounded-sm"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-mono text-ink-muted">
              Case ID: <strong className="text-ink">{caseId}</strong>
            </p>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-navy hover:bg-navy-hover rounded-sm"
            >
              <Play className="w-3.5 h-3.5" />
              Generate 4-Layer Discovery Plan
            </button>
          </div>
          {notice && <p className="text-xs font-mono text-navy">{notice}</p>}
        </form>

        {/* Evidence Ledger */}
        <section className="bg-surface border border-rule rounded-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-rule bg-paper/60 flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-serif text-lg font-semibold text-ink flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-navy" />
              Interactive Evidence Ledger
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {TIER_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTierFilter(f.id)}
                  className={`px-2.5 py-1 text-[11px] font-mono rounded-sm border ${
                    tierFilter === f.id
                      ? "bg-navy text-white border-navy"
                      : "bg-surface text-ink-muted border-rule"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-rule">
            {visibleReceipts.length === 0 ? (
              <p className="p-8 text-center text-xs text-ink-muted">
                No X-Ray receipts loaded yet. Start the local Python worker (`nexus-worker serve`) and run a case plan.
              </p>
            ) : (
              visibleReceipts.map((r) => (
                <button
                  key={r.receipt_id}
                  type="button"
                  onClick={() => setSelectedReceipt(r)}
                  className="w-full text-left px-5 py-3.5 hover:bg-paper/60 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink truncate">
                      {r.metadata.Title || r.url}
                    </p>
                    <p className="font-mono text-[11px] text-ink-subtle truncate">
                      {r.domain} · {r.tier} · {r.sha256.slice(0, 10)} ·{" "}
                      {r.raw_bytes_evicted ? "RAM-Evicted" : "Pinned"}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-navy shrink-0">
                    {r.total_score}
                  </span>
                </button>
              ))
            )}
          </div>
        </section>

        {/* Vault & Export Panel */}
        <VaultExportPanel
          caseId={caseId}
          vaultPath={vaultPath}
          workerOnline={workerOnline}
        />
      </main>

      <XRayDrawer
        receipt={selectedReceipt}
        onClose={() => setSelectedReceipt(null)}
        onFollowOn={(r) => {
          void triggerFollowOn(caseId, "receipt_refetch", r.receipt_id, "Triggered from X-Ray Drawer");
          setNotice(`Follow-On job queued for ${r.receipt_id}.`);
        }}
      />

      <CaptchaQueueModal
        open={captchaOpen}
        items={blocks}
        onClose={() => setCaptchaOpen(false)}
        onResolve={() => setCaptchaOpen(false)}
        onSkip={() => setCaptchaOpen(false)}
      />
    </div>
  );
}
