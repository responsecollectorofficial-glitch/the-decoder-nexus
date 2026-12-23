"""Bounded Synthesis Layer with Hard API Cost Ceiling.

Discovery, crawling, OCR, deduplication, entity extraction, and graph construction
run 100% locally. Synthesis is strictly capped at 1-2 bounded passes over pre-scored
excerpts, with a deterministic zero-cost dry-run local fallback.
"""

from __future__ import annotations

from dataclasses import dataclass
from .models import EvidenceTier, XRayReceipt


@dataclass
class SynthesisBudget:
    max_passes: int = 2
    max_input_chars: int = 24000
    passes_used: int = 0


def build_local_dry_run_summary(
    case_title: str,
    receipts: list[XRayReceipt],
    budget: SynthesisBudget | None = None,
) -> dict[str, object]:
    """Deterministic zero-API-burn executive summary strictly grounded in X-Ray receipts."""
    tier1 = [r for r in receipts if r.tier == EvidenceTier.TIER_1_PRIMARY]
    tier2 = [r for r in receipts if r.tier == EvidenceTier.TIER_2_CORROBORATED]
    tier3 = [r for r in receipts if r.tier == EvidenceTier.TIER_3_UNVERIFIED]
    filtered = [r for r in receipts if r.tier == EvidenceTier.FILTERED_REVIEWED]

    gaps: list[str] = []
    if not tier1:
        gaps.append("UNVERIFIED / MISSING RECORD: No Tier-1 primary government/court PDFs matched all criteria yet.")
    if any(r.ocr_used for r in receipts):
        gaps.append("Note: Some scanned PDFs relied on local OCR; visually verify figures against pinned originals.")

    lines = [
        f"Case: {case_title}",
        f"Analyzed Records: {len(receipts)} total ({len(tier1)} Tier-1, {len(tier2)} Tier-2, {len(tier3)} Tier-3, {len(filtered)} Filtered).",
        f"SSD Hygiene: {sum(1 for r in receipts if r.raw_bytes_evicted)} PDFs evicted from RAM; {sum(1 for r in receipts if r.pinned_local_path)} pinned locally.",
    ]

    if tier1:
        lines.append("Top Primary Records:")
        for r in tier1[:5]:
            excerpt = r.excerpts[0].text[:180] if r.excerpts else "(See receipt metadata)"
            lines.append(f"- [{r.sha256[:10]}] {r.url} — {excerpt}")

    return {
        "mode": "LOCAL_DRY_RUN",
        "passes_used": budget.passes_used if budget else 0,
        "max_passes": budget.max_passes if budget else 2,
        "executive_summary": "\n".join(lines),
        "unverified_gaps": gaps,
    }
