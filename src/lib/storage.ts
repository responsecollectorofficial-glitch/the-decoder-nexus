import {
  DEFAULT_EXCLUDED_DOMAINS,
  DEFAULT_FOLDER_ID,
  DEFAULT_SERPER_CAP,
  DEFAULT_TAVILY_CAP,
  STORAGE_KEYS,
  createDefaultFolder,
  createDefaultSettings,
} from "./constants";
import type { AppSettings, AuthSession, CaseFolder, SavedProofCard } from "./types";

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function loadSettings(): AppSettings {
  const defaults = createDefaultSettings();
  if (!isBrowser()) return defaults;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.settings);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;

    return {
      apiKeys: {
        geminiKey:
          typeof parsed.apiKeys?.geminiKey === "string"
            ? parsed.apiKeys.geminiKey
            : "",
        tavilyKey:
          typeof parsed.apiKeys?.tavilyKey === "string"
            ? parsed.apiKeys.tavilyKey
            : "",
        serperKey:
          typeof parsed.apiKeys?.serperKey === "string"
            ? parsed.apiKeys.serperKey
            : "",
      },
      failoverOrder:
        parsed.failoverOrder === "serper-first" ? "serper-first" : "tavily-first",
      excludedDomains: Array.isArray(parsed.excludedDomains)
        ? parsed.excludedDomains.filter((d): d is string => typeof d === "string")
        : [...DEFAULT_EXCLUDED_DOMAINS],
      quotas: {
        tavilyUsed:
          typeof parsed.quotas?.tavilyUsed === "number" &&
          Number.isFinite(parsed.quotas.tavilyUsed)
            ? Math.max(0, parsed.quotas.tavilyUsed)
            : 0,
        tavilyCap:
          typeof parsed.quotas?.tavilyCap === "number" &&
          parsed.quotas.tavilyCap > 0
            ? parsed.quotas.tavilyCap
            : DEFAULT_TAVILY_CAP,
        tavilyLastReset:
          typeof parsed.quotas?.tavilyLastReset === "string"
            ? parsed.quotas.tavilyLastReset
            : defaults.quotas.tavilyLastReset,
        serperUsed:
          typeof parsed.quotas?.serperUsed === "number" &&
          Number.isFinite(parsed.quotas.serperUsed)
            ? Math.max(0, parsed.quotas.serperUsed)
            : 0,
        serperCap:
          typeof parsed.quotas?.serperCap === "number" &&
          parsed.quotas.serperCap > 0
            ? parsed.quotas.serperCap
            : DEFAULT_SERPER_CAP,
        serperLastReset:
          typeof parsed.quotas?.serperLastReset === "string"
            ? parsed.quotas.serperLastReset
            : defaults.quotas.serperLastReset,
        geminiRuns:
          typeof parsed.quotas?.geminiRuns === "number" &&
          Number.isFinite(parsed.quotas.geminiRuns)
            ? Math.max(0, parsed.quotas.geminiRuns)
            : 0,
        geminiLastReset:
          typeof parsed.quotas?.geminiLastReset === "string"
            ? parsed.quotas.geminiLastReset
            : defaults.quotas.geminiLastReset,
      },
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: AppSettings): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
  } catch {
    // Ignore quota/storage restrictions gracefully
  }
}

export function loadFolders(): CaseFolder[] {
  if (!isBrowser()) return [createDefaultFolder()];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.folders);
    if (!raw) return [createDefaultFolder()];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createDefaultFolder()];
    }
    const valid = parsed.filter(
      (f): f is CaseFolder =>
        f &&
        typeof f.id === "string" &&
        typeof f.name === "string" &&
        f.name.trim().length > 0
    );
    return valid.length > 0 ? valid : [createDefaultFolder()];
  } catch {
    return [createDefaultFolder()];
  }
}

export function saveFolders(folders: CaseFolder[]): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.folders, JSON.stringify(folders));
  } catch {
    // Ignore storage errors gracefully
  }
}

export function loadCards(): SavedProofCard[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.cards);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (c): c is SavedProofCard =>
        c &&
        typeof c.id === "string" &&
        typeof c.title === "string" &&
        typeof c.sourceUrl === "string"
    ).map((c) => ({
      ...c,
      folderId: typeof c.folderId === "string" ? c.folderId : DEFAULT_FOLDER_ID,
      note: typeof c.note === "string" ? c.note : "",
    }));
  } catch {
    return [];
  }
}

export function saveCards(cards: SavedProofCard[]): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.cards, JSON.stringify(cards));
  } catch {
    // Ignore storage errors gracefully
  }
}

export function createClientId(prefix = "id"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function loadAuthSession(): AuthSession | null {
  if (!isBrowser()) return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.auth);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (parsed.role === "admin" && typeof parsed.adminName === "string") {
      return {
        role: "admin",
        adminName: parsed.adminName,
        loggedInAt:
          typeof parsed.loggedInAt === "string"
            ? parsed.loggedInAt
            : new Date().toISOString(),
      };
    }
    if (
      parsed.role === "code" &&
      typeof parsed.code === "string" &&
      /^[0-9]{6}$/.test(parsed.code)
    ) {
      return {
        role: "code",
        code: parsed.code,
        label: typeof parsed.label === "string" ? parsed.label : "",
        loggedInAt:
          typeof parsed.loggedInAt === "string"
            ? parsed.loggedInAt
            : new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveAuthSession(session: AuthSession): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.auth, JSON.stringify(session));
  } catch {
    // Ignore storage errors gracefully
  }
}

export function clearAuthSession(): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.removeItem(STORAGE_KEYS.auth);
  } catch {
    // Ignore storage errors gracefully
  }
}
