import { BRAND } from "./constants";
import type { CaseFolder, SavedProofCard } from "./types";

function sanitizeFilename(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "case-dossier";
}

function escapeCsvCell(value: string): string {
  const safe = value ?? "";
  // Prevent CSV formula injection in Excel/Sheets while preserving readable quotes
  const neutralized = /^[=+\-@\t\r]/.test(safe) ? `'${safe}` : safe;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function generateMarkdownDossier(
  folder: CaseFolder,
  cards: SavedProofCard[]
): string {
  const generated = new Date().toLocaleString("en-IN", {
    dateStyle: "long",
    timeStyle: "short",
  });

  const lines: string[] = [
    `# ${BRAND.name} — Case Dossier: ${folder.name}`,
    `> *${BRAND.subtitle}*`,
    `> *${BRAND.tagline}*`,
    "",
    `- **Generated:** ${generated}`,
    `- **Verified Proof Cards:** ${cards.length}`,
    "",
    "---",
    "",
  ];

  if (cards.length === 0) {
    lines.push("*No saved Proof Cards in this case folder.*");
  } else {
    cards.forEach((card, index) => {
      lines.push(`## ${index + 1}. ${card.title}`);
      lines.push("");
      lines.push(
        `- **Entities:** ${card.entityA} ↔ ${card.entityB}`,
        `- **Source Type:** ${card.sourceType}`,
        `- **Connection Type:** ${card.connectionType}`,
        `- **Document Date:** ${card.date}`,
        `- **Source:** [${card.sourceTitle}](${card.sourceUrl})`,
        `- **Saved On:** ${new Date(card.savedAt).toISOString().slice(0, 10)}`
      );
      if (card.pivotEntities.length > 0) {
        lines.push(`- **Pivot Entities:** ${card.pivotEntities.join(", ")}`);
      }
      lines.push("");
      lines.push("### Factual Summary");
      lines.push(card.summary);
      lines.push("");
      lines.push("### Verbatim Proof Quote");
      lines.push(`> "${card.proofQuote}"`);
      if (card.note.trim()) {
        lines.push("");
        lines.push("### Investigator Note");
        lines.push(card.note.trim());
      }
      lines.push("");
      lines.push("---");
      lines.push("");
    });
  }

  lines.push(`${BRAND.copyright} | ${BRAND.poweredBy}`);
  return lines.join("\n");
}

export function generateCsvExport(
  folder: CaseFolder,
  cards: SavedProofCard[]
): string {
  const headers = [
    "Case Folder",
    "Entity A",
    "Entity B",
    "Headline",
    "Connection Type",
    "Source Type",
    "Document Date",
    "Summary",
    "Verbatim Proof Quote",
    "Source Title",
    "Source URL",
    "Pivot Entities",
    "Investigator Note",
    "Saved At",
  ];

  const rows = cards.map((card) =>
    [
      folder.name,
      card.entityA,
      card.entityB,
      card.title,
      card.connectionType,
      card.sourceType,
      card.date,
      card.summary,
      card.proofQuote,
      card.sourceTitle,
      card.sourceUrl,
      card.pivotEntities.join("; "),
      card.note,
      card.savedAt,
    ].map(escapeCsvCell)
  );

  return [headers.map(escapeCsvCell).join(","), ...rows.map((r) => r.join(","))].join(
    "\r\n"
  );
}

function triggerDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadFolderMarkdown(
  folder: CaseFolder,
  cards: SavedProofCard[]
): void {
  const stamp = new Date().toISOString().slice(0, 10);
  const md = generateMarkdownDossier(folder, cards);
  triggerDownload(
    md,
    `decoder-nexus-${sanitizeFilename(folder.name)}-${stamp}.md`,
    "text/markdown;charset=utf-8"
  );
}

export function downloadFolderCsv(
  folder: CaseFolder,
  cards: SavedProofCard[]
): void {
  const stamp = new Date().toISOString().slice(0, 10);
  // UTF-8 BOM ensures Excel opens Unicode characters (₹, ™) cleanly
  const csv = "\uFEFF" + generateCsvExport(folder, cards);
  triggerDownload(
    csv,
    `decoder-nexus-${sanitizeFilename(folder.name)}-${stamp}.csv`,
    "text/csv;charset=utf-8"
  );
}
