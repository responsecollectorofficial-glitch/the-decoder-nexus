import { useState } from "react";
import { Database, Download, Eye, Lock, UploadCloud } from "lucide-react";
import { exportDnx, fetchSupabasePreview } from "../api";

interface VaultExportPanelProps {
  caseId: string;
  vaultPath: string;
  workerOnline: boolean;
}

export function VaultExportPanel({
  caseId,
  vaultPath,
  workerOnline,
}: VaultExportPanelProps) {
  const [preview, setPreview] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const handleExportDnx = async () => {
    setStatus("Exporting portable .dnx archive...");
    const res = await exportDnx(caseId);
    setStatus(
      res.ok
        ? `Exported ${res.path} (${res.files_count} files, SHA-256: ${String(res.package_sha256).slice(0, 12)}…)`
        : `Export failed: ${res.error}`
    );
  };

  const handlePreviewSupabase = async () => {
    const res = await fetchSupabasePreview(caseId);
    if (res.ok) {
      setPreview(JSON.stringify(res.payload, null, 2));
      setStatus("Sanitized final-board payload ready (0 raw crawl logs, 0 filtered scans).");
    } else {
      setStatus(`Preview error: ${res.error}`);
    }
  };

  return (
    <section className="bg-surface border border-rule rounded-sm p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-3">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-navy" />
          <h3 className="font-serif text-lg font-semibold text-ink">
            Vault &amp; Portable Export
          </h3>
        </div>
        <span className="font-mono text-[11px] text-ink-muted">
          SQLite WAL: {vaultPath || "nexus_vault.sqlite (offline preview)"}
        </span>
      </div>

      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          disabled={!workerOnline}
          onClick={() => void handleExportDnx()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-navy rounded-sm disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" />
          Save Case Package (.dnx)
        </button>

        <button
          type="button"
          disabled={!workerOnline}
          onClick={() => void handlePreviewSupabase()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-navy bg-paper border border-rule-strong rounded-sm hover:border-navy disabled:opacity-50"
        >
          <Eye className="w-3.5 h-3.5" />
          Preview Final-Board Payload
        </button>

        <button
          type="button"
          disabled
          title="Connect Supabase credentials and preview payload first before manual sync."
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-ink-muted bg-paper border border-rule rounded-sm opacity-70 cursor-not-allowed"
        >
          <UploadCloud className="w-3.5 h-3.5" />
          Sync Final Case Board to Supabase (Manual Only)
        </button>
      </div>

      <p className="text-[11px] text-ink-muted flex items-center gap-1.5">
        <Lock className="w-3 h-3 text-verified shrink-0" />
        Raw crawl logs, URL frontiers, X-Ray dumps, and discarded/filtered scans never leave this machine.
      </p>

      {status && (
        <p className="text-xs font-mono bg-paper border border-rule rounded-sm px-3 py-2 text-ink">
          {status}
        </p>
      )}

      {preview && (
        <pre className="text-[11px] font-mono bg-paper border border-rule rounded-sm p-3 overflow-x-auto max-h-60 text-ink">
          {preview}
        </pre>
      )}
    </section>
  );
}
