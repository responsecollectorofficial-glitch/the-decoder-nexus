"""Local Intelligence Engine:
- Syndicate / copy-paste deduplication (SimHash 64-bit + rapidfuzz clustering)
- Tender-to-Entity Pivot & ID extraction
- Amendment / Corrigendum Diffing
- Temporal & Sequence Anomaly Detection
- 2-hop / 3-hop Bridge Detector (intermediaries connecting target entities)
- Claim-vs-Record Contradiction Engine
- Wayback CDX Snapshot Diff helper URL builder
"""

from __future__ import annotations

import difflib
import hashlib
import re
from collections import deque
from dataclasses import dataclass
from typing import Iterable

from .models import ContradictionFlag, EntityEdge, EntityNode, EvidenceTier, XRayReceipt


# -- Syndicate / Copy-Paste Deduplication (SimHash + Fuzzy) -------------------

def _tokenize(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]{3,}", (text or "").lower())


def compute_simhash64(text: str) -> int:
    tokens = _tokenize(text)
    if not tokens:
        return 0
    weights = [0] * 64
    for tok in tokens:
        h = int(hashlib.blake2b(tok.encode("utf-8"), digest_size=8).hexdigest(), 16)
        for bit in range(64):
            weights[bit] += 1 if (h >> bit) & 1 else -1
    out = 0
    for bit in range(64):
        if weights[bit] > 0:
            out |= 1 << bit
    return out


def hamming_distance(a: int, b: int) -> int:
    return (a ^ b).bit_count()


def _fuzzy_similarity(a: str, b: str) -> float:
    try:
        from rapidfuzz import fuzz  # type: ignore

        return float(fuzz.token_set_ratio(a, b))
    except ImportError:
        return difflib.SequenceMatcher(None, a.lower(), b.lower()).ratio() * 100.0


def cluster_syndicated_texts(
    docs: list[tuple[str, str]],
    max_hamming: int = 10,
    min_fuzzy: float = 82.0,
) -> dict[str, str]:
    """Groups mirrored press releases / copy-paste articles so 5 copies != 5 confirmations.

    docs: [(doc_id, text)]
    Returns: {doc_id: cluster_id}
    """
    clusters: list[tuple[str, int, str]] = []  # (cluster_id, simhash, sample_text)
    mapping: dict[str, str] = {}

    for doc_id, text in docs:
        sig = compute_simhash64(text)
        sample = text[:2000]
        assigned: str | None = None
        for cid, c_sig, c_sample in clusters:
            if hamming_distance(sig, c_sig) <= max_hamming or _fuzzy_similarity(sample, c_sample) >= min_fuzzy:
                assigned = cid
                break
        if assigned is None:
            assigned = f"CL-{len(clusters) + 1:03d}"
            clusters.append((assigned, sig, sample))
        mapping[doc_id] = assigned
    return mapping


# -- Amendment / Corrigendum Diffing ------------------------------------------

def diff_amendment_clauses(original_text: str, revised_text: str) -> dict[str, object]:
    """Highlights material deltas between tender/policy revisions or corrigendums."""
    orig_lines = [l.strip() for l in original_text.splitlines() if l.strip()]
    rev_lines = [l.strip() for l in revised_text.splitlines() if l.strip()]
    diff = list(
        difflib.unified_diff(
            orig_lines, rev_lines, fromfile="original", tofile="corrigendum", lineterm=""
        )
    )
    added = [l[1:].strip() for l in diff if l.startswith("+") and not l.startswith("+++")]
    removed = [l[1:].strip() for l in diff if l.startswith("-") and not l.startswith("---")]
    return {
        "has_material_delta": bool(added or removed),
        "added_lines": added,
        "removed_lines": removed,
        "unified_diff": "\n".join(diff),
    }


# -- Temporal & Sequence Anomaly Detection ------------------------------------

def detect_sequence_anomalies(
    case_id: str,
    incorporation_date: str | None,
    bid_date: str | None,
    receipt_id: str | None = None,
    days_threshold: int = 30,
) -> list[ContradictionFlag]:
    """Flags entities incorporated right before bids or date inversions."""
    from datetime import date

    flags: list[ContradictionFlag] = []
    if not incorporation_date or not bid_date:
        return flags
    try:
        inc = date.fromisoformat(incorporation_date[:10])
        bid = date.fromisoformat(bid_date[:10])
    except ValueError:
        return flags

    delta_days = (bid - inc).days
    if delta_days < 0:
        flags.append(
            ContradictionFlag(
                flag_id=f"SEQ-{hashlib.sha1(f'{incorporation_date}:{bid_date}'.encode()).hexdigest()[:8]}",
                case_id=case_id,
                kind="sequence_anomaly",
                severity="high",
                claim_text=f"Bid submitted on {bid.isoformat()}",
                record_text=f"Entity incorporated on {inc.isoformat()}",
                record_receipt_id=receipt_id,
                detail=f"Bid date precedes entity incorporation by {abs(delta_days)} day(s).",
            )
        )
    elif delta_days <= days_threshold:
        flags.append(
            ContradictionFlag(
                flag_id=f"SEQ-{hashlib.sha1(f'{incorporation_date}:{bid_date}'.encode()).hexdigest()[:8]}",
                case_id=case_id,
                kind="sequence_anomaly",
                severity="medium",
                claim_text=f"Bid submitted on {bid.isoformat()}",
                record_text=f"Entity incorporated on {inc.isoformat()}",
                record_receipt_id=receipt_id,
                detail=f"Entity incorporated only {delta_days} day(s) before bid submission (threshold: {days_threshold}).",
            )
        )
    return flags


# -- 2-Hop / 3-Hop Bridge Detector --------------------------------------------

@dataclass
class BridgePath:
    nodes: list[str]
    edge_ids: list[str]
    receipt_ids: list[str]
    hops: int


def find_bridge_paths(
    edges: Iterable[EntityEdge],
    source_id: str,
    target_id: str,
    max_hops: int = 3,
    max_paths: int = 10,
) -> list[BridgePath]:
    """BFS discovery of 2-hop and 3-hop paths linking target entities via intermediaries."""
    if source_id == target_id:
        return []

    adj: dict[str, list[tuple[str, EntityEdge]]] = {}
    for e in edges:
        adj.setdefault(e.source_id, []).append((e.target_id, e))
        adj.setdefault(e.target_id, []).append((e.source_id, e))

    paths: list[BridgePath] = []
    queue: deque[tuple[str, list[str], list[str], list[str]]] = deque(
        [(source_id, [source_id], [], [])]
    )

    while queue and len(paths) < max_paths:
        curr, node_path, edge_path, receipt_path = queue.popleft()
        if len(edge_path) >= max_hops:
            continue

        for nxt, edge in adj.get(curr, []):
            if nxt in node_path:
                continue
            new_nodes = [*node_path, nxt]
            new_edges = [*edge_path, edge.edge_id]
            new_receipts = [*receipt_path, edge.receipt_id]
            if nxt == target_id:
                paths.append(
                    BridgePath(
                        nodes=new_nodes,
                        edge_ids=new_edges,
                        receipt_ids=new_receipts,
                        hops=len(new_edges),
                    )
                )
                if len(paths) >= max_paths:
                    break
            else:
                queue.append((nxt, new_nodes, new_edges, new_receipts))

    return sorted(paths, key=lambda p: p.hops)


# -- Claim-vs-Record Contradiction Engine -------------------------------------

_NUM_RE = re.compile(r"\b\d+(?:,\d{2,3})*(?:\.\d+)?\b")


def compare_claim_vs_record(
    case_id: str,
    claim_text: str,
    record_text: str,
    claim_receipt_id: str | None = None,
    record_receipt_id: str | None = None,
) -> list[ContradictionFlag]:
    """Flags numeric discrepancies between public statements and primary records."""
    flags: list[ContradictionFlag] = []
    claim_nums = {n.replace(",", "") for n in _NUM_RE.findall(claim_text)}
    record_nums = {n.replace(",", "") for n in _NUM_RE.findall(record_text)}

    if claim_nums and record_nums and claim_nums.isdisjoint(record_nums):
        fid = f"CTR-{hashlib.sha1(f'{claim_text}:{record_text}'.encode()).hexdigest()[:8]}"
        flags.append(
            ContradictionFlag(
                flag_id=fid,
                case_id=case_id,
                kind="numeric",
                severity="high",
                claim_text=claim_text[:280],
                record_text=record_text[:280],
                claim_receipt_id=claim_receipt_id,
                record_receipt_id=record_receipt_id,
                detail=f"Public claim numbers {sorted(claim_nums)} do not match primary record numbers {sorted(record_nums)}.",
            )
        )
    return flags


def build_wayback_cdx_url(target_url: str, limit: int = 20) -> str:
    """Returns the official Internet Archive CDX query URL for snapshot/diff inspection."""
    from urllib.parse import quote

    return (
        f"https://web.archive.org/cdx/search/cdx?url={quote(target_url, safe='')}"
        f"&output=json&limit={limit}&fl=timestamp,original,statuscode,digest"
    )
