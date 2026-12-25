import { ExternalLink, ShieldAlert, X } from "lucide-react";
import type { BlockItem } from "../types";

interface CaptchaQueueModalProps {
  open: boolean;
  items: BlockItem[];
  onClose: () => void;
  onResolve: (item: BlockItem) => void;
  onSkip: (domain: string) => void;
}

export function CaptchaQueueModal({
  open,
  items,
  onClose,
  onResolve,
  onSkip,
}: CaptchaQueueModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/35 p-4">
      <div className="w-full max-w-lg bg-surface border border-rule-strong rounded-sm shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-rule bg-paper flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amberwarn" />
            <h2 className="font-serif text-lg font-semibold text-ink">
              Block / CAPTCHA Queue ({items.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-ink-muted hover:text-ink"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 max-h-[60vh] overflow-y-auto">
          {items.length === 0 ? (
            <p className="text-xs text-ink-muted text-center py-6">
              No blocked or CAPTCHA-gated domains in this case.
            </p>
          ) : (
            items.map((item) => (
              <div
                key={item.block_id}
                className="border border-rule rounded-sm p-3.5 bg-paper/50 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-semibold text-ink">{item.domain}</span>
                  <span className="font-mono text-[10px] px-1.5 py-0.5 bg-amberwarn-bg text-amberwarn border border-amberwarn-border rounded-sm">
                    {item.http_status ?? "BLOCK"}
                  </span>
                </div>
                <p className="text-[11px] text-ink-muted break-all">{item.reason}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onResolve(item)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-navy rounded-sm"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Resolve in Mini-Window
                  </button>
                  <button
                    type="button"
                    onClick={() => onSkip(item.domain)}
                    className="px-2.5 py-1 text-[11px] font-medium text-crimson border border-crimson-border rounded-sm bg-surface"
                  >
                    Skip Domain
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
