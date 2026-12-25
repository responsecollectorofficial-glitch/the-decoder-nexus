"""Portable `.dnx` Case Package export/import with manifest + SHA-256 verification."""

from __future__ import annotations

import hashlib
import json
import zipfile
from pathlib import Path

from .models import utc_now_iso
from .vault import LocalVault


def _sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def export_dnx_package(vault: LocalVault, case_id: str, output_path: str | Path) -> dict[str, object]:
    """Exports a single case + receipts + graph + pinned PDFs into a verifiable `.dnx` archive."""
    dest = Path(output_path)
    if dest.suffix.lower() != ".dnx":
        dest = dest.with_suffix(".dnx")
    dest.parent.mkdir(parents=True, exist_ok=True)

    cases = [c for c in vault.list_cases() if c.case_id == case_id]
    if not cases:
        raise ValueError(f"Case not found: {case_id}")

    bundle = {
        "case": cases[0].model_dump(),
        "receipts": [r.model_dump() for r in vault.list_receipts(case_id)],
        "nodes": [n.model_dump() for n in vault.list_nodes(case_id)],
        "edges": [e.model_dump() for e in vault.list_edges(case_id)],
        "timeline": [t.model_dump() for t in vault.list_timeline(case_id)],
        "contradictions": [c.model_dump() for c in vault.list_contradictions(case_id)],
        "follow_on_jobs": [j.model_dump() for j in vault.list_follow_on_jobs(case_id)],
    }
    bundle_bytes = json.dumps(bundle, indent=2, ensure_ascii=False).encode("utf-8")

    files_manifest: dict[str, str] = {
        "case_bundle.json": _sha256_bytes(bundle_bytes),
    }

    with zipfile.ZipFile(dest, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("case_bundle.json", bundle_bytes)

        for r in vault.list_receipts(case_id):
            if r.pinned_local_path and Path(r.pinned_local_path).is_file():
                pdf_bytes = Path(r.pinned_local_path).read_bytes()
                arc_name = f"pinned_pdfs/{Path(r.pinned_local_path).name}"
                zf.writestr(arc_name, pdf_bytes)
                files_manifest[arc_name] = _sha256_bytes(pdf_bytes)

        manifest = {
            "format": "the-decoder-nexus-dnx",
            "version": "1.0",
            "case_id": case_id,
            "exported_at": utc_now_iso(),
            "files_sha256": files_manifest,
        }
        zf.writestr("manifest.json", json.dumps(manifest, indent=2).encode("utf-8"))

    return {
        "path": str(dest),
        "bytes": dest.stat().st_size,
        "files_count": len(files_manifest),
        "package_sha256": _sha256_bytes(dest.read_bytes()),
    }


def verify_dnx_package(package_path: str | Path) -> dict[str, object]:
    """Verifies SHA-256 checksums of every file inside a `.dnx` package."""
    p = Path(package_path)
    if not p.is_file():
        return {"ok": False, "error": f"Package not found: {p}"}

    with zipfile.ZipFile(p, "r") as zf:
        if "manifest.json" not in zf.namelist():
            return {"ok": False, "error": "Missing manifest.json"}
        manifest = json.loads(zf.read("manifest.json").decode("utf-8"))
        files_sha = manifest.get("files_sha256", {})
        mismatches: list[str] = []
        for name, expected in files_sha.items():
            if name not in zf.namelist():
                mismatches.append(f"MISSING:{name}")
                continue
            actual = _sha256_bytes(zf.read(name))
            if actual != expected:
                mismatches.append(f"SHA256_MISMATCH:{name}")
    return {
        "ok": len(mismatches) == 0,
        "case_id": manifest.get("case_id"),
        "checked_files": len(files_sha),
        "mismatches": mismatches,
    }
