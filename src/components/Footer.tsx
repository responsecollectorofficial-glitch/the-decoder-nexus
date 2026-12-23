import Link from "next/link";
import { BRAND } from "@/lib/constants";

export function Footer() {
  return (
    <footer className="mt-auto border-t border-rule bg-surface no-print">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-ink-muted">
        <p className="font-serif italic text-ink">{BRAND.tagline}</p>
        <p className="font-medium text-ink text-center">{BRAND.copyright}</p>
        <div className="flex items-center gap-3">
          <Link
            href="/hub"
            className="text-navy font-medium hover:underline underline-offset-2"
          >
            Platform Hub &amp; Pro
          </Link>
          <span className="text-rule-strong">•</span>
          <p className="small-caps-ribbon text-[11px] font-semibold text-ink-muted">
            {BRAND.poweredBy}
          </p>
        </div>
      </div>
    </footer>
  );
}
