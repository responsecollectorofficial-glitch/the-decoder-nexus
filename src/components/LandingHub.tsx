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

const WORKSPACE_PILLARS = [
  {
    num: "01",
    title: "Reading Large & Scanned Documents Without Freezing Your Computer",
    detail:
      "Public investigations often involve thick reports, court filings, tenders, or scanned sheets. Instead of forcing your computer to hold every heavy file open at once or leaving leftover copies behind, the research engine reads documents in controlled chunks, checks whether a file matches what it claims to be, and can pull text from scanned English pages (with room to add Hindi/Devanagari reading support when needed).",
    icon: Cpu,
  },
  {
    num: "02",
    title: "Finding Who & What Connects",
    detail:
      "Names, departments, companies, and dates rarely appear in one neat table. The workspace maps relationships across your collected sources so you can see bridges—for example, when two seemingly separate records point back to the same institution, filing, or timeline.",
    icon: Network,
  },
  {
    num: "03",
    title: "Spotting Duplicates, Revisions, and Contradictions",
    detail:
      "Official notices get re-uploaded with small edits, corrections, or quiet date changes. The system compares similar items so you do not count the same story twice, flags unusual date orders, and highlights places where a public claim does not match the record beside it.",
    icon: GitBranch,
  },
  {
    num: "04",
    title: "Protecting Sources, Safety, and Pacing",
    detail:
      "Not every website behaves politely. Some pages time out, block rapid requests, or ask for a human check. Rather than crashing an entire investigation or hammering a site until it bans you, the workspace pauses troubled sources, isolates pages that need a human sign-in or verification step in a waiting queue, and lets you resume calmly.",
    icon: ShieldAlert,
  },
  {
    num: "05",
    title: "Keeping Receipts Before You Publish",
    detail:
      "Good journalism depends on proof. Every finding can stay tied back to where it came from, with clear case notes, timelines, and contradiction checks—so if an editor or reader asks \u201CHow do you know?\u201D, you have an answer.",
    icon: Scale,
  },
  {
    num: "06",
    title: "Portable Case Files & Safe Sharing",
    detail:
      "When a case is ready to move, save, or hand off, you can package it into a self-contained file with a built-in integrity check to confirm nothing was altered in transit. And when publishing summaries to the cloud, internal working logs and raw browsing trails are filtered out so private drafts stay private.",
    icon: Lock,
  },
];

const MATRIX_ROWS = [
  {
    need: "Best for",
    lite: "Quick lookups, initial leads, checking from any browser",
    pro: "Deep document sets, multi-source timelines, private local work",
  },
  {
    need: "Setup",
    lite: "Open and use right away",
    pro: "Installed workspace on your computer",
  },
  {
    need: "Storage & privacy",
    lite: "Lightweight browser flow",
    pro: "Local case storage with clean export & cloud-summary filtering",
  },
  {
    need: "Tricky websites",
    lite: "Basic web checks",
    pro: "Dedicated waiting queue for logins, blocks, or human checks",
  },
];

const TRUST_NOTES = [
  {
    badge: "TAMPER-SEAL",
    title: "File-integrity checks (SHA-256)",
    body: "A digital tamper-seal. Comparing it confirms the file you downloaded matches what was published.",
    icon: FileCheck2,
    cls: "bg-verified-bg text-verified border-verified-border",
  },
  {
    badge: "SIGNING NOTICE",
    title: "Windows publisher warnings",
    body: "Common for independent or open-source tools that do not yet carry a paid commercial signing certificate. They are a trust prompt to read carefully—not automatically proof that the project itself is broken.",
    icon: ShieldAlert,
    cls: "bg-amberwarn-bg text-amberwarn border-amberwarn-border",
  },
  {
    badge: "OPTIONAL ADD-ONS",
    title: "Optional extras",
    body: "Features like Hindi/Devanagari scanned-PDF reading, extra browser automation for heavy tables, or standalone installer packaging can be added when needed without changing how the core hub reads.",
    icon: ShieldCheck,
    cls: "bg-navy-soft text-navy border-rule-strong",
  },
];

const FAQS = [
  {
    q: "Do I need to know programming to understand a finished case?",
    a: "No. The workspace is meant to produce readable timelines, source trails, contradictions, and exportable case files—not homework for the reader.",
  },
  {
    q: "Why keep /lite separate from the main Hub?",
    a: "So casual visitors get an immediate landing page and clear choice on /, while people who want the familiar browser tool still have a direct, predictable home at /lite.",
  },
  {
    q: "Why does /desktop send me back to the main Hub?",
    a: "Everything about Desktop (Pro) belongs in one place—here on the Hub—so visitors are not bounced between duplicate pages.",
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
            <a href="#why" className="hover:text-navy transition-colors">
              Why It Exists
            </a>
            <a href="#inside" className="hover:text-navy transition-colors">
              Inside the Workspace
            </a>
            <a href="#matrix" className="hover:text-navy transition-colors">
              Lite vs. Pro
            </a>
            <a href="#trust" className="hover:text-navy transition-colors">
              Trust &amp; Safety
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
              <h1 className="font-serif text-4xl sm:text-5xl lg:text-[54px] leading-[1.08] font-semibold text-ink tracking-tight">
                {BRAND.name}
              </h1>
              <p className="text-base sm:text-lg leading-relaxed text-ink-muted">
                An investigative research workspace built for reporters, students, researchers, and careful readers who want to turn scattered public documents, reports, and links into clear, verifiable stories—without drowning in messy tabs or guesswork.
              </p>
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2">
                <a
                  href="#releases"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-navy hover:bg-navy-hover rounded-sm shadow-sm transition-colors"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  Get Desktop (Pro)
                </a>
                <Link
                  href="/lite"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-navy bg-paper border border-rule-strong hover:border-navy rounded-sm transition-colors"
                >
                  Open Web (Lite)
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </Link>
              </div>
              <p className="text-xs text-ink-subtle leading-relaxed">
                Jump to the Windows download &amp; release notes below, or go to{" "}
                <Link href="/lite" className="font-mono text-navy underline underline-offset-2">
                  /lite
                </Link>{" "}
                for quick browser checks.
              </p>
            </div>
          </div>
        </section>

        {/* 2. WHY THIS PLATFORM EXISTS */}
        <section id="why" className="border-b border-rule py-14 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-navy font-semibold">
                Why This Platform Exists
              </p>
              <h2 className="font-serif text-3xl font-semibold text-ink leading-snug">
                Most research does not fail because people stop looking.
              </h2>
            </div>

            <div className="lg:col-span-7 space-y-4 text-sm sm:text-[15px] leading-relaxed text-ink-muted">
              <p>
                It fails because the evidence is scattered across dozens of PDFs, old web pages, updated notices, and conflicting claims. By the time a reader finds one clue, they have forgotten where the original page came from.
              </p>
              <p className="text-ink font-medium">
                {BRAND.name} is designed to solve that problem in two stages:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="bg-surface border border-rule rounded-sm p-4 shadow-card space-y-1.5">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-navy">
                    Web (Lite) · /lite
                  </p>
                  <p className="text-xs leading-relaxed text-ink-muted">
                    Gives you fast, zero-install access in your browser for quick questions, early checks, and everyday lookups.
                  </p>
                </div>
                <div className="bg-surface border border-navy/30 rounded-sm p-4 shadow-card space-y-1.5">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-navy">
                    Desktop (Pro) · Hub
                  </p>
                  <p className="text-xs leading-relaxed text-ink-muted">
                    Right here on the Hub—gives you a heavier, private workspace on your own computer for deeper document reading, connection mapping, and organized case files.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. WHAT HAPPENS INSIDE THE WORKSPACE (IN PLAIN ENGLISH) */}
        <section id="inside" className="border-b border-rule bg-surface py-14 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="max-w-2xl">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-navy font-semibold">
                In Plain English
              </p>
              <h2 className="mt-1 font-serif text-3xl font-semibold text-ink">
                What Happens Inside the Workspace
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {WORKSPACE_PILLARS.map((step) => {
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

        {/* 4. WEB (LITE) VS DESKTOP (PRO) */}
        <section id="matrix" className="border-b border-rule py-14 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-navy font-semibold">
                Side-by-Side Comparison
              </p>
              <h2 className="mt-1 font-serif text-3xl font-semibold text-ink">
                Web (Lite) vs. Desktop (Pro)
              </h2>
            </div>

            <div className="overflow-x-auto border border-rule rounded-sm shadow-card bg-surface">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-paper border-b border-rule text-[11px] font-mono uppercase tracking-wider text-ink-muted">
                    <th className="px-5 py-3 font-semibold">What You Need</th>
                    <th className="px-5 py-3 font-semibold">Web (Lite) — /lite</th>
                    <th className="px-5 py-3 font-semibold text-navy">
                      Desktop (Pro) — Hub &amp; Download
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {MATRIX_ROWS.map((row) => (
                    <tr key={row.need} className="hover:bg-paper/40">
                      <td className="px-5 py-3.5 font-semibold text-ink whitespace-nowrap">
                        {row.need}
                      </td>
                      <td className="px-5 py-3.5 text-ink-muted text-[13px]">
                        {row.lite}
                      </td>
                      <td className="px-5 py-3.5 text-ink text-[13px] font-medium bg-navy-tint/30">
                        {row.pro}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* 5. HOW TO READ THE TRUST & SAFETY NOTES */}
        <section id="trust" className="border-b border-rule bg-surface py-14 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="max-w-2xl">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-navy font-semibold">
                Reader&apos;s Guide
              </p>
              <h2 className="mt-1 font-serif text-3xl font-semibold text-ink">
                How to Read the Trust &amp; Safety Notes
              </h2>
              <p className="mt-2 text-sm text-ink-muted">
                If you see technical-sounding notices around downloads or updates, here is what they actually mean for a normal reader:
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {TRUST_NOTES.map((note) => {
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

        {/* 6. DOWNLOADS, RELEASE NOTES & FAQ */}
        <section id="releases" className="py-14 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="bg-surface border border-rule rounded-sm shadow-card overflow-hidden">
              <div className="px-6 py-4 border-b border-rule bg-paper/60 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-navy font-semibold">
                    Windows Download &amp; Release Notes
                  </p>
                  <h2 className="font-serif text-2xl font-semibold text-ink">
                    {releaseManifest.product} — v{releaseManifest.latestVersion}
                  </h2>
                </div>
                <span className="font-mono text-[11px] px-2.5 py-1 bg-amberwarn-bg text-amberwarn border border-amberwarn-border rounded-sm font-semibold">
                  Pending Release Build
                </span>
              </div>

              <div className="p-6 space-y-5">
                <p className="text-xs text-ink-muted leading-relaxed">
                  Official Windows installers and their SHA-256 tamper-seals will appear here once built and verified. Never download installers from unofficial sites or unverified mirrors.
                </p>

                <div className="overflow-x-auto border border-rule rounded-sm">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-paper border-b border-rule font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                        <th className="px-4 py-2.5">Installer File</th>
                        <th className="px-4 py-2.5">System</th>
                        <th className="px-4 py-2.5">SHA-256 Tamper-Seal</th>
                        <th className="px-4 py-2.5">Availability</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule">
                      {releaseManifest.artifacts.map((art) => (
                        <tr key={art.filename}>
                          <td className="px-4 py-3 font-mono text-ink">{art.filename}</td>
                          <td className="px-4 py-3 text-ink-muted">{art.platform}</td>
                          <td className="px-4 py-3 font-mono text-ink-subtle">
                            {art.sha256 ?? "Published with official release"}
                          </td>
                          <td className="px-4 py-3 font-mono text-amberwarn">
                            Pending release build
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-1">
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
                      Release Notes
                    </p>
                    {releaseManifest.changelog.map((c) => (
                      <p key={c.version} className="text-ink-muted">
                        <strong className="font-mono text-ink">v{c.version}</strong> ({c.date}):{" "}
                        Early-access Desktop (Pro) edition introducing chunked PDF reading, connection mapping, revision/contradiction checks, safe pacing queues, and portable case files.
                      </p>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* FAQ */}
            <div className="space-y-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-navy font-semibold">
                  For First-Time Visitors
                </p>
                <h2 className="mt-1 font-serif text-2xl font-semibold text-ink">
                  Frequently Asked Questions
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {FAQS.map((item) => (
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
