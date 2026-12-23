"""Strict Supabase Final-Case-Board-Only Sanitizer.

Guarantees that OPTIONAL, USER-TRIGGERED Supabase sync uploads ONLY:
  - executive_summary
  - graded_evidence_index (Tier 1 & Tier 2 verified citations only)
  - verified_timeline (Tier 1 & Tier 2 only)
  - graph_summary (counts & bridge count, zero raw dump)
  - contradiction_summary
  - unverified_gaps

Raw crawl logs, URL frontiers, X-Ray receipts, embedded links, metadata dumps,
and discarded/filtered scans NEVER leave the machine.
"""

from __future__ import annotations

from typing import Any

from .models import EvidenceTier, FinalCaseBoardPayload, GradedCitation
from .synthesis import build_local_dry_run_summary
from .vault import LocalVault

FORBIDDEN_KEYS = frozenset(
    {
        "crawl_frontier",
        "frontier",
        "raw_bytes",
        "raw_pdf",
        "metadata_anomalies",
        "embedded_links",
        "block_queue",
        "circuit_breakers",
        "filter_reason",
        "xray_receipts",
        "raw_crawl_logs",
    }
)


def build_final_board_payload(
    vault: LocalVault,
    case_id: str,
    executive_summary: str | None = None,
) -> FinalCaseBoardPayload:
    cases = [c for c in vault.list_cases() if c.case_id == case_id]
    if not cases:
        raise ValueError(f"Case not found: {case_id}")
    brief = cases[0]

    all_receipts = vault.list_receipts(case_id)
    verified_receipts = [
        r
        for r in all_receipts
        if r.tier in (EvidenceTier.TIER_1_PRIMARY, EvidenceTier.TIER_2_CORROBORATED)
    ]

    summary_info = build_local_dry_run_summary(brief.title, all_receipts)
    exec_text = (executive_summary or str(summary_info["executive_summary"])).strip()

    citations = [
        GradedCitation(
            receipt_id=r.receipt_id,
            title=r.metadata.get("Title") or r.domain or r.url,
            url=r.url,
            tier=r.tier,
            sha256=r.sha256,
            page_count=r.page_count,
            excerpt=r.excerpts[0].text[:280] if r.excerpts else "",
        )
        for r in verified_receipts
    ]

    verified_timeline = [
        t
        for t in vault.list_timeline(case_id)
        if t.tier in (EvidenceTier.TIER_1_PRIMARY, EvidenceTier.TIER_2_CORROBORATED)
    ]

    nodes = vault.list_nodes(case_id)
    edges = vault.list_edges(case_id)
    contradictions = vault.list_contradictions(case_id)

    payload = FinalCaseBoardPayload(
        case_id=brief.case_id,
        title=brief.title,
        executive_summary=exec_text,
        graded_evidence_index=citations,
        verified_timeline=verified_timeline,
        graph_summary={
            "entity_count": len(nodes),
            "edge_count": len(edges),
            "tier_1_count": sum(1 for r in verified_receipts if r.tier == EvidenceTier.TIER_1_PRIMARY),
            "tier_2_count": sum(1 for r in verified_receipts if r.tier == EvidenceTier.TIER_2_CORROBORATED),
        },
        contradiction_summary=[
            {"kind": c.kind, "severity": c.severity, "detail": c.detail}
            for c in contradictions
        ],
        unverified_gaps=list(summary_info["unverified_gaps"]),
    )

    assert_no_forbidden_fields(payload.model_dump())
    return payload


def assert_no_forbidden_fields(obj: Any, path: str = "$") -> None:
    """Recursively verifies zero raw crawl logs, frontiers, or filtered dumps exist."""
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k in FORBIDDEN_KEYS:
                raise ValueError(f"FORBIDDEN_FIELD_IN_SUPABASE_PAYLOAD: {path}.{k}")
            if k == "tier" and v == EvidenceTier.FILTERED_REVIEWED.value:
                raise ValueError(f"FILTERED_ITEM_LEAKED_TO_SUPABASE_PAYLOAD: {path}")
            assert_no_forbidden_fields(v, f"{path}.{k}")
    elif isinstance(obj, list):
        for idx, item in enumerate(obj):
            assert_no_forbidden_fields(item, f"{path}[{idx}]")
