"""Localhost-only JSON-RPC / HTTP server for Tauri Desktop (Pro) <-> Python Worker IPC.

Binds strictly to 127.0.0.1 (never exposed to LAN/internet). Supports:
  GET  /health
  GET  /api/cases
  GET  /api/case/<case_id>/stats
  GET  /api/case/<case_id>/receipts
  GET  /api/case/<case_id>/graph
  GET  /api/case/<case_id>/timeline
  GET  /api/case/<case_id>/contradictions
  GET  /api/case/<case_id>/blocks
  POST /api/cases
  POST /api/case/<case_id>/follow-on
  POST /api/case/<case_id>/export-dnx
  GET  /api/case/<case_id>/supabase-preview
  POST /api/control  (pause | resume | cancel)
"""

from __future__ import annotations

import json
import os
import threading
import uuid
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

from . import __version__
from .discovery import build_discovery_matrix
from .models import CaseBrief, FollowOnJob
from .portability import export_dnx_package
from .pro_auth import verify_pro_access_key
from .runner import detect_capabilities, run_case_discovery
from .supabase_sanitizer import build_final_board_payload
from .vault import LocalVault


class WorkerRuntimeState:
    def __init__(self, vault: LocalVault) -> None:
        self.vault = vault
        self.lock = threading.Lock()
        self.status: str = "idle"  # idle | running | paused | cancelled
        self.last_error: str | None = None

    def set_control(self, action: str) -> str:
        with self.lock:
            if action == "pause":
                self.status = "paused"
            elif action == "resume":
                self.status = "running"
            elif action == "cancel":
                self.status = "cancelled"
            elif action == "idle":
                self.status = "idle"
            return self.status


ALLOWED_ORIGINS = {
    "http://localhost:1420",
    "http://127.0.0.1:1420",
    "http://tauri.localhost",
    "https://tauri.localhost",
    "tauri://localhost",
}


def _append_worker_log(vault_path: Path, message: str) -> None:
    try:
        log_path = vault_path.parent / "nexus_worker.log"
        ts = datetime.now(timezone.utc).isoformat()
        with log_path.open("a", encoding="utf-8") as f:
            f.write(f"[{ts}] {message}\n")
    except Exception:
        pass


def make_handler(state: WorkerRuntimeState) -> type[BaseHTTPRequestHandler]:
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
            return

        def _send_json(self, payload: Any, status: int = 200) -> None:
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            origin = self.headers.get("Origin", "")
            allow_origin = origin if origin in ALLOWED_ORIGINS else "http://tauri.localhost"
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Access-Control-Allow-Origin", allow_origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, Cache-Control, Pragma")
            self.end_headers()
            self.wfile.write(body)

        def _read_json(self) -> dict[str, Any]:
            length = int(self.headers.get("Content-Length", "0") or "0")
            if length <= 0:
                return {}
            return json.loads(self.rfile.read(length).decode("utf-8"))

        def do_OPTIONS(self) -> None:  # noqa: N802
            self._send_json({"ok": True})

        def do_GET(self) -> None:  # noqa: N802
            path = self.path.split("?", 1)[0]
            if path == "/health":
                self._send_json(
                    {
                        "ok": True,
                        "version": __version__,
                        "status": state.status,
                        "vault_path": str(state.vault.db_path),
                        "journal_mode": state.vault.journal_mode(),
                        "capabilities": detect_capabilities(),
                    }
                )
                return

            if path == "/api/cases":
                self._send_json({"cases": [c.model_dump() for c in state.vault.list_cases()]})
                return

            parts = [p for p in path.split("/") if p]
            if len(parts) == 4 and parts[0] == "api" and parts[1] == "case":
                case_id, resource = parts[2], parts[3]
                if resource == "stats":
                    self._send_json(state.vault.case_stats(case_id))
                    return
                if resource == "receipts":
                    self._send_json({"receipts": [r.model_dump() for r in state.vault.list_receipts(case_id)]})
                    return
                if resource == "graph":
                    self._send_json(
                        {
                            "nodes": [n.model_dump() for n in state.vault.list_nodes(case_id)],
                            "edges": [e.model_dump() for e in state.vault.list_edges(case_id)],
                        }
                    )
                    return
                if resource == "timeline":
                    self._send_json({"events": [t.model_dump() for t in state.vault.list_timeline(case_id)]})
                    return
                if resource == "contradictions":
                    self._send_json({"flags": [c.model_dump() for c in state.vault.list_contradictions(case_id)]})
                    return
                if resource == "blocks":
                    self._send_json({"blocks": [b.model_dump() for b in state.vault.list_block_queue(case_id)]})
                    return
                if resource == "supabase-preview":
                    try:
                        payload = build_final_board_payload(state.vault, case_id)
                        self._send_json({"ok": True, "payload": payload.model_dump()})
                    except Exception as exc:
                        self._send_json({"ok": False, "error": str(exc)}, status=400)
                    return

            self._send_json({"error": "Not found"}, status=404)

        def do_POST(self) -> None:  # noqa: N802
            path = self.path.split("?", 1)[0]
            try:
                body = self._read_json()
            except Exception:
                self._send_json({"error": "Invalid JSON body"}, status=400)
                return

            if path == "/api/pro-auth/verify":
                key_text = str(body.get("key", ""))
                sb_url = body.get("supabase_url")
                sb_anon = body.get("supabase_anon_key")
                result = verify_pro_access_key(
                    key_text,
                    supabase_url=str(sb_url) if sb_url else None,
                    supabase_anon_key=str(sb_anon) if sb_anon else None,
                )
                self._send_json(result, status=200 if result.get("ok") else 403)
                return

            if path == "/api/control":
                action = str(body.get("action", "")).lower()
                if action not in ("pause", "resume", "cancel", "idle"):
                    self._send_json({"error": "Invalid action"}, status=400)
                    return
                self._send_json({"ok": True, "status": state.set_control(action)})
                return

            if path == "/api/cases":
                try:
                    brief = CaseBrief(**body)
                    state.vault.upsert_case(brief)
                    plan = build_discovery_matrix(brief)
                    self._send_json(
                        {
                            "ok": True,
                            "case": brief.model_dump(),
                            "planned_queries": [q.__dict__ for q in plan],
                        },
                        status=201,
                    )
                except Exception as exc:
                    self._send_json({"ok": False, "error": str(exc)}, status=400)
                return

            parts = [p for p in path.split("/") if p]
            if len(parts) == 4 and parts[0] == "api" and parts[1] == "case":
                case_id, action = parts[2], parts[3]
                if action == "run":
                    cases = {c.case_id: c for c in state.vault.list_cases()}
                    brief = cases.get(case_id)
                    if brief is None:
                        _append_worker_log(state.vault.db_path, f"RUN 404 case={case_id}")
                        self._send_json({"ok": False, "error": f"Case '{case_id}' not found. Create/plan it first."}, status=404)
                        return
                    try:
                        state.set_control("running")
                        _append_worker_log(state.vault.db_path, f"RUN START case={case_id} entities={brief.target_entities} keywords={brief.keywords}")
                        summary = run_case_discovery(
                            state.vault,
                            brief,
                            max_queries=int(body.get("max_queries", 3)),
                            max_urls_to_fetch=int(body.get("max_urls", 8)),
                        )
                        _append_worker_log(
                            state.vault.db_path,
                            f"RUN DONE case={case_id} discovered={summary.get('urls_discovered')} receipts={summary.get('receipts_saved')} warnings={len(summary.get('warnings') or [])} ms={summary.get('elapsed_ms')}",
                        )
                        self._send_json(summary, status=200)
                    except Exception as exc:
                        _append_worker_log(state.vault.db_path, f"RUN ERR case={case_id} err={type(exc).__name__}: {exc}")
                        self._send_json({"ok": False, "error": str(exc)}, status=500)
                    finally:
                        state.set_control("idle")
                    return

                if action == "follow-on":
                    job = FollowOnJob(
                        job_id=f"job-{uuid.uuid4().hex[:10]}",
                        case_id=case_id,
                        trigger_type=body.get("trigger_type", "entity_pivot"),
                        target_value=str(body.get("target_value", "")),
                        status="queued",
                        notes=str(body.get("notes", "")),
                    )
                    state.vault.save_follow_on_job(job)
                    self._send_json({"ok": True, "job": job.model_dump()}, status=201)
                    return

                if action == "export-dnx":
                    out_path = body.get("output_path")
                    if not out_path:
                        out_path = str(Path.cwd() / f"{case_id}.dnx")
                    try:
                        info = export_dnx_package(state.vault, case_id, out_path)
                        self._send_json({"ok": True, **info})
                    except Exception as exc:
                        self._send_json({"ok": False, "error": str(exc)}, status=400)
                    return

            self._send_json({"error": "Not found"}, status=404)

    return Handler


def serve_localhost(db_path: str = "nexus_vault.sqlite", port: int = 8765) -> None:
    vault = LocalVault(db_path)
    state = WorkerRuntimeState(vault)
    server = ThreadingHTTPServer(("127.0.0.1", port), make_handler(state))
    _append_worker_log(vault.db_path, f"STARTUP pid={os.getpid()} port={port} vault={vault.db_path}")
    print(f"nexus-worker RPC listening on http://127.0.0.1:{port} (vault: {vault.db_path})")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        vault.close()
