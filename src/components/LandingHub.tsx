import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  Database,
  Download,
  FileSearch,
  GitBranch,
  HardDrive,
  Lock,
  Network,
  Scale,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { BRAND } from "@/lib/constants";
import releaseManifest from "../../releases/release-manifest.json";

const PIPELINE_STEPS = [
  {
    num: "01",
    title: "Brief & Scope",
    detail: "Define target entities, Hindi/English transliteration variants, keywords, hop budget, and OFFICIAL_AUDIT_ONLY or COMPLETE_WEB track.",
    icon: Terminal,
  },
  {
    num: "02",
    title: "4-Layer Discovery Mesh",
    detail: "Multi-engine metasearch fan-out, public TLD wildcards, live outbound link-hopping spider, and deep pagination sweeping—no 10–20 site cap.",
    icon: Network,
  },
  {
    num: "03",
    title: "Dual-Track Collection",
    detail: "Track A hunts tenders, corrigendums, gazettes, CAG/audit PDFs, affidavits & court orders. Track B clusters micro-mentions & news mirrors.",
    icon: FileSearch,
  },
  {
    num: "04",
    title: "RAM Stream-Scan-Discard",
    detail: "PDFs stream into a bounded RAM buffer, get SHA-256 fingerprinted, metadata-checked & OCR'd (eng+hin), then raw bytes are evicted immediately.",
    icon: Cpu,
  },
  {
    num: "05",
    title: "Graph & Contradiction Engine",
    detail: "SimHash deduplication, tender-to-entity pivots, 2-hop/3-hop bridge detection, amendment diffing, and numeric claim-vs-record contradiction flags.",
    icon: GitBranch,
  },
  {
    num: "06",
    title: "Evidence Case Board",
    detail: "Interactive Tier 1–3 Evidence Ledger, Timeline Rail, Forensic X-Ray Inspector Drawer, portable .dnx archives, and optional final-board sync.",
    icon: Scale,
  },
];

const MATRIX_ROWS = [
  {
    feature: "Search & Discovery Engine",
    lite: "Frozen Tavily / Serper + Gemini 3 Flash flow (2–3 queries)",
    pro: "Local 4-Layer Discovery Mesh + outbound spider + pagination",
  },
  {
    feature: "PDF Forensics & OCR",
    lite: "Web snippet / raw text extraction",
    pro: "RAM stream-scan-discard, metadata anomalies, Tesseract OCR (eng+hin)",
  },
  {
    feature: "API Cost Ceiling",
    lite: "5 weekly tokens per 6-digit code (or BYOK)",
    pro: "100% local crawl/parse/OCR/graph; optional 1–2 bounded synthesis passes",
  },
  {
    feature: "Deduplication & Bridges",
    lite: "Canonical URL dedup + Pivot Trail pills",
    pro: "SimHash/fuzzy syndicate clustering + 2-hop/3-hop Bridge Detector",
  },
  {
    feature: "Vault & Portability",
    lite: "Browser localStorage + Markdown / CSV / Print PDF",
    pro: "Local SQLite WAL vault + SHA-256 verified .dnx case packages",
  },
  {
    feature: "Supabase Boundary",
    lite: "Auth, 6-digit codes, api_usage, Admin Case Board",
    pro: "Strictly optional manual sync of finalized Case Board summary only",
  },
];

const FAQS = [
  {
    q: "Does Desktop (Pro) send my crawled URLs or PDFs to any cloud server?",
    a: "No. Crawling, PDF streaming, OCR, metadata inspection, entity graphs, and X-Ray receipts stay strictly inside your local SQLite WAL vault. The optional Supabase sync exports only the sanitized, finalized Case Board summary after you explicitly preview and trigger it.",
  },
  {
    q: "Will a 500-PDF investigation fill up my 512 GB SSD?",
    a: "No. The Stream-Scan-Discard engine reads PDF bytes inside a bounded RAM buffer (default 35 MB cap tuned for 8 GB RAM laptops), stores a lightweight Forensic X-Ray Receipt (SHA-256, page count, excerpts, anomalies), and evicts raw bytes immediately. Binaries are pinned to disk only for Tier-1 hits or when you click Pin / Save PDF Locally.",
  },
  {
    q: "What happens if a government portal times out or shows a CAPTCHA?",
    a: "Per-domain circuit breakers isolate the slow or blocked domain so the rest of the investigation never crashes. Blocked domains land in the Block / CAPTCHA Queue where you can solve them once in a mini-window or skip the domain.",
  },
  {
    q: "Why are the installer download links marked Pending Release Build?",
    a: "The Decoder™ Nexus Desktop (Pro) ships strictly with verified SHA-256 checksums. Until a signed Windows installer is built and published, this manifest intentionally holds placeholder slots rather than fake links or unverified hashes.",
  },
];

export function LandingHub() {
  return (
    <div className="min-h-screen flex flex-col bg-paper text-ink">
      {/* Top Institutional Ribbon */}
      <header className="bg-surface border-b border-rule">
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

        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-wrap">
            <Link
              href="/"
              className="font-serif text-2xl sm:text-[28px] font-semibold tracking-tight text-ink"
            >
              {BRAND.name}
            </Link>
            <span
              title="Early-access release — features and search depth are actively being upgraded."
              className="inline-flex items-center px-2 py-0.5 text-[10px] font-mono font-semibold uppercase tracking-[0.14em] text-navy bg-navy-soft border border-rule-strong rounded-full"
            >
              BETA
            </span>
          </div>

          <nav className="flex flex-wrap items-center gap-4 text-xs font-medium text-ink-muted">
            <a href="#pipeline" className="hover:text-navy transition-colors">
              Architecture
            </a>
            <a href="#matrix" className="hover:text-navy transition-colors">
              Lite vs. Pro
            </a>
            <a href="#forensics" className="hover:text-navy transition-colors">
              Forensic Proof
            </a>
            <a href="#releases" className="hover:text-navy transition-colors">
              Releases
            </a>
            <Link
              href="/lite"
              className="px-3 py-1.5 border border-navy text-navy rounded-sm font-semibold hover:bg-navy hover:text-white transition-colors"
            >
              Open Web (Lite)
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* 1. HERO */}
        <section className="border-b border-rule bg-surface">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
            <div className="max-w-3xl space-y-6">
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-navy font-semibold">
                {BRAND.tagline} · Canonical Hub: thedecodernexus.vercel.app
              </p>
              <h1 className="font-serif text-4xl sm:text-5xl lg:text-[54px] leading-[1.08] font-semibold text-ink tracking-tight">
                Local-First Investigative Intelligence. Audit-Grade Evidence Trails.
              </h1>
              <p className="text-base sm:text-lg leading-relaxed text-ink-muted">
                Built for serious public-record journalists, researchers, and auditors.{" "}
                <strong className="text-ink">The Decoder™ Nexus</strong> pairs a zero-bloat{" "}
                <strong className="text-ink">Desktop (Pro)</strong> forensic engine (Tauri + Python + SQLite WAL + Tesseract OCR) with our frozen{" "}
                <strong className="text-ink">Web (Lite)</strong> browser desk—keeping raw PDFs, graphs, and dossiers under your absolute control.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <a
                  href="#releases"
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-navy hover:bg-navy-hover rounded-sm shadow-sm transition-colors"
                >
                  <Download className="w-4 h-4" />
                  Download Desktop (Pro)
                </a>
                <Link
                  href="/lite"
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-navy bg-paper border border-rule-strong hover:border-navy rounded-sm transition-colors"
                >
                  Continue on Web (Lite)
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
              <p className="text-xs font-mono text-ink-subtle">
                Windows 11 (x64) · Tuned for 8 GB RAM / Intel Core i5 · Near-Zero API Burn
              </p>
            </div>
          </div>
        </section>

        {/* 2. HOW REAL WORK HAPPENS */}
        <section id="pipeline" className="border-b border-rule py-14 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="max-w-2xl">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-navy font-semibold">
                End-to-End Architecture
              </p>
              <h2 className="mt-1 font-serif text-3xl font-semibold text-ink">
                How Real Investigative Work Happens
              </h2>
              <p className="mt-2 text-sm text-ink-muted">
                Every stage isolates failures behind per-domain circuit breakers and preserves verbatim provenance from seed query to final dossier.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {PIPELINE_STEPS.map((step) => {
                const Icon = step.icon;
                return (
                  <article
                    key={step.num}
                    className="bg-surface border border-rule rounded-sm p-5 shadow-card space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-navy bg-navy-soft px-2 py-0.5 rounded-sm border border-rule-strong">
                        {step.num}
                      </span>
                      <Icon className="w-4 h-4 text-navy" aria-hidden="true" />
                    </div>
                    <h3 className="font-serif text-xl font-semibold text-ink">
                      {step.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-ink-muted">
                      {step.detail}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 3. WEB (LITE) VS DESKTOP (PRO) MATRIX */}
        <section id="matrix" className="border-b border-rule bg-surface py-14 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-navy font-semibold">
                Hybrid Tier Comparison
              </p>
              <h2 className="mt-1 font-serif text-3xl font-semibold text-ink">
                Web (Lite) vs. Desktop (Pro)
              </h2>
            </div>

            <div className="overflow-x-auto border border-rule rounded-sm shadow-card">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-paper border-b border-rule text-[11px] font-mono uppercase tracking-wider text-ink-muted">
                    <th className="px-5 py-3 font-semibold">Capability</th>
                    <th className="px-5 py-3 font-semibold">Web (Lite) — Frozen Core</th>
                    <th className="px-5 py-3 font-semibold text-navy">Desktop (Pro) — Local Engine</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule bg-surface">
                  {MATRIX_ROWS.map((row) => (
                    <tr key={row.feature} className="hover:bg-paper/40">
                      <td className="px-5 py-3.5 font-semibold text-ink whitespace-nowrap">
                        {row.feature}
                      </td>
                      <td className="px-5 py-3.5 text-ink-muted text-xs sm:text-[13px]">
                        {row.lite}
                      </td>
                      <td className="px-5 py-3.5 text-ink text-xs sm:text-[13px] font-medium bg-navy-tint/30">
                        {row.pro}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* 4. GOVERNMENT AUDIT-TRAIL & FORENSIC PROOF */}
        <section id="forensics" className="border-b border-rule py-14 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-5 space-y-3">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-navy font-semibold">
                Evidentiary Rigor
              </p>
              <h2 className="font-serif text-3xl font-semibold text-ink">
                Government Audit-Trail &amp; Forensic Proof
              </h2>
              <p className="text-sm leading-relaxed text-ink-muted">
                No fabricated citations, no silent drops. Every analyzed document—including filtered or evicted PDFs—leaves an immutable Forensic X-Ray Receipt in your local vault so you can verify why it passed or failed.
              </p>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                {
                  badge: "TIER 1 — PRIMARY",
                  cls: "bg-verified-bg text-verified border-verified-border",
                  title: "Official & Court Records",
                  body: "Government orders, tenders, corrigendums, gazettes, affidavits, and primary PDFs pinned locally with SHA-256 checksums.",
                },
                {
                  badge: "TIER 2 — CORROBORATED",
                  cls: "bg-navy-soft text-navy border-rule-strong",
                  title: "Clustered Secondary Proof",
                  body: "SimHash/fuzzy clustering prevents mirrored wire copies from masquerading as independent confirmations.",
                },
                {
                  badge: "METADATA FORENSICS",
                  cls: "bg-amberwarn-bg text-amberwarn border-amberwarn-border",
                  title: "PDF Anomaly & Wayback Diffs",
                  body: "Flags ModDate preceding CreationDate, post-processing editors, corrigendum clause deltas, and Wayback CDX snapshots.",
                },
                {
                  badge: "ZERO-BLOAT HYGIENE",
                  cls: "bg-paper text-ink border-rule-strong",
                  title: "RAM Stream-Scan-Discard",
                  body: "Raw PDF bytes are evicted immediately after receipt extraction unless Tier-1 or explicitly pinned by the investigator.",
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="bg-surface border border-rule rounded-sm p-5 shadow-card space-y-2.5"
                >
                  <span
                    className={`inline-block font-mono text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 border rounded-sm ${item.cls}`}
                  >
                    {item.badge}
                  </span>
                  <h3 className="font-serif text-lg font-semibold text-ink">
                    {item.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-ink-muted">
                    {item.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5. STORAGE & PRIVACY GUARANTEE */}
        <section className="border-b border-rule bg-surface py-14 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="space-y-2">
              <HardDrive className="w-5 h-5 text-navy" />
              <h3 className="font-serif text-xl font-semibold text-ink">
                Local SQLite WAL Vault
              </h3>
              <p className="text-xs leading-relaxed text-ink-muted">
                Cases, crawl frontiers, X-Ray receipts, entity graphs, timelines, and contradiction flags stay on your SSD—fast, crash-safe, and offline-readable.
              </p>
            </div>
            <div className="space-y-2">
              <Database className="w-5 h-5 text-verified" />
              <h3 className="font-serif text-xl font-semibold text-ink">
                Portable .dnx Archives
              </h3>
              <p className="text-xs leading-relaxed text-ink-muted">
                One-click export packages any case with its manifest and SHA-256 checksums for external SSD backup, air-gapped transfer, or peer verification.
              </p>
            </div>
            <div className="space-y-2">
              <Lock className="w-5 h-5 text-navy" />
              <h3 className="font-serif text-xl font-semibold text-ink">
                Strict Supabase Boundary
              </h3>
              <p className="text-xs leading-relaxed text-ink-muted">
                Manual sync uploads <strong>only</strong> the sanitized, finalized Case Board summary. Raw crawl logs, URL frontiers, and filtered scans never leave your machine.
              </p>
            </div>
          </div>
        </section>

        {/* 6. RELEASES, CHECKSUMS & FAQ */}
        <section id="releases" className="py-14 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="bg-surface border border-rule rounded-sm shadow-card overflow-hidden">
              <div className="px-6 py-4 border-b border-rule bg-paper/60 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-navy font-semibold">
                    Releases, Checksums &amp; Verification
                  </p>
                  <h2 className="font-serif text-2xl font-semibold text-ink">
                    {releaseManifest.product} — v{releaseManifest.latestVersion}
                  </h2>
                </div>
                <span className="font-mono text-[11px] px-2.5 py-1 bg-amberwarn-bg text-amberwarn border border-amberwarn-border rounded-sm font-semibold">
                  {releaseManifest.status.replaceAll("_", " ")}
                </span>
              </div>

              <div className="p-6 space-y-5">
                <p className="text-xs text-ink-muted leading-relaxed">
                  {releaseManifest.notes} Signing state:{" "}
                  <code className="font-mono text-ink">{releaseManifest.signingStatus}</code>.
                </p>

                <div className="overflow-x-auto border border-rule rounded-sm">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-paper border-b border-rule font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                        <th className="px-4 py-2.5">Artifact</th>
                        <th className="px-4 py-2.5">Platform</th>
                        <th className="px-4 py-2.5">SHA-256 Checksum</th>
                        <th className="px-4 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule">
                      {releaseManifest.artifacts.map((art) => (
                        <tr key={art.filename}>
                          <td className="px-4 py-3 font-mono text-ink">{art.filename}</td>
                          <td className="px-4 py-3 text-ink-muted">{art.platform}</td>
                          <td className="px-4 py-3 font-mono text-ink-subtle">
                            {art.sha256 ?? "PENDING_BUILD (no fabricated hash)"}
                          </td>
                          <td className="px-4 py-3 font-mono text-amberwarn">
                            {art.status}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-2">
                  <div className="bg-paper border border-rule rounded-sm p-4 space-y-1.5">
                    <p className="font-mono text-[10px] uppercase tracking-wider font-semibold text-navy">
                      System Requirements
                    </p>
                    <p className="text-ink">{releaseManifest.requirements.os}</p>
                    <p className="text-ink-muted">
                      Min RAM: {releaseManifest.requirements.ramMinGb} GB · Free Disk:{" "}
                      {releaseManifest.requirements.storageFreeGb} GB
                    </p>
                  </div>
                  <div className="bg-paper border border-rule rounded-sm p-4 space-y-1.5">
                    <p className="font-mono text-[10px] uppercase tracking-wider font-semibold text-navy">
                      Changelog
                    </p>
                    {releaseManifest.changelog.map((c) => (
                      <p key={c.version} className="text-ink-muted">
                        <strong className="font-mono text-ink">v{c.version}</strong> ({c.date}):{" "}
                        {c.summary}
                      </p>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* FAQ */}
            <div className="space-y-4">
              <h2 className="font-serif text-2xl font-semibold text-ink">
                Frequently Asked Questions
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {FAQS.map((item) => (
                  <div
                    key={item.q}
                    className="bg-surface border border-rule rounded-sm p-5 shadow-card space-y-2"
                  >
                    <h3 className="text-sm font-semibold text-ink flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-verified shrink-0 mt-0.5" />
                      <span>{item.q}</span>
                    </h3>
                    <p className="text-xs leading-relaxed text-ink-muted pl-6">
                      {item.a}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-rule bg-surface">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-ink-muted">
          <p className="font-serif italic text-ink">{BRAND.tagline}</p>
          <p className="font-medium text-ink text-center">{BRAND.copyright}</p>
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-3.5 h-3.5 text-verified" />
            <span className="small-caps-ribbon text-[11px] font-semibold text-ink-muted">
              {BRAND.poweredBy}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
