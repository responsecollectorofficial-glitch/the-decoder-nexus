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
    title: "Frame the Question",
    detail:
      "Enter the people, companies, or departments you are researching, along with common spelling variations, Hindi or English terms, and key topics.",
    icon: Terminal,
  },
  {
    num: "02",
    title: "Wide Public-Record Search",
    detail:
      "Searches across official portals, court sites, news archives, and newly linked websites—never limiting your investigation to a tiny preset list.",
    icon: Network,
  },
  {
    num: "03",
    title: "Two-Track Gathering",
    detail:
      "Track A focuses on tenders, notices, government orders, audit reports, and affidavits. Track B collects public statements and local reporting.",
    icon: FileSearch,
  },
  {
    num: "04",
    title: "Fast, Light Document Reading",
    detail:
      "Reads PDFs and scanned pages (including English and Hindi) on your computer, records the key excerpts and fingerprint, and clears temporary files immediately.",
    icon: Cpu,
  },
  {
    num: "05",
    title: "Connect the Dots",
    detail:
      "Groups duplicate wire copies so they are not overcounted, maps indirect connections between people and firms, and flags mismatched numbers or dates.",
    icon: GitBranch,
  },
  {
    num: "06",
    title: "Evidence Case Board",
    detail:
      "Review graded evidence cards, a clear timeline of events, and printable case files—ready to back up a story, paper, or audit report.",
    icon: Scale,
  },
];

const MATRIX_ROWS = [
  {
    feature: "Where It Runs",
    lite: "Directly in your web browser—no installation needed",
    pro: "Installed on your Windows computer for deeper research",
  },
  {
    feature: "Scope of Search",
    lite: "Focused quick checks across web and official pages",
    pro: "Multi-step investigations following links and multi-page archives",
  },
  {
    feature: "Reading PDFs & Scans",
    lite: "Reviews web summaries and linked text",
    pro: "Reads full PDFs, checks file details, and reads scanned pages",
  },
  {
    feature: "Usage & Costs",
    lite: "Free weekly allowance per access code (or your own keys)",
    pro: "Runs locally on your laptop to keep outside usage near zero",
  },
  {
    feature: "Connections & Duplicates",
    lite: "Removes repeated links and lets you jump to new names",
    pro: "Spots copy-paste news repeats and indirect 2- or 3-step links",
  },
  {
    feature: "Saving & Sharing",
    lite: "Saved in your browser; export to notes, spreadsheet, or PDF",
    pro: "Saved privately on your laptop as portable, verifiable case files",
  },
];

const FAQS = [
  {
    q: "Does Desktop (Pro) send my research files to the internet?",
    a: "No. Everything you search, read, organize, and save stays privately on your own computer. Online syncing is completely optional—only you can choose to share a finished summary of your Case Board.",
  },
  {
    q: "Will scanning hundreds of PDFs fill up my laptop storage?",
    a: "No. Desktop (Pro) reads each document, saves a compact summary card with its source link and verification fingerprint, and immediately discards the heavy file. Full PDFs are kept only for top primary records or files you choose to save.",
  },
  {
    q: "What if a government website is slow or asks for a security check?",
    a: "The tool sets that single website aside and keeps working through the rest of your research. Later, you can open the paused site yourself, clear the check once, or skip it completely.",
  },
  {
    q: "Why does the installer say Pending Release Build?",
    a: "We only publish official downloads accompanied by verified security fingerprints. Until the signed Windows installer is finalized, this section holds clearly marked placeholders instead of unverified links.",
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
              How It Works
            </a>
            <a href="#matrix" className="hover:text-navy transition-colors">
              Lite vs. Pro
            </a>
            <a href="#forensics" className="hover:text-navy transition-colors">
              Standards of Proof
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
                {BRAND.tagline} · thedecodernexus.vercel.app
              </p>
              <h1 className="font-serif text-4xl sm:text-5xl lg:text-[54px] leading-[1.08] font-semibold text-ink tracking-tight">
                Public-Record Research Built for Facts, Not Guesswork.
              </h1>
              <p className="text-base sm:text-lg leading-relaxed text-ink-muted">
                Designed for journalists, students, researchers, and civic watchdogs.{" "}
                <strong className="text-ink">The Decoder™ Nexus</strong> gives you two ways to investigate: a fast browser workspace called{" "}
                <strong className="text-ink">Web (Lite)</strong>, and a private Windows app called{" "}
                <strong className="text-ink">Desktop (Pro)</strong> that reads long public records on your own computer—keeping every source, quote, and dossier firmly in your hands.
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
                Windows 11 · Works smoothly on everyday 8 GB laptops · Private by default
              </p>
            </div>
          </div>
        </section>

        {/* 2. HOW REAL WORK HAPPENS */}
        <section id="pipeline" className="border-b border-rule py-14 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="max-w-2xl">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-navy font-semibold">
                Step-by-Step Method
              </p>
              <h2 className="mt-1 font-serif text-3xl font-semibold text-ink">
                How Real Investigative Work Happens
              </h2>
              <p className="mt-2 text-sm text-ink-muted">
                Every stage keeps a clear trail back to the original document so you can check, cite, and defend every finding with confidence.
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
                Choose Your Edition
              </p>
              <h2 className="mt-1 font-serif text-3xl font-semibold text-ink">
                Web (Lite) vs. Desktop (Pro)
              </h2>
            </div>

            <div className="overflow-x-auto border border-rule rounded-sm shadow-card">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-paper border-b border-rule text-[11px] font-mono uppercase tracking-wider text-ink-muted">
                    <th className="px-5 py-3 font-semibold">Feature</th>
                    <th className="px-5 py-3 font-semibold">Web (Lite) — Browser Edition</th>
                    <th className="px-5 py-3 font-semibold text-navy">Desktop (Pro) — Windows App</th>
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

        {/* 4. STANDARDS OF PROOF & AUDIT TRAILS */}
        <section id="forensics" className="border-b border-rule py-14 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-5 space-y-3">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-navy font-semibold">
                Editorial Standards
              </p>
              <h2 className="font-serif text-3xl font-semibold text-ink">
                Official Records &amp; Clear Proof
              </h2>
              <p className="text-sm leading-relaxed text-ink-muted">
                No made-up quotes and no dead links. Every document reviewed—even ones set aside as irrelevant—leaves a clean record card showing its source, date, exact excerpt, and why it was kept or filtered.
              </p>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                {
                  badge: "TIER 1 — PRIMARY",
                  cls: "bg-verified-bg text-verified border-verified-border",
                  title: "Official & Court Records",
                  body: "Government orders, tenders, revised notices, gazettes, affidavits, and official PDFs saved with a tamper-evident fingerprint.",
                },
                {
                  badge: "TIER 2 — CORROBORATED",
                  cls: "bg-navy-soft text-navy border-rule-strong",
                  title: "Independent Reporting",
                  body: "Groups copy-paste news repeats together so five identical wire articles never look like five separate confirmations.",
                },
                {
                  badge: "DOCUMENT CHECKS",
                  cls: "bg-amberwarn-bg text-amberwarn border-amberwarn-border",
                  title: "Date & Revision Warnings",
                  body: "Highlights unusual file dates, edits made after publication, changes in revised tenders, and older archived versions.",
                },
                {
                  badge: "LIGHT ON STORAGE",
                  cls: "bg-paper text-ink border-rule-strong",
                  title: "Clean Laptop Footprint",
                  body: "Keeps only compact summary cards for routine documents. Full PDFs are stored on disk only when they matter most or when you save them.",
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
                Saved on Your Own Laptop
              </h3>
              <p className="text-xs leading-relaxed text-ink-muted">
                Your cases, notes, timelines, and saved evidence live directly on your computer—fast, reliable, and readable even offline.
              </p>
            </div>
            <div className="space-y-2">
              <Database className="w-5 h-5 text-verified" />
              <h3 className="font-serif text-xl font-semibold text-ink">
                Easy Case Backups
              </h3>
              <p className="text-xs leading-relaxed text-ink-muted">
                Export any investigation into a single portable archive file to back up on an external drive or share with an editor or classmate.
              </p>
            </div>
            <div className="space-y-2">
              <Lock className="w-5 h-5 text-navy" />
              <h3 className="font-serif text-xl font-semibold text-ink">
                Strict Privacy Boundary
              </h3>
              <p className="text-xs leading-relaxed text-ink-muted">
                If you ever choose to sync online, only your finished Case Board summary is sent. Working notes, search trails, and discarded files stay private.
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
                    Downloads &amp; File Verification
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
                  Official Windows installers will appear here once signed and verified. Never download installers from unofficial sites or unverified mirrors.
                </p>

                <div className="overflow-x-auto border border-rule rounded-sm">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-paper border-b border-rule font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                        <th className="px-4 py-2.5">Installer File</th>
                        <th className="px-4 py-2.5">System</th>
                        <th className="px-4 py-2.5">Verification Code</th>
                        <th className="px-4 py-2.5">Availability</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule">
                      {releaseManifest.artifacts.map((art) => (
                        <tr key={art.filename}>
                          <td className="px-4 py-3 font-mono text-ink">{art.filename}</td>
                          <td className="px-4 py-3 text-ink-muted">{art.platform}</td>
                          <td className="px-4 py-3 font-mono text-ink-subtle">
                            {art.sha256 ?? "Available at release"}
                          </td>
                          <td className="px-4 py-3 font-mono text-amberwarn">
                            Pending release build
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-2">
                  <div className="bg-paper border border-rule rounded-sm p-4 space-y-1.5">
                    <p className="font-mono text-[10px] uppercase tracking-wider font-semibold text-navy">
                      Computer Requirements
                    </p>
                    <p className="text-ink">
                      Windows 11 (64-bit) — runs comfortably on standard laptops
                    </p>
                    <p className="text-ink-muted">
                      Memory: {releaseManifest.requirements.ramMinGb} GB RAM · Free Space:{" "}
                      {releaseManifest.requirements.storageFreeGb} GB
                    </p>
                  </div>
                  <div className="bg-paper border border-rule rounded-sm p-4 space-y-1.5">
                    <p className="font-mono text-[10px] uppercase tracking-wider font-semibold text-navy">
                      Latest Update
                    </p>
                    {releaseManifest.changelog.map((c) => (
                      <p key={c.version} className="text-ink-muted">
                        <strong className="font-mono text-ink">v{c.version}</strong> ({c.date}):{" "}
                        First early-access edition featuring local document reading, evidence grading, timelines, and portable case backups.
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
