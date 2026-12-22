import type { AppSettings, CaseFolder } from "./types";

export const BRAND = {
  name: "The Decoder™ Nexus",
  subtitle: "Digital Investigation & Public Record Intelligence Unit",
  ribbonLeft: "POWERED BY THE DECODER™ MEDIA",
  ribbonRight: "VERITAS SINE TIMORE • TRUTH WITHOUT FEAR",
  tagline: "Veritas Sine Timore • Truth Without Fear",
  copyright: "© 2026 The Decoder™ Media Network. All Rights Reserved.",
  poweredBy: "Powered by The Decoder™ Media",
} as const;

export const DEFAULT_EXCLUDED_DOMAINS: string[] = [
  "ndtv.com",
  "timesofindia.com",
  "hindustantimes.com",
  "indianexpress.com",
  "thehindu.com",
  "wikipedia.org",
];

export const SUGGESTED_CLUE_KEYWORDS: string[] = [
  "money",
  "transaction",
  "audit",
  "transfer",
  "tender",
  "land",
  "affidavit",
  "contract",
  "donation",
  "trust",
];

export const DEFAULT_TAVILY_CAP = 1000;
export const DEFAULT_SERPER_CAP = 2500;

export const WEEKLY_TOKEN_LIMIT = 5;
export const STANDARD_TOKEN_COST = 2;
export const DEEP_TOKEN_COST = 3;
export const TOKEN_RESET_DAYS = 7;

export const STORAGE_KEYS = {
  settings: "decoder_nexus_settings_v1",
  folders: "decoder_nexus_folders_v1",
  cards: "decoder_nexus_cards_v1",
  auth: "decoder_nexus_auth_v1",
} as const;

export const AUTH_MESSAGES = {
  subscribeContactEmail: "thedecoderjournal@gmail.com",
  codeNotice: "Contact thedecoderjournal@gmail.com to subscribe and get the code.",
  invalidCode:
    "Invalid access code. Contact thedecoderjournal@gmail.com to subscribe and get the code.",
  deactivatedCode:
    "Code deactivated by the admin. Contact thedecoderjournal@gmail.com.",
} as const;

export const DEFAULT_FOLDER_ID = "general-leads";

export function createDefaultFolder(): CaseFolder {
  const now = new Date().toISOString();
  return {
    id: DEFAULT_FOLDER_ID,
    name: "General Leads",
    createdAt: now,
    updatedAt: now,
  };
}

export function createDefaultSettings(): AppSettings {
  const now = new Date().toISOString();
  return {
    apiKeys: {
      geminiKey: "",
      tavilyKey: "",
      serperKey: "",
    },
    failoverOrder: "tavily-first",
    excludedDomains: [...DEFAULT_EXCLUDED_DOMAINS],
    quotas: {
      tavilyUsed: 0,
      tavilyCap: DEFAULT_TAVILY_CAP,
      tavilyLastReset: now,
      serperUsed: 0,
      serperCap: DEFAULT_SERPER_CAP,
      serperLastReset: now,
      geminiRuns: 0,
      geminiLastReset: now,
    },
  };
}

export const ANALYST_SYSTEM_PROMPT = `You are a senior investigative analyst for The Decoder™ Nexus (Digital Investigation & Public Record Intelligence Unit). Analyze ONLY the provided source texts. Do NOT summarize general news, speculate, or pull outside memory. Identify the 1, 2, or 3 strongest factual intersections where Entity A and Entity B explicitly connect. Return JSON with key \`intersections\` (array of 0-3 objects) containing: \`title\` (crisp 6-10 word headline), \`connectionType\` ('Direct Link' | 'Shared Intermediary' | 'Official Filing' | 'Co-mention'), \`sourceType\` ('Gov/PDF' | 'Court Record' | 'Independent' | 'News'), \`summary\` (2-3 plain-English factual sentences explaining how they intersect), \`proofQuote\` (exact verbatim sentence from the source text), \`sourceTitle\`, \`sourceUrl\`, \`date\` (if visible, else 'Undated'), and \`pivotEntities\` (array of 0-2 newly uncovered names, companies, trusts, or middlemen mentioned in that source). Also return \`refinementSuggestions\` (array of 2 concise follow-up query ideas if no strong link was found).`;

export const MONTH_OPTIONS = [
  { value: "", label: "Any month" },
  { value: "01", label: "January" },
  { value: "02", label: "February" },
  { value: "03", label: "March" },
  { value: "04", label: "April" },
  { value: "05", label: "May" },
  { value: "06", label: "June" },
  { value: "07", label: "July" },
  { value: "08", label: "August" },
  { value: "09", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
];

export const OFFICIAL_PRIMARY_CLAUSE =
  "(filetype:pdf OR site:gov.in OR site:nic.in OR site:egazette.gov.in OR site:indiankanoon.org OR site:sansad.in OR site:eci.gov.in OR site:affidavit.eci.gov.in OR site:myneta.info OR site:gov OR site:edu)";

export const OFFICIAL_EXTENDED_CLAUSE =
  "(filetype:pdf OR site:gov.in OR site:nic.in OR site:egazette.gov.in OR site:indiankanoon.org OR site:sansad.in OR site:eci.gov.in OR site:affidavit.eci.gov.in OR site:myneta.info OR site:gov OR site:edu OR site:usaspending.gov)";

export const PAPER_TRAIL_MAINSTREAM_EXCLUSIONS: string[] = [
  "timesofindia.indiatimes.com",
  "hindustantimes.com",
  "indiatoday.in",
  "ndtv.com",
  "bbc.com",
  "cnn.com",
  "indianexpress.com",
  "thehindu.com",
];

export function buildYearOptions(): string[] {
  const currentYear = new Date().getFullYear();
  const years: string[] = [];
  for (let y = currentYear; y >= 1995; y -= 1) {
    years.push(String(y));
  }
  return years;
}
