"""Local-first SQLite WAL Vault for The Decoder™ Nexus Desktop (Pro).

Stores ALL raw operational data strictly on the user's machine:
cases, crawl frontier, X-Ray receipts (including filtered/evicted items),
entity nodes/edges, timeline events, contradictions, follow-on jobs, and
block/CAPTCHA queue.
"""

from __future__ import annotations

import json
import sqlite3
from pathlib import Path
from typing import Iterable

from .models import (
    BlockQueueItem,
    CaseBrief,
    ContradictionFlag,
    EntityEdge,
    EntityNode,
    EvidenceTier,
    FollowOnJob,
    TimelineEvent,
    XRayReceipt,
    utc_now_iso,
)

SCHEMA_SQL = """
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS cases (
  case_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  brief_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS crawl_frontier (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  case_id TEXT NOT NULL REFERENCES cases(case_id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  canonical_url TEXT NOT NULL,
  domain TEXT NOT NULL,
  track TEXT NOT NULL,
  hop INTEGER NOT NULL DEFAULT 0,
  layer TEXT NOT NULL DEFAULT 'A',
  status TEXT NOT NULL DEFAULT 'queued',
  error TEXT,
  discovered_at TEXT NOT NULL,
  UNIQUE(case_id, canonical_url)
);

CREATE TABLE IF NOT EXISTS xray_receipts (
  receipt_id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(case_id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  domain TEXT NOT NULL,
  tier TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  raw_bytes_evicted INTEGER NOT NULL DEFAULT 1,
  pinned_local_path TEXT,
  total_score REAL NOT NULL DEFAULT 0,
  filter_reason TEXT,
  receipt_json TEXT NOT NULL,
  analyzed_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_receipts_case_tier ON xray_receipts(case_id, tier);
CREATE INDEX IF NOT EXISTS idx_receipts_sha256 ON xray_receipts(sha256);

CREATE TABLE IF NOT EXISTS entity_nodes (
  node_id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(case_id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  hop INTEGER NOT NULL DEFAULT 0,
  node_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS entity_edges (
  edge_id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(case_id) ON DELETE CASCADE,
  source_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  relation TEXT NOT NULL,
  receipt_id TEXT NOT NULL,
  edge_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS timeline_events (
  event_id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(case_id) ON DELETE CASCADE,
  event_date TEXT NOT NULL,
  tier TEXT NOT NULL,
  event_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contradiction_flags (
  flag_id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(case_id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  severity TEXT NOT NULL,
  flag_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS follow_on_jobs (
  job_id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(case_id) ON DELETE CASCADE,
  trigger_type TEXT NOT NULL,
  target_value TEXT NOT NULL,
  status TEXT NOT NULL,
  job_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS block_queue (
  block_id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(case_id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  url TEXT NOT NULL,
  reason TEXT NOT NULL,
  http_status INTEGER,
  resolution TEXT NOT NULL,
  created_at TEXT NOT NULL
);
"""


class LocalVault:
    def __init__(self, db_path: str | Path) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.conn = sqlite3.connect(str(self.db_path), check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self.conn.executescript(SCHEMA_SQL)
        self.conn.commit()

    def close(self) -> None:
        self.conn.close()

    def journal_mode(self) -> str:
        row = self.conn.execute("PRAGMA journal_mode;").fetchone()
        return str(row[0]) if row else "unknown"

    # -- Cases ----------------------------------------------------------------
    def upsert_case(self, brief: CaseBrief) -> None:
        self.conn.execute(
            """
            INSERT INTO cases (case_id, title, brief_json, created_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(case_id) DO UPDATE SET
              title = excluded.title,
              brief_json = excluded.brief_json
            """,
            (brief.case_id, brief.title, brief.model_dump_json(), brief.created_at),
        )
        self.conn.commit()

    def list_cases(self) -> list[CaseBrief]:
        rows = self.conn.execute(
            "SELECT brief_json FROM cases ORDER BY created_at DESC"
        ).fetchall()
        return [CaseBrief.model_validate_json(r["brief_json"]) for r in rows]

    # -- Frontier -------------------------------------------------------------
    def enqueue_urls(
        self,
        case_id: str,
        items: Iterable[tuple[str, str, str, str, int, str]],
    ) -> int:
        """items: (url, canonical_url, domain, track, hop, layer)"""
        now = utc_now_iso()
        added = 0
        for url, canonical, domain, track, hop, layer in items:
            cur = self.conn.execute(
                """
                INSERT OR IGNORE INTO crawl_frontier
                  (case_id, url, canonical_url, domain, track, hop, layer, status, discovered_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'queued', ?)
                """,
                (case_id, url, canonical, domain, track, hop, layer, now),
            )
            added += cur.rowcount
        self.conn.commit()
        return added

    def list_frontier(self, case_id: str, status: str | None = None) -> list[dict[str, object]]:
        if status:
            rows = self.conn.execute(
                "SELECT * FROM crawl_frontier WHERE case_id = ? AND status = ? ORDER BY hop, id",
                (case_id, status),
            ).fetchall()
        else:
            rows = self.conn.execute(
                "SELECT * FROM crawl_frontier WHERE case_id = ? ORDER BY hop, id",
                (case_id,),
            ).fetchall()
        return [dict(r) for r in rows]

    # -- X-Ray Receipts -------------------------------------------------------
    def save_receipt(self, receipt: XRayReceipt) -> None:
        self.conn.execute(
            """
            INSERT INTO xray_receipts
              (receipt_id, case_id, url, domain, tier, sha256, raw_bytes_evicted,
               pinned_local_path, total_score, filter_reason, receipt_json, analyzed_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(receipt_id) DO UPDATE SET
              tier = excluded.tier,
              raw_bytes_evicted = excluded.raw_bytes_evicted,
              pinned_local_path = excluded.pinned_local_path,
              total_score = excluded.total_score,
              filter_reason = excluded.filter_reason,
              receipt_json = excluded.receipt_json,
              analyzed_at = excluded.analyzed_at
            """,
            (
                receipt.receipt_id,
                receipt.case_id,
                receipt.url,
                receipt.domain,
                receipt.tier.value,
                receipt.sha256,
                1 if receipt.raw_bytes_evicted else 0,
                receipt.pinned_local_path,
                receipt.total_score,
                receipt.filter_reason,
                receipt.model_dump_json(),
                receipt.analyzed_at,
            ),
        )
        self.conn.commit()

    def get_receipt(self, receipt_id: str) -> XRayReceipt | None:
        row = self.conn.execute(
            "SELECT receipt_json FROM xray_receipts WHERE receipt_id = ?",
            (receipt_id,),
        ).fetchone()
        return XRayReceipt.model_validate_json(row["receipt_json"]) if row else None

    def list_receipts(
        self, case_id: str, tier: EvidenceTier | None = None
    ) -> list[XRayReceipt]:
        if tier:
            rows = self.conn.execute(
                "SELECT receipt_json FROM xray_receipts WHERE case_id = ? AND tier = ? ORDER BY total_score DESC",
                (case_id, tier.value),
            ).fetchall()
        else:
            rows = self.conn.execute(
                "SELECT receipt_json FROM xray_receipts WHERE case_id = ? ORDER BY total_score DESC",
                (case_id,),
            ).fetchall()
        return [XRayReceipt.model_validate_json(r["receipt_json"]) for r in rows]

    # -- Entity Graph ---------------------------------------------------------
    def save_node(self, node: EntityNode) -> None:
        self.conn.execute(
            """
            INSERT INTO entity_nodes (node_id, case_id, label, entity_type, hop, node_json)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(node_id) DO UPDATE SET node_json = excluded.node_json, hop = MIN(hop, excluded.hop)
            """,
            (node.node_id, node.case_id, node.label, node.entity_type, node.hop, node.model_dump_json()),
        )
        self.conn.commit()

    def save_edge(self, edge: EntityEdge) -> None:
        self.conn.execute(
            """
            INSERT OR REPLACE INTO entity_edges
              (edge_id, case_id, source_id, target_id, relation, receipt_id, edge_json)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (edge.edge_id, edge.case_id, edge.source_id, edge.target_id, edge.relation, edge.receipt_id, edge.model_dump_json()),
        )
        self.conn.commit()

    def list_nodes(self, case_id: str) -> list[EntityNode]:
        rows = self.conn.execute(
            "SELECT node_json FROM entity_nodes WHERE case_id = ?", (case_id,)
        ).fetchall()
        return [EntityNode.model_validate_json(r["node_json"]) for r in rows]

    def list_edges(self, case_id: str) -> list[EntityEdge]:
        rows = self.conn.execute(
            "SELECT edge_json FROM entity_edges WHERE case_id = ?", (case_id,)
        ).fetchall()
        return [EntityEdge.model_validate_json(r["edge_json"]) for r in rows]

    # -- Timeline & Contradictions --------------------------------------------
    def save_timeline_event(self, event: TimelineEvent) -> None:
        self.conn.execute(
            """
            INSERT OR REPLACE INTO timeline_events (event_id, case_id, event_date, tier, event_json)
            VALUES (?, ?, ?, ?, ?)
            """,
            (event.event_id, event.case_id, event.event_date, event.tier.value, event.model_dump_json()),
        )
        self.conn.commit()

    def list_timeline(self, case_id: str) -> list[TimelineEvent]:
        rows = self.conn.execute(
            "SELECT event_json FROM timeline_events WHERE case_id = ? ORDER BY event_date ASC",
            (case_id,),
        ).fetchall()
        return [TimelineEvent.model_validate_json(r["event_json"]) for r in rows]

    def save_contradiction(self, flag: ContradictionFlag) -> None:
        self.conn.execute(
            """
            INSERT OR REPLACE INTO contradiction_flags (flag_id, case_id, kind, severity, flag_json)
            VALUES (?, ?, ?, ?, ?)
            """,
            (flag.flag_id, flag.case_id, flag.kind, flag.severity, flag.model_dump_json()),
        )
        self.conn.commit()

    def list_contradictions(self, case_id: str) -> list[ContradictionFlag]:
        rows = self.conn.execute(
            "SELECT flag_json FROM contradiction_flags WHERE case_id = ?",
            (case_id,),
        ).fetchall()
        return [ContradictionFlag.model_validate_json(r["flag_json"]) for r in rows]

    # -- Follow-On Jobs & Block Queue -----------------------------------------
    def save_follow_on_job(self, job: FollowOnJob) -> None:
        self.conn.execute(
            """
            INSERT OR REPLACE INTO follow_on_jobs
              (job_id, case_id, trigger_type, target_value, status, job_json)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (job.job_id, job.case_id, job.trigger_type, job.target_value, job.status, job.model_dump_json()),
        )
        self.conn.commit()

    def list_follow_on_jobs(self, case_id: str) -> list[FollowOnJob]:
        rows = self.conn.execute(
            "SELECT job_json FROM follow_on_jobs WHERE case_id = ? ORDER BY rowid DESC",
            (case_id,),
        ).fetchall()
        return [FollowOnJob.model_validate_json(r["job_json"]) for r in rows]

    def save_block_item(self, item: BlockQueueItem) -> None:
        self.conn.execute(
            """
            INSERT OR REPLACE INTO block_queue
              (block_id, case_id, domain, url, reason, http_status, resolution, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                item.block_id,
                item.case_id,
                item.domain,
                item.url,
                item.reason,
                item.http_status,
                item.resolution,
                item.created_at,
            ),
        )
        self.conn.commit()

    def list_block_queue(self, case_id: str) -> list[BlockQueueItem]:
        rows = self.conn.execute(
            "SELECT * FROM block_queue WHERE case_id = ? ORDER BY created_at DESC",
            (case_id,),
        ).fetchall()
        return [BlockQueueItem(**dict(r)) for r in rows]

    def case_stats(self, case_id: str) -> dict[str, int]:
        def _count(sql: str, params: tuple[object, ...]) -> int:
            return int(self.conn.execute(sql, params).fetchone()[0])

        return {
            "urls_frontier": _count("SELECT COUNT(*) FROM crawl_frontier WHERE case_id = ?", (case_id,)),
            "receipts_total": _count("SELECT COUNT(*) FROM xray_receipts WHERE case_id = ?", (case_id,)),
            "pdfs_evicted": _count("SELECT COUNT(*) FROM xray_receipts WHERE case_id = ? AND raw_bytes_evicted = 1", (case_id,)),
            "pdfs_pinned": _count("SELECT COUNT(*) FROM xray_receipts WHERE case_id = ? AND pinned_local_path IS NOT NULL", (case_id,)),
            "tier_1": _count("SELECT COUNT(*) FROM xray_receipts WHERE case_id = ? AND tier = ?", (case_id, EvidenceTier.TIER_1_PRIMARY.value)),
            "tier_2": _count("SELECT COUNT(*) FROM xray_receipts WHERE case_id = ? AND tier = ?", (case_id, EvidenceTier.TIER_2_CORROBORATED.value)),
            "tier_3": _count("SELECT COUNT(*) FROM xray_receipts WHERE case_id = ? AND tier = ?", (case_id, EvidenceTier.TIER_3_UNVERIFIED.value)),
            "filtered": _count("SELECT COUNT(*) FROM xray_receipts WHERE case_id = ? AND tier = ?", (case_id, EvidenceTier.FILTERED_REVIEWED.value)),
            "entities": _count("SELECT COUNT(*) FROM entity_nodes WHERE case_id = ?", (case_id,)),
            "edges": _count("SELECT COUNT(*) FROM entity_edges WHERE case_id = ?", (case_id,)),
            "contradictions": _count("SELECT COUNT(*) FROM contradiction_flags WHERE case_id = ?", (case_id,)),
            "follow_on_jobs": _count("SELECT COUNT(*) FROM follow_on_jobs WHERE case_id = ?", (case_id,)),
            "blocked_pending": _count("SELECT COUNT(*) FROM block_queue WHERE case_id = ? AND resolution = 'pending'", (case_id,)),
        }
