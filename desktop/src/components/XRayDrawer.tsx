import { AlertTriangle, ExternalLink, Pin, RefreshCw, X } from "lucide-react";
import type { XRayReceipt } from "../types";

interface XRayDrawerProps {
  receipt: XRayReceipt | null;
  onClose: () => void;
  onFollowOn: (receipt: XRayReceipt) => void;
}

export function XRayDrawer({ receipt, onClose, onFollowOn }: XRayDrawerProps) {
  if (!receipt) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-ink/30">
      <aside className="w-full max-w-xl bg-surface border-l border-rule-strong h-full overflow-y-auto p-6 space-y-5 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-rule pb-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-navy font-semibold">
              Forensic X-Ray Inspector · {receipt.receipt_id}
            </p>
            <h2 className="font-serif text-xl font-semibold text-ink mt-0.5 break-all">
              {receipt.metadata.Title || receipt.domain}
            </h2>
            <a
              href={receipt.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-mono text-navy hover:underline mt-1 break-all"
            >
              {receipt.url}
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close X-Ray Drawer"
            className="p-1.5 border border-rule rounded-sm text-ink-muted hover:text-ink"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Receipt Facts */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
          {[
            ["Tier", receipt.tier.replaceAll("_", " ")],
            ["HTTP / Bytes", `${receipt.http_status ?? "n/a"} · ${receipt.byte_size} B`],
            ["Pages / OCR", `${receipt.page_count}p · ${receipt.ocr_used ? `${receipt.ocr_pages} OCR` : "Text"}`],
            ["RAM Status", receipt.raw_bytes_evicted ? "Evicted (Zero Bloat)" : "Pinned Locally"],
            ["Hop / Track", `Hop ${receipt.hop} · ${receipt.track}`],
            ["Score", String(receipt.total_score)],
          ].map(([k, v]) => (
            <div key={k} className="bg-paper border border-rule rounded-sm p-2.5">
              <span className="block font-mono text-[10px] uppercase text-ink-subtle">{k}</span>
              <span className="font-semibold text-ink">{v}</span>
            </div>
          ))}
        </div>

        <div className="bg-paper border border-rule rounded-sm p-3 text-xs space-y-1">
          <span className="font-mono text-[10px] uppercase text-ink-subtle font-semibold">
            SHA-256 Fingerprint
          </span>
          <p className="font-mono text-[11px] break-all text-ink">{receipt.sha256}</p>
          {receipt.filter_reason && (
            <p className="text-crimson font-medium pt-1">
              Filter Reason: {receipt.filter_reason}
            </p>
          )}
        </div>

        {/* Metadata Anomalies */}
        {receipt.metadata_anomalies.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-mono uppercase tracking-wider font-semibold text-amberwarn flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              Metadata Anomalies ({receipt.metadata_anomalies.length})
            </h3>
            {receipt.metadata_anomalies.map((a) => (
              <div
                key={a.code}
                className="bg-amberwarn-bg border border-amberwarn-border rounded-sm p-3 text-xs text-amberwarn"
              >
                <strong className="font-mono">{a.code}</strong>: {a.detail}
              </div>
            ))}
          </div>
        )}

        {/* Excerpts */}
        {receipt.excerpts.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-mono uppercase tracking-wider font-semibold text-navy">
              Page-Indexed Excerpts
            </h3>
            {receipt.excerpts.map((ex, idx) => (
              <blockquote
                key={idx}
                className="border-l-2 border-navy pl-3 py-2 bg-paper text-xs text-ink"
              >
                <span className="font-mono text-[10px] text-ink-subtle block mb-1">
                  Page {ex.page} · offset {ex.offset} · matched: {ex.matched_terms.join(", ")}
                </span>
                <span className="font-serif italic text-sm">&ldquo;{ex.text}&rdquo;</span>
              </blockquote>
            ))}
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-wrap gap-2 pt-3 border-t border-rule">
          <button
            type="button"
            onClick={() => onFollowOn(receipt)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-navy hover:bg-navy-hover rounded-sm"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Follow On / Re-Fetch
          </button>
          <button
            type="button"
            onClick={() => onFollowOn(receipt)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-navy bg-surface border border-rule-strong rounded-sm hover:border-navy"
          >
            <Pin className="w-3.5 h-3.5" />
            Pin / Save PDF Locally
          </button>
        </div>
      </aside>
    </div>
  );
}
