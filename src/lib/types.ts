export type TabId = "investigate" | "case-board" | "settings";

export type SourceScope = "official" | "independent" | "open";

export type FailoverOrder = "tavily-first" | "serper-first";

export type SearchProviderId = "tavily" | "serper";

export type ConnectionType =
  | "Direct Link"
  | "Shared Intermediary"
  | "Official Filing"
  | "Co-mention";

export type SourceType =
  | "Gov/PDF"
  | "Court Record"
  | "Independent"
  | "News";

export type DateWindow = {
  fromMonth: string; // "01" - "12" or ""
  fromYear: string;  // "2020" etc or ""
  toMonth: string;   // "01" - "12" or ""
  toYear: string;    // "2026" etc or ""
};

export interface ProofIntersection {
  id: string;
  title: string;
  connectionType: ConnectionType;
  sourceType: SourceType;
  summary: string;
  proofQuote: string;
  sourceTitle: string;
  sourceUrl: string;
  date: string;
  pivotEntities: string[];
}

export interface SavedProofCard extends ProofIntersection {
  savedAt: string;
  note: string;
  entityA: string;
  entityB: string;
  folderId: string;
}

export interface CaseFolder {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface ApiKeysConfig {
  geminiKey: string;
  tavilyKey: string;
  serperKey: string;
}

export interface QuotaCounters {
  tavilyUsed: number;
  tavilyCap: number;
  tavilyLastReset: string;
  serperUsed: number;
  serperCap: number;
  serperLastReset: string;
  geminiRuns: number;
  geminiLastReset: string;
}

export interface AppSettings {
  apiKeys: ApiKeysConfig;
  failoverOrder: FailoverOrder;
  excludedDomains: string[];
  quotas: QuotaCounters;
}

export interface ConstructedQuery {
  id: string;
  label: string;
  purpose: string;
  queryString: string;      // Full Google Dork / Serper query (with date operators)
  tavilyQuery: string;      // Clean query for Tavily (date sent via start_date/end_date)
  startDate?: string;       // YYYY-MM-DD
  endDate?: string;         // YYYY-MM-DD
  googleSearchUrl: string;
  preferSerper?: boolean;   // Prefer raw Google (Serper) for operator-heavy paper-trail dorks
}

export interface ExecutedQueryLog {
  id: string;
  label: string;
  queryString: string;
  googleSearchUrl: string;
  providerUsed: SearchProviderId | "none";
  resultCount: number;
  creditsConsumed: number;
  status: "ok" | "failed" | "skipped";
  error?: string;
}

export interface ProviderFailureDetail {
  provider: SearchProviderId;
  reason: string;
  statusCode?: number;
}

export interface CreditsDelta {
  tavily: number;
  serper: number;
  gemini: number;
}

export interface TokenBalanceInfo {
  tokensUsed: number;
  tokensLimit: number;
  tokensRemaining: number;
  quotaResetAt: string | null;
}

export interface InvestigateRequest {
  entityA: string;
  entityB: string;
  keywords?: string[];          // Legacy combined list (fallback)
  primaryKeywords?: string[];   // Strict required / top-priority keywords
  secondaryKeywords?: string[]; // Optional supporting / relevance-boosting keywords
  dateWindow: DateWindow;
  sourceScope: SourceScope;
  maxQueries: 2 | 3;
  excludedDomains: string[];
  failoverOrder: FailoverOrder;
  apiKeys: ApiKeysConfig;
  mode?: "standard" | "deeper";
  authRole?: AuthRole;
  accessCode?: string;
}

export type InvestigateStatus =
  | "OK"
  | "EMPTY"
  | "ALL_PROVIDERS_EXHAUSTED"
  | "GEMINI_ERROR"
  | "INVALID_INPUT"
  | "TOKEN_EXHAUSTED"
  | "CODE_DEACTIVATED";

export interface InvestigateResponse {
  status: InvestigateStatus;
  message?: string;
  providerUsed: SearchProviderId | "mixed" | "none";
  failoverTriggered: boolean;
  failoverReason?: string;
  providerErrors: ProviderFailureDetail[];
  queriesConstructed: ConstructedQuery[];
  queriesExecuted: ExecutedQueryLog[];
  totalSourcesRetrieved: number;
  uniqueSourcesAnalyzed: number;
  intersections: ProofIntersection[];
  refinementSuggestions: string[];
  creditsDelta: CreditsDelta;
  tokenBalance?: TokenBalanceInfo;
  usedByok?: boolean;
  executedAt: string;
}

export interface NormalizedSearchDoc {
  title: string;
  url: string;
  canonicalUrl: string;
  content: string;
  publishedDate?: string;
  provider: SearchProviderId;
  queryLabel: string;
}

export interface KeyTestRequest {
  provider: "gemini" | "tavily" | "serper";
  apiKey: string;
}

export interface KeyTestResponse {
  ok: boolean;
  provider: "gemini" | "tavily" | "serper";
  message: string;
  statusCode?: number;
}

export interface ServerKeyStatus {
  gemini: boolean;
  tavily: boolean;
  serper: boolean;
}

export type AuthRole = "admin" | "code";

export interface AuthSession {
  role: AuthRole;
  code?: string;       // Present for role === "code"
  label?: string;      // Optional label for code user
  adminName?: string;  // Present for role === "admin"
  loggedInAt: string;
}

export interface AccessCodeRecord {
  id: string;
  code: string;
  label: string;
  is_active: boolean;
  tokens_used: number;
  quota_reset_at: string | null;
  weekly_2_token_queries?: number;
  weekly_3_token_queries?: number;
  total_2_token_queries?: number;
  total_3_token_queries?: number;
  created_at: string;
}

export interface AdminAccountPublic {
  id: number;
  admin_name: string;
  created_at: string;
}
