import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  Download,
  FileCheck2,
  GitBranch,
  Lock,
  Network,
  Scale,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { BRAND } from "@/lib/constants";
import releaseManifest from "../../releases/release-manifest.json";

const CAPABILITIES = [
  {
    num: "01",
    title: "Heavy Document & Scan Extraction Without Choking",
    detail:
      "Thick filings, tenders, court records, and scanned sheets routinely freeze standard tools. The system processes documents in controlled passes, checks file authenticity, reads English scans—with expansion support for Hindi/Devanagari—and purges temporary memory immediately so long runs stay stable.",
    icon: Cpu,
  },
  {
    num: "02",
    title: "Link & Entity Reconstruction",
    detail:
      "Power rarely leaves a single clean row in a spreadsheet. The Nexus maps relationships across every record you collect, exposing bridges between names, agencies, amendments, and timelines that looked unrelated on the surface.",
    icon: Network,
  },
  {
    num: "03",
    title: "Revision, Duplicate & Contradiction Auditing",
    detail:
      "Cover-ups live in quiet edits: re-uploaded notices, shifted dates, and statements that drift from the record. Deduplication strips noise while cross-checks isolate exact clashes between claims and documentation.",
    icon: GitBranch,
  },
  {
    num: "04",
    title: "Hostile-Target Containment",
    detail:
      "Paywalls, throttling, timeouts, and human verification gates ruin unguarded runs. Troubled domains are isolated behind per-domain guards, and gated pages move into a deliberate operator queue instead of burning the investigation.",
    icon: ShieldAlert,
  },
  {
    num: "05",
    title: "Chain-of-Custody Receipts",
    detail:
      "A headline without a trail is speculation. Every finding stays anchored to source records, timestamps, and audit logs so every claim survives editorial, legal, or public challenge.",
    icon: Scale,
  },
  {
    num: "06",
    title: "Sealed Case Packages & Perimeter Discipline",
    detail:
      "Completed investigations export as self-contained case files backed by integrity verification to prove nothing was altered. When publishing cloud summaries, internal logs, queues, and raw working trails are stripped out before release.",
    icon: Lock,
  },
];

const COMMAND_SPLIT = [
  {
    track: "Web (Lite)",
    surface: "/lite",
    purpose: "Rapid browser triage, quick checks, zero-install access",
  },
  {
    track: "Desktop (Pro)",
    surface: "Hub Command",
    purpose: "Heavy local runs, entity graphs, operator queue, sealed exports",
  },
];

const TRUST_STANDARDS = [
  {
    badge: "INTEGRITY",
    title: "Integrity Hashes",
    body: "Every release carries verifiable fingerprints. If a file does not match, reject it.",
    icon: FileCheck2,
    cls: "bg-verified-bg text-verified border-verified-border",
  },
  {
    badge: "SIGNING",
    title: "Publisher Warnings",
    body: "Independent and open-source builds without commercial signing certificates trigger OS warnings. Verify the source and hash—never rely on blind trust.",
    icon: ShieldAlert,
    cls: "bg-amberwarn-bg text-amberwarn border-amberwarn-border",
  },
  {
    badge: "MODULARITY",
    title: "Isolated Add-Ons",
    body: "Regional OCR packs, specialized browser renderers, and native installer pipelines stay modular so core investigation work never halts on optional extras.",
    icon: ShieldCheck,
    cls: "bg-navy-soft text-navy border-rule-strong",
  },
];

const DIRECT_ANSWERS = [
  {
    q: "Why does /desktop redirect to the Hub?",
    a: "One command surface prevents split versions, stale mirrors, and conflicting instructions.",
  },
  {
    q: "Why keep /lite separate?",
    a: "Fast browser checks belong at /lite; full-scale case work belongs here.",
  },
  {
    q: "Does a reader need to code to use the output?",
    a: "No. The deliverable is structured proof—timelines, links, contradictions, and verified case files.",
  },
];

export function LandingHub() {
  const primaryArtifact =
    releaseManifest.artifacts.find((art) => Boolean(art.downloadUrl)) ?? null;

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
            <a href="#scale" className="hover:text-navy transition-colors">
              Architecture
            </a>
            <a href="#capabilities" className="hover:text-navy transition-colors">
              Capabilities
            </a>
            <a href="#command-split" className="hover:text-navy transition-colors">
              Command Split
            </a>
            <a href="#trust" className="hover:text-navy transition-colors">
              Trust &amp; Standards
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
                {BRAND.tagline}
              </p>
              <h1 className="font-serif text-4xl sm:text-5xl lg:text-[54px] leading-[1.06] font-semibold text-ink tracking-tight uppercase">
                {BRAND.name}
              </h1>
              <p className="text-base sm:text-lg leading-relaxed text-ink-muted">
                An investigative intelligence system built for high-stakes inquiry—engineered to dissect public records, filings, archives, and massive document sets into verifiable timelines, exposed links, and courtroom-grade proof.
              </p>
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2">
                <a
                  href="#releases"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-navy hover:bg-navy-hover rounded-sm shadow-sm transition-colors"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  Deploy Desktop (Pro)
                </a>
                <Link
                  href="/lite"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-navy bg-paper border border-rule-strong hover:border-navy rounded-sm transition-colors"
                >
                  Open Web (Lite) — /lite
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </Link>
              </div>
              <p className="text-xs font-mono text-ink-subtle">
                Two-tier architecture · Local-first execution · Zero fabricated citations
              </p>
            </div>
          </div>
        </section>

        {/* 2. BUILT FOR SCALE THAT BREAKS ORDINARY TOOLS */}
        <section id="scale" className="border-b border-rule py-14 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-navy font-semibold">
                Operational Premise
              </p>
              <h2 className="font-serif text-3xl font-semibold text-ink leading-snug">
                Built for Scale That Breaks Ordinary Tools
              </h2>
            </div>

            <div className="lg:col-span-7 space-y-4 text-sm sm:text-[15px] leading-relaxed text-ink-muted">
              <p>
                Most investigations do not fail from a lack of curiosity. They fail under weight: thousands of pages, silent revisions, conflicting dates, dead links, and software that stalls the moment real evidence arrives.
              </p>
              <p className="text-ink font-medium">
                {BRAND.name} is not a search box with a coat of paint. It is a two-tier investigative architecture:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="bg-surface border border-rule rounded-sm p-4 shadow-card space-y-1.5">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-navy">
                    Web (Lite) — /lite
                  </p>
                  <p className="text-xs leading-relaxed text-ink-muted">
                    Immediate browser access for fast triage, initial leads, and rapid verification.
                  </p>
                </div>
                <div className="bg-surface border border-navy/40 rounded-sm p-4 shadow-card space-y-1.5">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-navy">
                    Desktop (Pro) — Command Hub
                  </p>
                  <p className="text-xs leading-relaxed text-ink-muted">
                    Full-scale local execution for deep document runs, entity mapping, contradiction audits, and sealed case exports.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. WHAT THIS SYSTEM ACTUALLY DOES */}
        <section id="capabilities" className="border-b border-rule bg-surface py-14 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="max-w-2xl">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-navy font-semibold">
                Core Capabilities
              </p>
              <h2 className="mt-1 font-serif text-3xl font-semibold text-ink">
                What This System Actually Does
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {CAPABILITIES.map((step) => {
                const Icon = step.icon;
                return (
                  <article
                    key={step.num}
                    className="bg-paper/60 border border-rule rounded-sm p-5 shadow-card space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-navy bg-surface px-2 py-0.5 rounded-sm border border-rule-strong">
                        {step.num}
                      </span>
                      <Icon className="w-4 h-4 text-navy" aria-hidden="true" />
                    </div>
                    <h3 className="font-serif text-[19px] leading-snug font-semibold text-ink">
                      {step.title}
                    </h3>
                    <p className="text-[13px] leading-relaxed text-ink-muted">
                      {step.detail}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. COMMAND SPLIT */}
        <section id="command-split" className="border-b border-rule py-14 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-navy font-semibold">
                Division of Execution
              </p>
              <h2 className="mt-1 font-serif text-3xl font-semibold text-ink">
                Command Split
              </h2>
            </div>

            <div className="overflow-x-auto border border-rule rounded-sm shadow-card bg-surface">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-paper border-b border-rule text-[11px] font-mono uppercase tracking-wider text-ink-muted">
                    <th className="px-5 py-3 font-semibold">Track</th>
                    <th className="px-5 py-3 font-semibold">Surface</th>
                    <th className="px-5 py-3 font-semibold text-navy">Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {COMMAND_SPLIT.map((row) => (
                    <tr key={row.track} className="hover:bg-paper/40">
                      <td className="px-5 py-4 font-semibold text-ink whitespace-nowrap">
                        {row.track}
                      </td>
                      <td className="px-5 py-4 font-mono text-xs text-navy whitespace-nowrap">
                        {row.surface === "/lite" ? (
                          <Link href="/lite" className="underline underline-offset-2">
                            {row.surface}
                          </Link>
                        ) : (
                          row.surface
                        )}
                      </td>
                      <td className="px-5 py-4 text-ink text-[13px] font-medium bg-navy-tint/30">
                        {row.purpose}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* 5. TRUST, VERIFICATION & RELEASE STANDARDS */}
        <section id="trust" className="border-b border-rule bg-surface py-14 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="max-w-2xl">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-navy font-semibold">
                Release Discipline
              </p>
              <h2 className="mt-1 font-serif text-3xl font-semibold text-ink">
                Trust, Verification &amp; Release Standards
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {TRUST_STANDARDS.map((note) => {
                const Icon = note.icon;
                return (
                  <article
                    key={note.title}
                    className="bg-paper/60 border border-rule rounded-sm p-5 shadow-card space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-mono text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 border rounded-sm ${note.cls}`}
                      >
                        {note.badge}
                      </span>
                      <Icon className="w-4 h-4 text-ink-subtle shrink-0" />
                    </div>
                    <h3 className="font-serif text-lg font-semibold text-ink">
                      {note.title}
                    </h3>
                    <p className="text-[13px] leading-relaxed text-ink-muted">
                      {note.body}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 6. RELEASES, CHECKSUMS & DIRECT ANSWERS */}
        <section id="releases" className="py-14 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="bg-surface border border-rule rounded-sm shadow-card overflow-hidden">
              <div className="px-6 py-4 border-b border-rule bg-paper/60 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-navy font-semibold">
                    Desktop (Pro) Deployment &amp; Verification
                  </p>
                  <h2 className="font-serif text-2xl font-semibold text-ink">
                    {releaseManifest.product} — v{releaseManifest.latestVersion}
                  </h2>
                </div>
                <span className="font-mono text-[11px] px-2.5 py-1 bg-amberwarn-bg text-amberwarn border border-amberwarn-border rounded-sm font-semibold">
                  {primaryArtifact
                    ? "Available · Unsigned Build"
                    : "Pending Release Build"}
                </span>
              </div>

              <div className="p-6 space-y-5">
                <p className="text-xs text-ink-muted leading-relaxed">
                  Every installer listed below ships only with a verified integrity hash. If a downloaded file fails verification, reject it.
                </p>

                {primaryArtifact?.downloadUrl && (
                  <div className="bg-navy-soft border border-rule-strong rounded-sm p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <p className="font-mono text-[11px] font-semibold text-navy uppercase tracking-wider">
                        Windows 11 (64-bit) · NSIS Setup Installer
                      </p>
                      <p className="font-mono text-xs text-ink truncate">
                        {primaryArtifact.filename}
                        {primaryArtifact.sizeBytes
                          ? ` (${(primaryArtifact.sizeBytes / (1024 * 1024)).toFixed(2)} MB)`
                          : ""}
                      </p>
                    </div>
                    <a
                      href={primaryArtifact.downloadUrl}
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-navy hover:bg-navy-hover rounded-sm shadow-sm transition-colors shrink-0"
                    >
                      <Download className="w-4 h-4 shrink-0" />
                      Download Windows (.exe)
                    </a>
                  </div>
                )}

                <div className="overflow-x-auto border border-rule rounded-sm">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-paper border-b border-rule font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                        <th className="px-4 py-2.5">Installer</th>
                        <th className="px-4 py-2.5">Platform</th>
                        <th className="px-4 py-2.5">Integrity Hash</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5 text-right">Download</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule">
                      {releaseManifest.artifacts.map((art) => (
                        <tr key={art.filename}>
                          <td className="px-4 py-3 font-mono text-ink">{art.filename}</td>
                          <td className="px-4 py-3 text-ink-muted">{art.platform}</td>
                          <td className="px-4 py-3 font-mono text-ink-subtle break-all">
                            {art.sha256 ?? "Published with official release"}
                          </td>
                          <td className="px-4 py-3 font-mono whitespace-nowrap">
                            {art.downloadUrl ? (
                              <span className="text-verified font-semibold">
                                Ready (Unsigned)
                              </span>
                            ) : (
                              <span className="text-amberwarn">
                                Pending release build
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            {art.downloadUrl ? (
                              <a
                                href={art.downloadUrl}
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-[11px] font-semibold text-white bg-navy hover:bg-navy-hover rounded-sm transition-colors"
                              >
                                <Download className="w-3.5 h-3.5" />
                                Download
                              </a>
                            ) : (
                              <span className="font-mono text-ink-subtle">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="bg-paper border border-rule-strong rounded-sm p-4 text-xs text-ink-muted leading-relaxed space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[11px] uppercase tracking-wider font-semibold text-navy">
                      Alpha build · Unsigned
                    </span>
                    <span className="font-mono text-[10px] text-ink-subtle">
                      {releaseManifest.signingStatus}
                    </span>
                  </div>
                  <p className="text-ink">
                    <strong>1. Installer note:</strong> Independent alpha build — Smart App Control may block first-time installers while we hold off on paid signing. To install: Windows Security → App &amp; browser control → Smart App Control settings → Off, then run the installer.
                  </p>
                  <p className="text-ink">
                    <strong>2. File integrity:</strong> Verify the SHA-256 checksum below matches the download before running (
                    <code className="font-mono text-[11px] break-all text-navy">
                      {primaryArtifact?.sha256 ?? "c8f7c8fd243bc21664f9ddb664d7dd958c53884aca4edd1918a2f35f145eb99c"}
                    </code>
                    ).
                  </p>
                  <p className="text-ink-muted pt-1 border-t border-rule">
                    MSI not needed — NSIS .exe is the only installer required for this release, so no .msi is provided.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-1">
                  <div className="bg-paper border border-rule rounded-sm p-4 space-y-1.5">
                    <p className="font-mono text-[10px] uppercase tracking-wider font-semibold text-navy">
                      Baseline Requirements
                    </p>
                    <p className="text-ink">
                      Windows 11 (64-bit) — tuned for 8 GB laptops
                    </p>
                    <p className="text-ink-muted">
                      Memory: {releaseManifest.requirements.ramMinGb} GB RAM · Free Space:{" "}
                      {releaseManifest.requirements.storageFreeGb} GB
                    </p>
                  </div>
                  <div className="bg-paper border border-rule rounded-sm p-4 space-y-1.5">
                    <p className="font-mono text-[10px] uppercase tracking-wider font-semibold text-navy">
                      Current Release
                    </p>
                    {releaseManifest.changelog.map((c) => (
                      <p key={c.version} className="text-ink-muted">
                        <strong className="font-mono text-ink">v{c.version}</strong> ({c.date}):{" "}
                        Early-access Desktop (Pro) release covering chunked extraction, entity link reconstruction, revision &amp; contradiction audits, hostile-target containment, chain-of-custody receipts, and sealed case packages.
                      </p>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Direct Answers */}
            <div className="space-y-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-navy font-semibold">
                  Operational Clarity
                </p>
                <h2 className="mt-1 font-serif text-2xl font-semibold text-ink">
                  Direct Answers
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {DIRECT_ANSWERS.map((item) => (
                  <div
                    key={item.q}
                    className="bg-surface border border-rule rounded-sm p-5 shadow-card space-y-2"
                  >
                    <h3 className="text-sm font-semibold text-ink flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-verified shrink-0 mt-0.5" />
                      <span>{item.q}</span>
                    </h3>
                    <p className="text-[13px] leading-relaxed text-ink-muted pl-6">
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
