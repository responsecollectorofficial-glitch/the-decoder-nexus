"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Info } from "lucide-react";
import {
  AUTH_MESSAGES,
  DEFAULT_FOLDER_ID,
  createDefaultFolder,
  createDefaultSettings,
} from "@/lib/constants";
import {
  clearAuthSession,
  createClientId,
  loadAuthSession,
  loadCards,
  loadFolders,
  loadSettings,
  saveAuthSession,
  saveCards,
  saveFolders,
  saveSettings,
} from "@/lib/storage";
import {
  computeTokenBalance,
  deleteAdminCaseDossier,
  deleteAdminCaseFolder,
  listAdminCaseDossiers,
  moveAdminCaseDossier,
  renameAdminCaseFolder,
  updateAdminCaseDossierNote,
  upsertAdminCaseDossier,
  validateAccessCode,
} from "@/lib/supabase";
import type {
  ApiKeysConfig,
  AppSettings,
  AuthSession,
  CaseFolder,
  CreditsDelta,
  InvestigateResponse,
  ProofIntersection,
  SavedProofCard,
  ServerKeyStatus,
  TabId,
  TokenBalanceInfo,
} from "@/lib/types";
import { AccessGate } from "./AccessGate";
import { CaseBoardView } from "./CaseBoardView";
import { Footer } from "./Footer";
import { InvestigateView } from "./InvestigateView";
import { Masthead } from "./Masthead";
import { SettingsView } from "./SettingsView";

export function AppShell() {
  const [hydrated, setHydrated] = useState(false);
  const [authSession, setAuthSession] = useState<AuthSession | null>(null);
  const [gateNotice, setGateNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>("investigate");

  const [settings, setSettings] = useState<AppSettings>(createDefaultSettings);
  const [folders, setFolders] = useState<CaseFolder[]>([createDefaultFolder()]);
  const [savedCards, setSavedCards] = useState<SavedProofCard[]>([]);
  const [tokenBalance, setTokenBalance] = useState<TokenBalanceInfo | null>(null);
  const [serverKeyStatus, setServerKeyStatus] = useState<ServerKeyStatus | null>(null);
  const [adminSyncLoading, setAdminSyncLoading] = useState(false);
  const [adminSyncError, setAdminSyncError] = useState<string | null>(null);

  // Lifted Entity inputs enable instant Pivot Entity jumps from Proof Cards & Case Board
  const [entityA, setEntityA] = useState("");
  const [entityB, setEntityB] = useState("");

  const [lastFailoverActive, setLastFailoverActive] = useState(false);
  const [lastProviderUsed, setLastProviderUsed] = useState<
    "tavily" | "serper" | "mixed" | "none" | null
  >(null);

  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3200);
  }, []);

  const loadAdminBoard = useCallback(async () => {
    setAdminSyncLoading(true);
    setAdminSyncError(null);
    const res = await listAdminCaseDossiers();
    setAdminSyncLoading(false);

    if (res.error) {
      setAdminSyncError(res.error);
      setFolders([createDefaultFolder()]);
      setSavedCards([]);
      return;
    }

    setSavedCards(res.cards);
    if (res.folders.length > 0) {
      // Always keep General Leads available alongside Supabase folders
      const hasDefault = res.folders.some((f) => f.id === DEFAULT_FOLDER_ID);
      setFolders(hasDefault ? res.folders : [createDefaultFolder(), ...res.folders]);
    } else {
      setFolders([createDefaultFolder()]);
    }
  }, []);

  const loadLocalBoard = useCallback(() => {
    setAdminSyncError(null);
    setFolders(loadFolders());
    setSavedCards(loadCards());
  }, []);

  const hasFullByok = Boolean(
    settings.apiKeys.geminiKey.trim() &&
      settings.apiKeys.tavilyKey.trim() &&
      settings.apiKeys.serperKey.trim()
  );

  const forceDeactivatedLogout = useCallback((message?: string) => {
    clearAuthSession();
    setAuthSession(null);
    setTokenBalance(null);
    setActiveTab("investigate");
    setGateNotice(message || AUTH_MESSAGES.deactivatedCode);
    setAdminSyncError(null);
    setFolders([createDefaultFolder()]);
    setSavedCards([]);
  }, []);

  const verifyCodeSessionStillActive = useCallback(
    async (session: AuthSession | null): Promise<boolean> => {
      if (!session) return false;
      if (session.role === "admin") return true;
      if (!session.code) {
        forceDeactivatedLogout();
        return false;
      }

      const outcome = await validateAccessCode(session.code);
      if (outcome.status === "deactivated" || outcome.status === "invalid") {
        forceDeactivatedLogout();
        return false;
      }
      if (outcome.status === "active") {
        setTokenBalance(computeTokenBalance(outcome.record));
      }
      // Keep session intact on transient network errors; logout only when confirmed inactive/deleted
      return true;
    },
    [forceDeactivatedLogout]
  );

  // Hydrate strictly on the client to avoid SSR mismatch and verify active code on load
  useEffect(() => {
    setSettings(loadSettings());
    const storedAuth = loadAuthSession();
    setAuthSession(storedAuth);
    setHydrated(true);

    if (storedAuth?.role === "admin") {
      void loadAdminBoard();
    } else if (storedAuth?.role === "code") {
      loadLocalBoard();
      void verifyCodeSessionStillActive(storedAuth);
    } else {
      loadLocalBoard();
    }

    // Fetch boolean-only server env key status (never exposes key values)
    void fetch("/api/status", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (
          data &&
          typeof data.gemini === "boolean" &&
          typeof data.tavily === "boolean" &&
          typeof data.serper === "boolean"
        ) {
          setServerKeyStatus(data as ServerKeyStatus);
        } else {
          setServerKeyStatus({ gemini: false, tavily: false, serper: false });
        }
      })
      .catch(() => {
        setServerKeyStatus({ gemini: false, tavily: false, serper: false });
      });
  }, [loadAdminBoard, loadLocalBoard, verifyCodeSessionStillActive]);

  const handleAuthenticated = useCallback(
    (session: AuthSession) => {
      saveAuthSession(session);
      setAuthSession(session);
      setGateNotice(null);
      setActiveTab("investigate");
      if (session.role === "admin") {
        setTokenBalance(null);
        void loadAdminBoard();
      } else {
        loadLocalBoard();
        if (session.code) {
          void validateAccessCode(session.code).then((outcome) => {
            if (outcome.status === "active") {
              setTokenBalance(computeTokenBalance(outcome.record));
            }
          });
        }
      }
      showToast(
        session.role === "admin"
          ? `Signed in as Admin (${session.adminName}).`
          : `Access granted for code ${session.code}.`
      );
    },
    [loadAdminBoard, loadLocalBoard, showToast]
  );

  const handleLogout = useCallback(() => {
    clearAuthSession();
    setAuthSession(null);
    setTokenBalance(null);
    setActiveTab("investigate");
    setGateNotice(null);
    setAdminSyncError(null);
    loadLocalBoard();
    showToast("Logged out securely.");
  }, [loadLocalBoard, showToast]);

  const handleSelectTab = useCallback(
    (tab: TabId) => {
      // Admin always has Settings & Quotas; visitors unlock Usage & Quotas once all 3 BYOK keys are saved
      if (tab === "settings" && authSession?.role !== "admin" && !hasFullByok) {
        return;
      }
      setActiveTab(tab);
      if (authSession?.role === "code") {
        void verifyCodeSessionStillActive(authSession);
      }
    },
    [authSession, hasFullByok, verifyCodeSessionStillActive]
  );

  const handleSaveByokKeys = useCallback(
    (keys: ApiKeysConfig) => {
      setSettings((prev) => {
        const next: AppSettings = {
          ...prev,
          apiKeys: {
            geminiKey: keys.geminiKey.trim(),
            tavilyKey: keys.tavilyKey.trim(),
            serperKey: keys.serperKey.trim(),
          },
        };
        saveSettings(next);
        return next;
      });
      showToast("Personal API keys saved locally. Unlimited BYOK mode unlocked.");
    },
    [showToast]
  );

  const handleBeforeInvestigate = useCallback(async (): Promise<boolean> => {
    return verifyCodeSessionStillActive(authSession);
  }, [authSession, verifyCodeSessionStillActive]);

  const updateSettings = useCallback((next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  const handleApplyCredits = useCallback((delta: CreditsDelta) => {
    setSettings((prev) => {
      const next: AppSettings = {
        ...prev,
        quotas: {
          ...prev.quotas,
          tavilyUsed: prev.quotas.tavilyUsed + (delta.tavily || 0),
          serperUsed: prev.quotas.serperUsed + (delta.serper || 0),
          geminiRuns: prev.quotas.geminiRuns + (delta.gemini || 0),
        },
      };
      saveSettings(next);
      return next;
    });
  }, []);

  const handleResetQuota = useCallback(
    (provider: "tavily" | "serper" | "gemini") => {
      const now = new Date().toISOString();
      setSettings((prev) => {
        const quotas = { ...prev.quotas };
        if (provider === "tavily") {
          quotas.tavilyUsed = 0;
          quotas.tavilyLastReset = now;
        } else if (provider === "serper") {
          quotas.serperUsed = 0;
          quotas.serperLastReset = now;
        } else {
          quotas.geminiRuns = 0;
          quotas.geminiLastReset = now;
        }
        const next: AppSettings = { ...prev, quotas };
        saveSettings(next);
        return next;
      });
      showToast(
        `${provider === "tavily" ? "Tavily" : provider === "serper" ? "Serper.dev" : "Gemini"} counter reset.`
      );
    },
    [showToast]
  );

  const handleSaveToFolder = useCallback(
    (
      card: ProofIntersection,
      folderId: string,
      pair: { entityA: string; entityB: string }
    ) => {
      const folderName =
        folders.find((f) => f.id === folderId)?.name ?? "General Leads";
      const isAdminUser = authSession?.role === "admin";
      let targetEntry: SavedProofCard | null = null;

      setSavedCards((prev) => {
        const existingIndex = prev.findIndex(
          (c) =>
            c.id === card.id ||
            (c.sourceUrl === card.sourceUrl && c.title === card.title)
        );
        let next: SavedProofCard[];
        if (existingIndex >= 0) {
          next = [...prev];
          targetEntry = {
            ...next[existingIndex],
            folderId,
          };
          next[existingIndex] = targetEntry;
        } else {
          targetEntry = {
            ...card,
            folderId,
            savedAt: new Date().toISOString(),
            note: "",
            entityA: pair.entityA,
            entityB: pair.entityB,
          };
          next = [targetEntry, ...prev];
        }
        // Only write to localStorage for non-admin (6-digit Access Code) users
        if (!isAdminUser) {
          saveCards(next);
        }
        return next;
      });

      if (isAdminUser && targetEntry) {
        void upsertAdminCaseDossier(targetEntry, folderName).then((res) => {
          if (!res.ok) {
            setAdminSyncError(res.error || "Failed to save dossier to Supabase.");
          }
        });
      }

      showToast(
        isAdminUser
          ? `Synced to Supabase in "${folderName}".`
          : `Saved locally to "${folderName}".`
      );
    },
    [authSession?.role, folders, showToast]
  );

  const handleRemoveCard = useCallback(
    (cardId: string) => {
      const isAdminUser = authSession?.role === "admin";
      setSavedCards((prev) => {
        const next = prev.filter((c) => c.id !== cardId);
        if (!isAdminUser) {
          saveCards(next);
        }
        return next;
      });

      if (isAdminUser) {
        void deleteAdminCaseDossier(cardId).then((res) => {
          if (!res.ok) {
            setAdminSyncError(res.error || "Failed to delete dossier from Supabase.");
          }
        });
        showToast("Dossier permanently deleted from Supabase.");
      } else {
        showToast("Removed Proof Card from Case Board.");
      }
    },
    [authSession?.role, showToast]
  );

  const handleUpdateCardNote = useCallback(
    (cardId: string, note: string) => {
      const isAdminUser = authSession?.role === "admin";
      setSavedCards((prev) => {
        const next = prev.map((c) => (c.id === cardId ? { ...c, note } : c));
        if (!isAdminUser) {
          saveCards(next);
        }
        return next;
      });

      if (isAdminUser) {
        void updateAdminCaseDossierNote(cardId, note).then((res) => {
          if (!res.ok) {
            setAdminSyncError(res.error || "Failed to update note in Supabase.");
          }
        });
      }
    },
    [authSession?.role]
  );

  const handleMoveCard = useCallback(
    (cardId: string, targetFolderId: string) => {
      const isAdminUser = authSession?.role === "admin";
      const name =
        folders.find((f) => f.id === targetFolderId)?.name ?? "General Leads";
      setSavedCards((prev) => {
        const next = prev.map((c) =>
          c.id === cardId ? { ...c, folderId: targetFolderId } : c
        );
        if (!isAdminUser) {
          saveCards(next);
        }
        return next;
      });

      if (isAdminUser) {
        void moveAdminCaseDossier(cardId, targetFolderId, name).then((res) => {
          if (!res.ok) {
            setAdminSyncError(res.error || "Failed to move dossier in Supabase.");
          }
        });
      }

      showToast(`Moved card to "${name}".`);
    },
    [authSession?.role, folders, showToast]
  );

  const handleCreateFolder = useCallback(
    (name: string) => {
      const isAdminUser = authSession?.role === "admin";
      const now = new Date().toISOString();
      const folder: CaseFolder = {
        id: createClientId("folder"),
        name,
        createdAt: now,
        updatedAt: now,
      };
      setFolders((prev) => {
        const next = [...prev, folder];
        if (!isAdminUser) {
          saveFolders(next);
        }
        return next;
      });
      showToast(`Created folder "${name}".`);
    },
    [authSession?.role, showToast]
  );

  const handleRenameFolder = useCallback(
    (folderId: string, name: string) => {
      const isAdminUser = authSession?.role === "admin";
      const now = new Date().toISOString();
      setFolders((prev) => {
        const next = prev.map((f) =>
          f.id === folderId ? { ...f, name, updatedAt: now } : f
        );
        if (!isAdminUser) {
          saveFolders(next);
        }
        return next;
      });

      if (isAdminUser) {
        void renameAdminCaseFolder(folderId, name).then((res) => {
          if (!res.ok) {
            setAdminSyncError(res.error || "Failed to rename folder in Supabase.");
          }
        });
      }
    },
    [authSession?.role]
  );

  const handleDeleteFolder = useCallback(
    (folderId: string) => {
      const isAdminUser = authSession?.role === "admin";
      setFolders((prev) => {
        const remaining = prev.filter((f) => f.id !== folderId);
        const next =
          remaining.length > 0 ? remaining : [createDefaultFolder()];
        if (!isAdminUser) {
          saveFolders(next);
        }
        return next;
      });
      setSavedCards((prev) => {
        const next = prev.filter((c) => c.folderId !== folderId);
        if (!isAdminUser) {
          saveCards(next);
        }
        return next;
      });

      if (isAdminUser) {
        void deleteAdminCaseFolder(folderId).then((res) => {
          if (!res.ok) {
            setAdminSyncError(res.error || "Failed to delete folder from Supabase.");
          }
        });
      }

      showToast("Case folder deleted.");
    },
    [authSession?.role, showToast]
  );

  const handlePivotEntity = useCallback(
    (name: string, slot: "A" | "B") => {
      if (slot === "A") {
        setEntityA(name);
      } else {
        setEntityB(name);
      }
      setActiveTab("investigate");
      window.scrollTo({ top: 0, behavior: "smooth" });
      showToast(`Pivoted "${name}" into Entity ${slot}. Ready to investigate.`);
    },
    [showToast]
  );

  const handleRunComplete = useCallback((res: InvestigateResponse) => {
    setLastFailoverActive(Boolean(res.failoverTriggered));
    setLastProviderUsed(res.providerUsed);
  }, []);

  const isAdmin = authSession?.role === "admin";
  const canViewQuotas = isAdmin || hasFullByok;

  return (
    <div className="min-h-screen flex flex-col bg-paper text-ink">
      <Masthead
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        settings={settings}
        serverKeyStatus={serverKeyStatus}
        savedCount={savedCards.length}
        lastFailoverActive={lastFailoverActive}
        lastProviderUsed={lastProviderUsed}
        authSession={authSession}
        hasFullByok={hasFullByok}
        tokenBalance={tokenBalance}
        onLogout={handleLogout}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {!hydrated ? (
          <div className="max-w-4xl mx-auto bg-surface border border-rule rounded-sm p-8 text-center">
            <p className="font-mono text-xs text-ink-subtle flex items-center justify-center gap-2">
              <Info className="w-3.5 h-3.5" />
              Loading The Decoder™ Nexus workspace…
            </p>
          </div>
        ) : !authSession ? (
          <AccessGate
            onAuthenticated={handleAuthenticated}
            externalNotice={gateNotice}
            onClearExternalNotice={() => setGateNotice(null)}
          />
        ) : activeTab === "investigate" ? (
          <InvestigateView
            settings={settings}
            folders={
              folders.length > 0 ? folders : [{ ...createDefaultFolder(), id: DEFAULT_FOLDER_ID }]
            }
            savedCards={savedCards}
            entityA={entityA}
            entityB={entityB}
            onEntityAChange={setEntityA}
            onEntityBChange={setEntityB}
            onSaveToFolder={handleSaveToFolder}
            onRemoveSaved={handleRemoveCard}
            onPivotEntity={handlePivotEntity}
            onApplyCredits={handleApplyCredits}
            onSaveByokKeys={handleSaveByokKeys}
            onOpenSettings={canViewQuotas ? () => handleSelectTab("settings") : undefined}
            onBeforeInvestigate={handleBeforeInvestigate}
            isAdmin={isAdmin}
            hasFullByok={hasFullByok}
            accessCode={authSession.code}
            tokenBalance={tokenBalance}
            onTokenBalanceUpdate={setTokenBalance}
            onCodeDeactivated={forceDeactivatedLogout}
            onRunComplete={handleRunComplete}
          />
        ) : activeTab === "case-board" ? (
          <CaseBoardView
            isAdmin={isAdmin}
            isSyncLoading={adminSyncLoading}
            syncError={adminSyncError}
            folders={folders}
            cards={savedCards}
            onCreateFolder={handleCreateFolder}
            onRenameFolder={handleRenameFolder}
            onDeleteFolder={handleDeleteFolder}
            onUpdateCardNote={handleUpdateCardNote}
            onMoveCard={handleMoveCard}
            onRemoveCard={handleRemoveCard}
            onPivotToInvestigate={handlePivotEntity}
          />
        ) : canViewQuotas ? (
          <SettingsView
            isAdmin={isAdmin}
            settings={settings}
            serverKeyStatus={serverKeyStatus}
            onUpdateSettings={updateSettings}
            onApplyCredits={handleApplyCredits}
            onResetQuota={handleResetQuota}
          />
        ) : (
          <InvestigateView
            settings={settings}
            folders={
              folders.length > 0 ? folders : [{ ...createDefaultFolder(), id: DEFAULT_FOLDER_ID }]
            }
            savedCards={savedCards}
            entityA={entityA}
            entityB={entityB}
            onEntityAChange={setEntityA}
            onEntityBChange={setEntityB}
            onSaveToFolder={handleSaveToFolder}
            onRemoveSaved={handleRemoveCard}
            onPivotEntity={handlePivotEntity}
            onApplyCredits={handleApplyCredits}
            onSaveByokKeys={handleSaveByokKeys}
            onBeforeInvestigate={handleBeforeInvestigate}
            isAdmin={false}
            hasFullByok={false}
            accessCode={authSession.code}
            tokenBalance={tokenBalance}
            onTokenBalanceUpdate={setTokenBalance}
            onCodeDeactivated={forceDeactivatedLogout}
            onRunComplete={handleRunComplete}
          />
        )}
      </main>

      <Footer />

      {/* Subtle institutional toast notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-5 right-5 z-50 max-w-sm bg-ink text-white px-4 py-2.5 rounded-sm shadow-popover flex items-center gap-2 text-xs font-medium border border-navy"
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
