"use client";

import { useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Calendar,
  Check,
  Cloud,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderPlus,
  HardDrive,
  Loader2,
  Pencil,
  Printer,
  Trash2,
  X,
} from "lucide-react";
import { BRAND } from "@/lib/constants";
import { downloadFolderCsv, downloadFolderMarkdown } from "@/lib/export";
import type { CaseFolder, SavedProofCard } from "@/lib/types";

interface CaseBoardViewProps {
  isAdmin: boolean;
  isSyncLoading?: boolean;
  syncError?: string | null;
  folders: CaseFolder[];
  cards: SavedProofCard[];
  onCreateFolder: (name: string) => void;
  onRenameFolder: (folderId: string, name: string) => void;
  onDeleteFolder: (folderId: string) => void;
  onUpdateCardNote: (cardId: string, note: string) => void;
  onMoveCard: (cardId: string, targetFolderId: string) => void;
  onRemoveCard: (cardId: string) => void;
  onPivotToInvestigate: (entityName: string, slot: "A" | "B") => void;
}

export function CaseBoardView({
  isAdmin,
  isSyncLoading = false,
  syncError = null,
  folders,
  cards,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onUpdateCardNote,
  onMoveCard,
  onRemoveCard,
  onPivotToInvestigate,
}: CaseBoardViewProps) {
  const [activeFolderId, setActiveFolderId] = useState<string>(
    folders[0]?.id ?? ""
  );
  const [newFolderName, setNewFolderName] = useState("");
  const [showNewFolder, setShowNewFolder] = useState(false);

  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState("");
  const [confirmDeleteFolderId, setConfirmDeleteFolderId] = useState<string | null>(
    null
  );

  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [savedNoteId, setSavedNoteId] = useState<string | null>(null);
  const [confirmDeleteCardId, setConfirmDeleteCardId] = useState<string | null>(
    null
  );

  const activeFolder = useMemo(
    () => folders.find((f) => f.id === activeFolderId) ?? folders[0],
    [folders, activeFolderId]
  );

  const folderCards = useMemo(
    () =>
      activeFolder
        ? cards
            .filter((c) => c.folderId === activeFolder.id)
            .sort(
              (a, b) =>
                new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime()
            )
        : [],
    [cards, activeFolder]
  );

  const countByFolder = useMemo(() => {
    const map = new Map<string, number>();
    cards.forEach((c) => map.set(c.folderId, (map.get(c.folderId) ?? 0) + 1));
    return map;
  }, [cards]);

  const handleAddFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    onCreateFolder(trimmed);
    setNewFolderName("");
    setShowNewFolder(false);
  };

  const handleSaveRename = (folderId: string) => {
    const trimmed = editingFolderName.trim();
    if (trimmed) {
      onRenameFolder(folderId, trimmed);
    }
    setEditingFolderId(null);
    setEditingFolderName("");
  };

  const handleCommitNote = (cardId: string) => {
    const val = draftNotes[cardId];
    if (typeof val !== "string") return;
    onUpdateCardNote(cardId, val);
    setSavedNoteId(cardId);
    setTimeout(() => setSavedNoteId((prev) => (prev === cardId ? null : prev)), 1500);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="print-container space-y-6">
      {/* Official Print-Only Newsroom Dossier Header */}
      <div className="print-only border-b-2 border-navy pb-4 mb-6">
        <div className="flex items-center justify-between text-[9px] uppercase tracking-[0.14em] text-ink-muted mb-2">
          <span>{BRAND.ribbonLeft}</span>
          <span>{BRAND.ribbonRight}</span>
        </div>
        <h1 className="font-serif text-3xl font-bold text-ink">{BRAND.name}</h1>
        <p className="text-xs text-ink-muted mt-0.5">{BRAND.subtitle}</p>
        {activeFolder && (
          <div className="mt-4 pt-3 border-t border-rule flex items-center justify-between text-xs">
            <span>
              <strong>Case Dossier:</strong> {activeFolder.name}
            </span>
            <span className="font-mono text-ink-muted">
              {folderCards.length} Proof Card{folderCards.length === 1 ? "" : "s"} ·
              Printed {new Date().toLocaleDateString("en-IN", { dateStyle: "medium" })}
            </span>
          </div>
        )}
      </div>

      {/* Screen Header */}
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-navy font-semibold">
              {isAdmin
                ? "Cloud Case Archive · Admin Vault"
                : "Local Browser Storage · Device Only"}
            </p>
            {isAdmin && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-medium bg-verified-bg text-verified border border-verified-border rounded-sm">
                <Cloud className="w-3 h-3 shrink-0" aria-hidden="true" />
                Synced to Supabase (Admin only)
              </span>
            )}
          </div>
          <h2 className="mt-1 font-serif text-2xl sm:text-[28px] font-semibold text-ink tracking-tight">
            Case Board &amp; Evidence Dossiers
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Organize saved Proof Cards into case folders, record private research notes, and export article-ready dossiers.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNewFolder((v) => !v)}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-navy hover:bg-navy-hover rounded-sm transition-colors self-start sm:self-end"
        >
          <FolderPlus className="w-3.5 h-3.5" />
          New Case Folder
        </button>
      </div>

      {/* Role-specific storage banner */}
      {!isAdmin && (
        <div
          role="note"
          className="no-print flex items-start gap-3 px-4 py-3.5 bg-paper border border-rule-strong rounded-sm text-xs text-ink-muted"
        >
          <HardDrive className="w-4 h-4 text-navy shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1 leading-relaxed">
            <p className="text-ink font-medium">
              Stored in local browser storage only. Dossiers on this device are not synced to the cloud or shared across devices.
            </p>
            <p>
              Subscriber Pro (with cloud-synced Case Board storage) is coming soon.
            </p>
          </div>
        </div>
      )}

      {isAdmin && isSyncLoading && (
        <div className="no-print flex items-center gap-2 px-4 py-2.5 bg-surface border border-rule rounded-sm text-xs font-mono text-ink-muted">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-navy" />
          Loading Admin dossiers from Supabase…
        </div>
      )}

      {isAdmin && syncError && (
        <div
          role="alert"
          className="no-print px-4 py-3 bg-crimson-bg border border-crimson-border rounded-sm text-xs text-crimson"
        >
          <strong>Supabase sync error:</strong> {syncError}
        </div>
      )}

      {/* New Folder Inline Form */}
      {showNewFolder && (
        <form
          onSubmit={handleAddFolder}
          className="no-print bg-surface border border-rule rounded-sm shadow-card p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
        >
          <input
            type="text"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="e.g., Infrastructure Tender Probe 2026"
            autoFocus
            className="flex-1 px-3 py-2 text-sm bg-paper/50 border border-rule-strong rounded-sm text-ink focus:bg-surface focus:border-navy"
          />
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-navy hover:bg-navy-hover rounded-sm"
            >
              Create Folder
            </button>
            <button
              type="button"
              onClick={() => {
                setShowNewFolder(false);
                setNewFolderName("");
              }}
              className="px-3 py-2 text-xs font-medium text-ink-muted border border-rule rounded-sm hover:text-ink"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Main Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Folders Sidebar */}
        <aside className="no-print lg:col-span-3 bg-surface border border-rule rounded-sm shadow-card overflow-hidden">
          <div className="px-4 py-3 border-b border-rule bg-paper/60">
            <h3 className="text-[11px] font-mono uppercase tracking-wider font-semibold text-ink-muted">
              Case Folders ({folders.length})
            </h3>
          </div>
          <ul className="divide-y divide-rule">
            {folders.map((folder) => {
              const isSelected = activeFolder?.id === folder.id;
              const isEditing = editingFolderId === folder.id;
              const isConfirmDelete = confirmDeleteFolderId === folder.id;
              const count = countByFolder.get(folder.id) ?? 0;

              return (
                <li
                  key={folder.id}
                  className={`p-2.5 transition-colors ${
                    isSelected ? "bg-navy-soft" : "hover:bg-paper/70"
                  }`}
                >
                  {isEditing ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={editingFolderName}
                        onChange={(e) => setEditingFolderName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleSaveRename(folder.id);
                          if (e.key === "Escape") setEditingFolderId(null);
                        }}
                        autoFocus
                        className="flex-1 min-w-0 px-2 py-1 text-xs bg-surface border border-navy rounded-sm text-ink"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveRename(folder.id)}
                        aria-label="Save folder name"
                        className="p-1 text-verified hover:bg-verified-bg rounded-sm"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingFolderId(null)}
                        aria-label="Cancel rename"
                        className="p-1 text-ink-subtle hover:text-ink rounded-sm"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : isConfirmDelete ? (
                    <div className="space-y-2 p-1">
                      <p className="text-[11px] text-crimson font-medium leading-snug">
                        Delete &ldquo;{folder.name}&rdquo; and its {count} saved card
                        {count === 1 ? "" : "s"}?
                      </p>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteFolder(folder.id);
                            setConfirmDeleteFolderId(null);
                            if (activeFolder?.id === folder.id) {
                              const next = folders.find((f) => f.id !== folder.id);
                              if (next) setActiveFolderId(next.id);
                            }
                          }}
                          className="px-2 py-1 text-[11px] font-semibold bg-crimson text-white rounded-sm"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteFolderId(null)}
                          className="px-2 py-1 text-[11px] text-ink-muted border border-rule bg-surface rounded-sm"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveFolderId(folder.id)}
                        className="flex-1 min-w-0 flex items-center gap-2 text-left py-0.5"
                      >
                        <Folder
                          className={`w-4 h-4 shrink-0 ${
                            isSelected ? "text-navy" : "text-ink-subtle"
                          }`}
                        />
                        <span
                          className={`text-[13px] truncate ${
                            isSelected
                              ? "font-semibold text-navy"
                              : "font-medium text-ink"
                          }`}
                        >
                          {folder.name}
                        </span>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="font-mono text-[10px] px-1.5 py-0.5 bg-surface border border-rule rounded-sm text-ink-muted">
                          {count}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingFolderId(folder.id);
                            setEditingFolderName(folder.name);
                          }}
                          aria-label={`Rename ${folder.name}`}
                          className="p-1 text-ink-subtle hover:text-navy rounded-sm"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        {folders.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteFolderId(folder.id)}
                            aria-label={`Delete ${folder.name}`}
                            className="p-1 text-ink-subtle hover:text-crimson rounded-sm"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </aside>

        {/* Active Folder Panel */}
        <div className="lg:col-span-9 space-y-4">
          {activeFolder && (
            <>
              {/* Export Toolbar */}
              <div className="no-print bg-surface border border-rule rounded-sm shadow-card px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h3 className="font-serif text-xl font-semibold text-ink">
                    {activeFolder.name}
                  </h3>
                  <p className="text-xs font-mono text-ink-muted">
                    {folderCards.length} saved Proof Card
                    {folderCards.length === 1 ? "" : "s"}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={folderCards.length === 0}
                    onClick={() => downloadFolderMarkdown(activeFolder, folderCards)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-ink bg-paper border border-rule-strong rounded-sm hover:border-navy hover:text-navy disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Export Markdown (.md)
                  </button>
                  <button
                    type="button"
                    disabled={folderCards.length === 0}
                    onClick={() => downloadFolderCsv(activeFolder, folderCards)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-ink bg-paper border border-rule-strong rounded-sm hover:border-navy hover:text-navy disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Export CSV (.csv)
                  </button>
                  <button
                    type="button"
                    disabled={folderCards.length === 0}
                    onClick={handlePrint}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-navy hover:bg-navy-hover rounded-sm disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print / Save PDF
                  </button>
                </div>
              </div>

              {/* Empty Folder State */}
              {folderCards.length === 0 ? (
                <div className="bg-surface border border-rule rounded-sm shadow-card p-10 text-center space-y-2">
                  <Download className="w-6 h-6 text-ink-subtle mx-auto" />
                  <h4 className="font-serif text-lg font-semibold text-ink">
                    This case folder is empty
                  </h4>
                  <p className="text-sm text-ink-muted max-w-md mx-auto">
                    Run a search on the Investigate tab and click{" "}
                    <strong>Save to Case Board</strong> on any verified Proof Card to build your dossier.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {folderCards.map((card) => {
                    const noteValue =
                      card.id in draftNotes ? draftNotes[card.id] : card.note;
                    const isDirty =
                      card.id in draftNotes && draftNotes[card.id] !== card.note;

                    return (
                      <article
                        key={card.id}
                        className="print-card bg-surface border border-rule rounded-sm shadow-card overflow-hidden"
                      >
                        <div className="px-5 py-3 border-b border-rule bg-paper/50 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide border rounded-sm bg-verified-bg text-verified border-verified-border">
                              {card.sourceType}
                            </span>
                            <span className="px-2 py-0.5 text-[11px] font-medium border rounded-sm bg-navy-tint text-navy border-rule-strong">
                              {card.connectionType}
                            </span>
                            <span className="text-[11px] text-ink-muted font-medium">
                              {card.entityA} ↔ {card.entityB}
                            </span>
                          </div>
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-muted">
                            <Calendar className="w-3 h-3" />
                            {card.date}
                          </span>
                        </div>

                        <div className="px-5 py-4 space-y-3">
                          <h4 className="font-serif text-xl font-semibold text-ink">
                            {card.title}
                          </h4>
                          <p className="text-sm leading-relaxed text-ink-muted">
                            {card.summary}
                          </p>
                          <blockquote className="border-l-[3px] border-navy pl-4 py-2 bg-paper/70 pr-4">
                            <p className="font-serif italic text-[15px] leading-relaxed text-ink">
                              &ldquo;{card.proofQuote}&rdquo;
                            </p>
                          </blockquote>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                            <span className="font-medium text-ink">
                              {card.sourceTitle}
                            </span>
                            <a
                              href={card.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="no-print inline-flex items-center gap-1 text-navy hover:underline"
                            >
                              Open Original Source
                              <ExternalLink className="w-3 h-3" />
                            </a>
                            <span className="print-only font-mono text-[10px] print-url">
                              — {card.sourceUrl}
                            </span>
                          </div>

                          {/* Private Research Note */}
                          <div className="pt-3 border-t border-rule/80">
                            <div className="flex items-center justify-between mb-1.5">
                              <label
                                htmlFor={`note-${card.id}`}
                                className="text-[11px] font-mono uppercase tracking-wider font-semibold text-navy"
                              >
                                Investigator Note
                              </label>
                              <div className="no-print flex items-center gap-2">
                                {savedNoteId === card.id && (
                                  <span className="text-[11px] text-verified font-medium inline-flex items-center gap-1">
                                    <Check className="w-3 h-3" /> Saved
                                  </span>
                                )}
                                {isDirty && (
                                  <button
                                    type="button"
                                    onClick={() => handleCommitNote(card.id)}
                                    className="text-[11px] font-semibold text-navy hover:underline"
                                  >
                                    Save note
                                  </button>
                                )}
                              </div>
                            </div>
                            <textarea
                              id={`note-${card.id}`}
                              rows={2}
                              value={noteValue}
                              onChange={(e) =>
                                setDraftNotes((prev) => ({
                                  ...prev,
                                  [card.id]: e.target.value,
                                }))
                              }
                              onBlur={() => handleCommitNote(card.id)}
                              placeholder="Add a short private research note, cross-reference ID, or FOIA follow-up..."
                              className="no-print w-full px-3 py-2 text-xs leading-relaxed bg-paper/50 border border-rule rounded-sm text-ink placeholder:text-ink-subtle/70 focus:bg-surface focus:border-navy resize-y"
                            />
                            {card.note.trim() && (
                              <p className="print-only text-xs text-ink-muted bg-paper p-2 border border-rule">
                                {card.note}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Card Footer Controls */}
                        <div className="no-print px-5 py-3 border-t border-rule bg-paper/30 flex flex-wrap items-center justify-between gap-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            {card.pivotEntities.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  onPivotToInvestigate(card.pivotEntities[0], "B")
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-navy border border-rule-strong rounded-sm bg-surface hover:bg-navy-tint"
                              >
                                <ArrowLeftRight className="w-3 h-3" />
                                Pivot: {card.pivotEntities[0]}
                              </button>
                            )}

                            {folders.length > 1 && (
                              <label className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted">
                                <span>Move to:</span>
                                <select
                                  value={card.folderId}
                                  onChange={(e) =>
                                    onMoveCard(card.id, e.target.value)
                                  }
                                  className="px-2 py-1 text-[11px] bg-surface border border-rule-strong rounded-sm text-ink"
                                >
                                  {folders.map((f) => (
                                    <option key={f.id} value={f.id}>
                                      {f.name}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            )}
                          </div>

                          {isAdmin ? (
                            confirmDeleteCardId === card.id ? (
                              <div className="inline-flex items-center gap-2">
                                <span className="text-[11px] font-medium text-crimson">
                                  Delete from Supabase?
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onRemoveCard(card.id);
                                    setConfirmDeleteCardId(null);
                                  }}
                                  className="px-2.5 py-1 text-[11px] font-semibold text-white bg-crimson rounded-sm hover:opacity-90"
                                >
                                  Confirm Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteCardId(null)}
                                  className="px-2 py-1 text-[11px] text-ink-muted border border-rule bg-surface rounded-sm"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCardId(card.id)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-crimson border border-crimson-border rounded-sm bg-surface hover:bg-crimson-bg transition-colors"
                              >
                                <Trash2 className="w-3 h-3" />
                                Delete Permanently
                              </button>
                            )
                          ) : (
                            <button
                              type="button"
                              onClick={() => onRemoveCard(card.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-crimson border border-rule rounded-sm bg-surface hover:bg-crimson-bg hover:border-crimson-border transition-colors"
                            >
                              <Trash2 className="w-3 h-3" />
                              Remove Card
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Official Print-Only Footer */}
      <footer className="print-only mt-8 pt-3 border-t border-navy text-[10px] text-ink-muted flex items-center justify-between">
        <span className="font-serif italic text-ink">{BRAND.tagline}</span>
        <span>{BRAND.copyright}</span>
        <span>{BRAND.poweredBy}</span>
      </footer>
    </div>
  );
}
