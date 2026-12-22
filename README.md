# The Decoder™ Nexus

**Digital Investigation & Public Record Intelligence Unit**  
*Veritas Sine Timore • Truth Without Fear*

An institutional light-mode investigative research workspace built with **Next.js (App Router)**, **TypeScript**, and **Tailwind CSS**, featuring a **Supabase-backed Admin Lock & 6-Digit Access Code Gate**, ready for zero-cost deployment on **Vercel**.

---

## What It Does

- **Boolean `OR` Query Bundling:** Packs multiple clue keywords into a single parenthesized `OR` group (e.g. `"Entity A" "Entity B" (money OR transaction OR audit OR transfer)`) so you interrogate public filings while burning only **2 or 3 search credits per run**.
- **Automatic Dual-Provider Search Failover (`Tavily ⇄ Serper.dev`):** Uses your preferred primary search engine and seamlessly switches to the backup if the primary key is missing, rate-limited (`429`), rejected (`401/403`), quota-exceeded (`432/433`), or times out.
- **₹0 Manual Fallback:** If both search APIs are exhausted, the app renders every generated Boolean Google Dork ready to copy or open directly in Google Search.
- **Strict Verbatim Fact Extraction (`gemini-2.5-flash`):** Deduplicates URLs, strips boilerplate noise, extracts focused excerpts around entity mentions, and returns up to 3 structured **Editorial Proof Cards** backed by exact verbatim quotes—never speculation.
- **Local Case Board & Exports:** Organize Proof Cards into custom folders, add private notes, pivot directly into newly discovered intermediary entities, and export **Markdown (`.md`)**, **CSV (`.csv`)**, or **Print / Save PDF** newsroom dossiers.
- **Supabase Admin Lock & 6-Digit Access Code Gate:** Supabase is used **exclusively** for the single permanent Admin account (`admin_account`) and 6-digit subscriber access codes (`access_codes`). Deactivating a code immediately logs out active users on their next check or search.
- **Browser-Only Privacy:** Investigations, Proof Cards, Case Board dossiers, research notes, excluded domains, and API keys (`Gemini`, `Tavily`, `Serper.dev`) stay strictly in your browser's `localStorage` and are never sent to Supabase.

---

## Step 1: Get Your Free API Keys (Takes ~3 Minutes)

You do **not** need a credit card to get started with any of these three services.

### 1. Gemini API Key (Required — Verbatim Proof Extraction)
1. Go to [Google AI Studio](https://aistudio.google.com/).
2. Sign in with your Google account.
3. Click **Get API key** → **Create API key**.
4. Copy the key (starts with `AIzaSy...`).

### 2. Tavily API Key (Recommended Primary Search — 1,000 Free Credits/Month)
1. Go to [Tavily](https://tavily.com/) and create a free account.
2. Open your dashboard and copy your API key (starts with `tvly-...`).
3. The free Research plan includes **1,000 credits per month**.

### 3. Serper.dev API Key (Automatic Failover Search — 2,500 Free Credits)
1. Go to [Serper.dev](https://serper.dev/) and sign up for a free account.
2. Open the **API Key** section in your dashboard and copy the key.
3. Free accounts receive **2,500 Google Search credits**.

> **Tip:** Once deployed, open the **Settings & Quotas** tab inside The Decoder™ Nexus, paste your keys, and click **Test Key** on each row. Testing Gemini and Tavily uses **0 credits/tokens**; testing Serper.dev uses **1 search credit**.

---

## Step 1.5: Set Up Supabase for Admin Lock & Access Codes

Supabase stores **only** two tiny tables: `admin_account` (strictly 1 row, permanently locked after one-time setup) and `access_codes` (6-digit subscriber codes).

1. Create a free project at [supabase.com](https://supabase.com/).
2. Open **SQL Editor** → **New query**, paste the contents of [`supabase/schema.sql`](supabase/schema.sql), and click **Run**.
3. Open **Project Settings → API** and copy:
   - **Project URL** (`NEXT_PUBLIC_SUPABASE_URL`)
   - **anon / public API key** (`NEXT_PUBLIC_SUPABASE_ANON_KEY`)
4. For local development, copy `.env.example` to `.env.local` and paste those two values:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
   ```
5. On first launch, open the **Admin Login** tab to complete the **one-time Admin Setup**. Once registered, further admin registration and password changes are permanently disabled at both the UI and database level.

---

## Step 2: Run Locally (Optional)

Requires **Node.js 20+** and `npm`.

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

To run type checks and a production build locally:

```bash
npm run typecheck
npm run build
npm run start
```

---

## Step 3: Deploy to Vercel for Free (Under 5 Minutes)

1. **Push this project to GitHub:**
   Create a new private or public repository on GitHub and push all files in this folder to `main`.
2. **Import into Vercel:**
   - Sign in at [vercel.com](https://vercel.com/) with your GitHub account.
   - Click **Add New… → Project**.
   - Select your `the-decoder-nexus` repository and click **Import**.
3. **Add Supabase Environment Variables in Vercel:**
   - Framework Preset: **Next.js** (auto-detected)
   - Under **Environment Variables**, paste:
     - `NEXT_PUBLIC_SUPABASE_URL`
     - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - Do **not** add Gemini, Tavily, or Serper keys to Vercel — the Admin enters those inside the browser's `Settings & Quotas` tab.
4. **Click Deploy:**
   Vercel builds and deploys your production URL in ~60 seconds on the free Hobby tier.

---

## Security & Privacy Architecture

- **Zero hardcoded secrets:** No API keys exist anywhere in the codebase or environment files.
- **Zero server persistence:** `/api/investigate` and `/api/test-key` act purely as stateless HTTPS relays and never write keys or query logs to disk or stdout.
- **Safe exports:** CSV exports include UTF-8 BOM and formula-injection neutralization for Excel and Gephi compatibility.
- **Safe links:** All URLs returned by search providers or Gemini are strictly validated to allow only `http:` and `https:` protocols before rendering.

---

## Project Structure

```text
src/
├── app/
│   ├── api/
│   │   ├── investigate/route.ts   # Boolean bundling + Tavily⇄Serper failover + Gemini 2.5 Flash
│   │   └── test-key/route.ts      # Lightweight API key validator
│   ├── globals.css                # Institutional light-mode tokens & @media print dossier
│   ├── layout.tsx                 # Newsreader, Inter & JetBrains Mono Google Fonts
│   └── page.tsx                   # App entry point
├── components/
│   ├── AccessGate.tsx           # Public overview + Code Login / one-time Admin Setup gate
│   ├── AccessCodesManager.tsx   # Admin-only 6-digit code CRUD & live toggle table
│   ├── AppShell.tsx             # Shared state, role separation, auto-logout & localStorage sync
│   ├── Masthead.tsx               # Official ribbon, serif masthead, tabs & live API Status Pill
│   ├── Footer.tsx                 # Institutional footer bar
│   ├── InvestigateView.tsx        # Research desk, live step loader & results orchestration
│   ├── ProofCard.tsx              # Printable Editorial Proof Card with pivot & save controls
│   ├── ServiceLimitNotice.tsx     # ALL_PROVIDERS_EXHAUSTED fallback with Google Dorks
│   ├── QueryAccordion.tsx         # Exact boolean query transparency log
│   ├── CaseBoardView.tsx          # Local folders, private notes & MD/CSV/PDF exports
│   └── SettingsView.tsx           # Masked keys, quota bars, failover order & blocklist editor
└── lib/
│   ├── constants.ts               # Brand copy, default blocklist, caps & analyst system prompt
│   ├── crypto.ts                  # Web Crypto SHA-256 + random salt password hashing
│   ├── export.ts                  # Markdown & RFC 4180 CSV dossier exporters
│   ├── query-builder.ts           # Boolean OR bundling & surgical 2/3 query generator
│   ├── storage.ts                 # Safe browser localStorage helpers
│   ├── supabase.ts                # Supabase client scoped strictly to admin_account & access_codes
│   └── types.ts                   # Shared TypeScript definitions
supabase/
└── schema.sql                     # Minimal RLS-protected schema (admin_account & access_codes only)
```

---

*Veritas Sine Timore • Truth Without Fear*  
**© 2026 The Decoder™ Media Network. All Rights Reserved.**  
Powered by The Decoder™ Media
