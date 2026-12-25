"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Bookmark,
  BookmarkCheck,
  Calendar,
  ExternalLink,
  FolderPlus,
} from "lucide-react";
import type {
  CaseFolder,
  ConnectionType,
  ProofIntersection,
  SourceType,
} from "@/lib/types";

interface ProofCardProps {
  card: ProofIntersection;
  entityA: string;
  entityB: string;
  folders: CaseFolder[];
  savedFolderId?: string | null;
  onSaveToFolder: (card: ProofIntersection, folderId: string) => void;
  onRemoveSaved?: (cardId: string) => void;
  onPivotEntity?: (entityName: string, targetSlot: "A" | "B") => void;
}

function getSourceBadgeClass(type: SourceType): string {
  switch (type) {
    case "Gov/PDF":
    case "Court Record":
      return "bg-verified-bg text-verified border-verified-border";
    case "Independent":
      return "bg-navy-soft text-navy border-rule-strong";
    default:
      return "bg-amberwarn-bg text-amberwarn border-amberwarn-border";
  }
}

function getConnectionBadgeClass(type: ConnectionType): string {
  switch (type) {
    case "Official Filing":
    case "Direct Link":
      return "bg-navy-tint text-navy border-rule-strong";
    case "Shared Intermediary":
      return "bg-amberwarn-bg text-amberwarn border-amberwarn-border";
    default:
      return "bg-paper text-ink-muted border-rule";
  }
}

export function ProofCard({
  card,
  entityA,
  entityB,
  folders,
  savedFolderId,
  onSaveToFolder,
  onRemoveSaved,
  onPivotEntity,
}: ProofCardProps) {
  const [folderMenuOpen, setFolderMenuOpen] = useState(false);
  const [activePivot, setActivePivot] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const pivotRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setFolderMenuOpen(false);
      }
      if (pivotRef.current && !pivotRef.current.contains(e.target as Node)) {
        setActivePivot(null);
      }
    }
    if (folderMenuOpen || activePivot) {
      document.addEventListener("mousedown", handleOutsideClick);
      return () => document.removeEventListener("mousedown", handleOutsideClick);
    }
  }, [folderMenuOpen, activePivot]);

  const savedFolderName = savedFolderId
    ? folders.find((f) => f.id === savedFolderId)?.name ?? "Case Board"
    : null;

  let hostname = card.sourceTitle;
  try {
    hostname = new URL(card.sourceUrl).hostname.replace(/^www\./, "");
  } catch {
    // Keep sourceTitle fallback
  }

  const isPdfUrl = /\.pdf($|\?|#)/i.test(card.sourceUrl);
  const isOfficialDomain =
    /\.(gov|gov\.in|nic\.in|edu)\b|egazette\.gov\.in|sansad\.in|eci\.gov\.in|myneta\.info|indiankanoon\.org|usaspending\.gov/i.test(
      card.sourceUrl
    );

  return (
    <article className="print-card bg-surface border border-rule rounded-sm shadow-card hover:shadow-card-hover transition-shadow">
      {/* Top Meta Bar */}
      <div className="px-5 pt-4 pb-3 border-b border-rule flex flex-wrap items-center justify-between gap-2 bg-paper/40">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide border rounded-sm ${getSourceBadgeClass(
              card.sourceType
            )}`}
          >
            {card.sourceType}
          </span>
          {isPdfUrl && (
            <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-mono font-semibold uppercase tracking-wider border rounded-sm bg-crimson-bg text-crimson border-crimson-border">
              PDF
            </span>
          )}
          {isOfficialDomain && (
            <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-mono font-semibold uppercase tracking-wider border rounded-sm bg-verified-bg text-verified border-verified-border">
              OFFICIAL RECORD
            </span>
          )}
          <span
            className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium border rounded-sm ${getConnectionBadgeClass(
              card.connectionType
            )}`}
          >
            {card.connectionType}
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-ink-subtle font-medium">
            {entityA} <ArrowLeftRight className="w-3 h-3" /> {entityB}
          </span>
        </div>

        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-ink-muted">
          <Calendar className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
          {card.date || "Undated"}
        </span>
      </div>

      {/* Headline & Summary */}
      <div className="px-5 py-4 space-y-3.5">
        <h3 className="font-serif text-[21px] sm:text-[23px] leading-snug font-semibold text-ink">
          {card.title}
        </h3>

        <p className="text-[14.5px] leading-relaxed text-ink-muted">
          {card.summary}
        </p>

        {/* Verbatim Proof Quote */}
        <figure className="pt-1">
          <blockquote className="border-l-[3px] border-navy pl-4 py-2 bg-paper/70 pr-4">
            <p className="font-serif italic text-[15.5px] leading-relaxed text-ink">
              &ldquo;{card.proofQuote}&rdquo;
            </p>
          </blockquote>
          <figcaption className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-subtle">
            <span className="font-semibold uppercase tracking-wider text-[10px] text-navy">
              Verbatim Source Excerpt
            </span>
            <span>·</span>
            <span className="font-medium text-ink-muted truncate max-w-md">
              {card.sourceTitle}
            </span>
            <span className="font-mono text-[11px]">({hostname})</span>
          </figcaption>
        </figure>
      </div>

      {/* Bottom Action Bar */}
      <div className="px-5 py-3.5 border-t border-rule bg-paper/30 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5 no-print">
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={card.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-navy bg-surface border border-navy/30 hover:bg-navy hover:text-white rounded-sm transition-colors"
            >
              Open Original Source
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>

            {/* Save to Case Board popover */}
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setFolderMenuOpen((v) => !v)}
                aria-expanded={folderMenuOpen}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border rounded-sm transition-colors ${
                  savedFolderId
                    ? "bg-verified-bg text-verified border-verified-border hover:opacity-90"
                    : "bg-surface text-ink border-rule-strong hover:border-navy hover:text-navy"
                }`}
              >
                {savedFolderId ? (
                  <>
                    <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    Saved in {savedFolderName}
                  </>
                ) : (
                  <>
                    <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                    Save to Case Board
                  </>
                )}
              </button>

              {folderMenuOpen && (
                <div
                  role="menu"
                  aria-label="Choose Case Folder"
                  className="absolute left-0 bottom-full mb-1.5 z-30 w-60 bg-surface border border-rule-strong rounded-sm shadow-popover py-1.5"
                >
                  <div className="px-3 py-1 border-b border-rule flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-ink-subtle">
                    <FolderPlus className="w-3.5 h-3.5" />
                    Select Case Folder
                  </div>
                  <div className="max-h-52 overflow-y-auto py-1">
                    {folders.map((folder) => {
                      const isCurrent = savedFolderId === folder.id;
                      return (
                        <button
                          key={folder.id}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            onSaveToFolder(card, folder.id);
                            setFolderMenuOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-paper transition-colors ${
                            isCurrent ? "font-semibold text-verified" : "text-ink"
                          }`}
                        >
                          <span className="truncate">{folder.name}</span>
                          {isCurrent && (
                            <span className="font-mono text-[10px]">Saved</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {savedFolderId && onRemoveSaved && (
                    <button
                      type="button"
                      onClick={() => {
                        onRemoveSaved(card.id);
                        setFolderMenuOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 text-xs text-crimson border-t border-rule hover:bg-crimson-bg transition-colors"
                    >
                      Remove from Case Board
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Printable URL fallback */}
        <p className="print-only text-[11px] font-mono text-ink-muted">
          Source URL: <span className="print-url">{card.sourceUrl}</span>
        </p>

        {/* Pivot Entities */}
        {card.pivotEntities.length > 0 && onPivotEntity && (
          <div
            ref={pivotRef}
            className="flex flex-wrap items-center gap-2 pt-1 border-t border-rule/70 no-print"
          >
            <span className="text-[11px] font-mono uppercase tracking-wider text-ink-subtle font-medium">
              Pivot Trail:
            </span>
            {card.pivotEntities.map((pivot) => {
              const isOpen = activePivot === pivot;
              return (
                <div key={pivot} className="relative">
                  <button
                    type="button"
                    onClick={() => setActivePivot(isOpen ? null : pivot)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-sm border transition-colors ${
                      isOpen
                        ? "bg-navy text-white border-navy"
                        : "bg-surface text-navy border-rule-strong hover:border-navy hover:bg-navy-tint"
                    }`}
                  >
                    <ArrowLeftRight className="w-3 h-3" aria-hidden="true" />
                    {pivot}
                  </button>

                  {isOpen && (
                    <div
                      role="menu"
                      aria-label={`Pivot ${pivot}`}
                      className="absolute left-0 bottom-full mb-1.5 z-30 w-48 bg-surface border border-rule-strong rounded-sm shadow-popover py-1"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onPivotEntity(pivot, "A");
                          setActivePivot(null);
                        }}
                        className="w-full text-left px-3 py-1.5 text-xs text-ink hover:bg-paper transition-colors"
                      >
                        Swap into <strong className="text-navy">Entity A</strong>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onPivotEntity(pivot, "B");
                          setActivePivot(null);
                        }}
                        className="w-full text-left px-3 py-1.5 text-xs text-ink hover:bg-paper transition-colors"
                      >
                        Swap into <strong className="text-navy">Entity B</strong>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </article>
  );
}
