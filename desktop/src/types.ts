export type EvidenceTier =
  | "TIER_1_PRIMARY"
  | "TIER_2_CORROBORATED"
  | "TIER_3_UNVERIFIED"
  | "FILTERED_REVIEWED";

export interface PageExcerpt {
  page: number;
  offset: number;
  text: string;
  matched_terms: string[];
}

export interface MetadataAnomaly {
  code: string;
  severity: "low" | "medium" | "high";
  detail: string;
}

export interface XRayReceipt {
  receipt_id: string;
  case_id: string;
  url: string;
  domain: string;
  track: "TRACK_A_AUDIT" | "TRACK_B_WEB";
  hop: number;
  http_status: number | null;
  content_type: string;
  byte_size: number;
  page_count: number;
  sha256: string;
  ocr_used: boolean;
  ocr_pages: number;
  raw_bytes_evicted: boolean;
  pinned_local_path: string | null;
  metadata: Record<string, string>;
  metadata_anomalies: MetadataAnomaly[];
  matched_keywords: string[];
  extracted_entities: string[];
  extracted_ids: Record<string, string[]>;
  embedded_links: string[];
  excerpts: PageExcerpt[];
  score_breakdown: Record<string, number>;
  total_score: number;
  tier: EvidenceTier;
  filter_reason: string | null;
  duplicate_cluster_id: string | null;
  analyzed_at: string;
}

export interface CaseStats {
  urls_frontier: number;
  receipts_total: number;
  pdfs_evicted: number;
  pdfs_pinned: number;
  tier_1: number;
  tier_2: number;
  tier_3: number;
  filtered: number;
  entities: number;
  edges: number;
  contradictions: number;
  follow_on_jobs: number;
  blocked_pending: number;
}

export interface BlockItem {
  block_id: string;
  case_id: string;
  domain: string;
  url: string;
  reason: string;
  http_status: number | null;
  resolution: "pending" | "resolved_retry" | "skipped_domain";
}

export interface TimelineEvent {
  event_id: string;
  event_date: string;
  title: string;
  detail: string;
  tier: EvidenceTier;
  anomaly_badge: string | null;
}

export interface GraphData {
  nodes: Array<{
    node_id: string;
    label: string;
    entity_type: string;
    hop: number;
  }>;
  edges: Array<{
    edge_id: string;
    source_id: string;
    target_id: string;
    relation: string;
    receipt_id: string;
    tier: EvidenceTier;
  }>;
}
