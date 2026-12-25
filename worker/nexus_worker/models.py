from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
from typing import Any, Literal
from pydantic import BaseModel, Field


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class ScopeMode(str, Enum):
    OFFICIAL_AUDIT_ONLY = "OFFICIAL_AUDIT_ONLY"
    COMPLETE_WEB = "COMPLETE_WEB"


class EvidenceTier(str, Enum):
    TIER_1_PRIMARY = "TIER_1_PRIMARY"
    TIER_2_CORROBORATED = "TIER_2_CORROBORATED"
    TIER_3_UNVERIFIED = "TIER_3_UNVERIFIED"
    FILTERED_REVIEWED = "FILTERED_REVIEWED"


class CaseBrief(BaseModel):
    case_id: str
    title: str
    brief: str = ""
    target_entities: list[str] = Field(default_factory=list)
    keywords: list[str] = Field(default_factory=list)
    aliases: list[str] = Field(default_factory=list)
    suspected_relationships: list[str] = Field(default_factory=list)
    scope_mode: ScopeMode = ScopeMode.COMPLETE_WEB
    max_hops: int = Field(default=2, ge=0, le=5)
    max_urls: int = Field(default=120, ge=5, le=2000)
    ocr_langs: str = "eng+hin"
    created_at: str = Field(default_factory=utc_now_iso)


class PageExcerpt(BaseModel):
    page: int
    offset: int = 0
    text: str
    matched_terms: list[str] = Field(default_factory=list)


class MetadataAnomaly(BaseModel):
    code: str
    severity: Literal["low", "medium", "high"] = "medium"
    detail: str


class XRayReceipt(BaseModel):
    """Forensic receipt persisted for ALL analyzed items — including filtered/evicted PDFs."""

    receipt_id: str
    case_id: str
    url: str
    domain: str
    track: Literal["TRACK_A_AUDIT", "TRACK_B_WEB"] = "TRACK_B_WEB"
    hop: int = 0
    http_status: int | None = None
    content_type: str = ""
    byte_size: int = 0
    page_count: int = 0
    sha256: str = ""
    ocr_used: bool = False
    ocr_pages: int = 0
    raw_bytes_evicted: bool = True
    pinned_local_path: str | None = None
    metadata: dict[str, str] = Field(default_factory=dict)
    metadata_anomalies: list[MetadataAnomaly] = Field(default_factory=list)
    matched_keywords: list[str] = Field(default_factory=list)
    extracted_entities: list[str] = Field(default_factory=list)
    extracted_ids: dict[str, list[str]] = Field(default_factory=dict)
    embedded_links: list[str] = Field(default_factory=list)
    excerpts: list[PageExcerpt] = Field(default_factory=list)
    score_breakdown: dict[str, float] = Field(default_factory=dict)
    total_score: float = 0.0
    tier: EvidenceTier = EvidenceTier.FILTERED_REVIEWED
    filter_reason: str | None = None
    simhash: str | None = None
    duplicate_cluster_id: str | None = None
    analyzed_at: str = Field(default_factory=utc_now_iso)


class EntityNode(BaseModel):
    node_id: str
    case_id: str
    label: str
    entity_type: Literal[
        "person", "org", "trust", "govt_body", "tender_id", "gstin", "cin", "amount", "date", "location", "other"
    ] = "other"
    hop: int = 0
    aliases: list[str] = Field(default_factory=list)
    metadata: dict[str, Any] = Field(default_factory=dict)


class EntityEdge(BaseModel):
    edge_id: str
    case_id: str
    source_id: str
    target_id: str
    relation: str
    receipt_id: str
    page: int | None = None
    offset: int | None = None
    evidence_snippet: str = ""
    tier: EvidenceTier = EvidenceTier.TIER_3_UNVERIFIED


class TimelineEvent(BaseModel):
    event_id: str
    case_id: str
    event_date: str
    title: str
    detail: str
    receipt_id: str | None = None
    tier: EvidenceTier = EvidenceTier.TIER_3_UNVERIFIED
    anomaly_badge: str | None = None


class ContradictionFlag(BaseModel):
    flag_id: str
    case_id: str
    kind: Literal["numeric", "date", "scope", "amendment_delta", "sequence_anomaly", "wayback_diff"]
    severity: Literal["low", "medium", "high"] = "medium"
    claim_text: str
    record_text: str
    claim_receipt_id: str | None = None
    record_receipt_id: str | None = None
    detail: str
    detected_at: str = Field(default_factory=utc_now_iso)


class FollowOnJob(BaseModel):
    job_id: str
    case_id: str
    trigger_type: Literal["entity_pivot", "receipt_refetch", "domain_retry", "hop_expand"]
    target_value: str
    status: Literal["queued", "running", "completed", "failed", "cancelled"] = "queued"
    created_at: str = Field(default_factory=utc_now_iso)
    completed_at: str | None = None
    notes: str = ""


class BlockQueueItem(BaseModel):
    block_id: str
    case_id: str
    domain: str
    url: str
    reason: str
    http_status: int | None = None
    resolution: Literal["pending", "resolved_retry", "skipped_domain"] = "pending"
    created_at: str = Field(default_factory=utc_now_iso)


class GradedCitation(BaseModel):
    receipt_id: str
    title: str
    url: str
    tier: EvidenceTier
    sha256: str
    page_count: int
    excerpt: str


class FinalCaseBoardPayload(BaseModel):
    """STRICT allowlist payload for optional manual Supabase sync.

    Raw crawl logs, URL frontiers, X-Ray dumps, and discarded/filtered scans
    are structurally impossible to include in this model.
    """

    model_config = {"extra": "forbid"}

    schema_version: Literal["1.0"] = "1.0"
    case_id: str
    title: str
    executive_summary: str
    exported_at: str = Field(default_factory=utc_now_iso)
    graded_evidence_index: list[GradedCitation] = Field(default_factory=list)
    verified_timeline: list[TimelineEvent] = Field(default_factory=list)
    graph_summary: dict[str, Any] = Field(default_factory=dict)
    contradiction_summary: list[dict[str, str]] = Field(default_factory=list)
    unverified_gaps: list[str] = Field(default_factory=list)
