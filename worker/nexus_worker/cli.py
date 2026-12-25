"""CLI entrypoint for `nexus-worker` (doctor, serve, export-dnx, verify-dnx)."""

from __future__ import annotations

import argparse
import json
import platform
import shutil
import sqlite3
import subprocess
import sys
from pathlib import Path

from . import __brand__, __version__
from .portability import export_dnx_package, verify_dnx_package
from .vault import LocalVault


def _cmd_version(binary: str, args: list[str]) -> str | None:
    exe = shutil.which(binary)
    if not exe:
        return None
    try:
        out = subprocess.check_output([exe, *args], stderr=subprocess.STDOUT, text=True, timeout=5)
        return out.strip().splitlines()[0] if out.strip() else "installed"
    except Exception:
        return "installed (version check failed)"


def _tesseract_langs() -> list[str]:
    exe = shutil.which("tesseract")
    if not exe:
        return []
    try:
        out = subprocess.check_output([exe, "--list-langs"], stderr=subprocess.STDOUT, text=True, timeout=5)
        return [l.strip() for l in out.splitlines()[1:] if l.strip()]
    except Exception:
        return []


def _check_py_pkg(name: str) -> str:
    try:
        mod = __import__(name)
        return getattr(mod, "__version__", "installed")
    except ImportError:
        return "MISSING"


def run_doctor() -> dict[str, object]:
    py_pkgs = {
        pkg: _check_py_pkg(pkg)
        for pkg in ("pypdf", "pdfplumber", "pytesseract", "PIL", "httpx", "bs4", "lxml", "rapidfuzz", "pydantic", "playwright")
    }
    report: dict[str, object] = {
        "brand": __brand__,
        "worker_version": __version__,
        "platform": platform.platform(),
        "python": {
            "executable": sys.executable,
            "version": platform.python_version(),
        },
        "sqlite_version": sqlite3.sqlite_version,
        "tools": {
            "node": _cmd_version("node", ["--version"]) or "MISSING",
            "git": _cmd_version("git", ["--version"]) or "MISSING",
            "rustc": _cmd_version("rustc", ["--version"]) or "MISSING (optional for desktop packaging)",
            "cargo": _cmd_version("cargo", ["--version"]) or "MISSING (optional for desktop packaging)",
            "tesseract": _cmd_version("tesseract", ["--version"]) or "MISSING (optional OCR)",
        },
        "tesseract_langs": _tesseract_langs(),
        "python_packages": py_pkgs,
    }
    return report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="nexus-worker", description=f"{__brand__} Local Forensic Worker")
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("doctor", help="Run environment health check report")

    serve_p = sub.add_parser("serve", help="Run localhost-only RPC server")
    serve_p.add_argument("--db", default="nexus_vault.sqlite", help="SQLite WAL vault path")
    serve_p.add_argument("--port", type=int, default=8765, help="Localhost port (default 8765)")

    exp_p = sub.add_parser("export-dnx", help="Export portable .dnx case package")
    exp_p.add_argument("--db", required=True)
    exp_p.add_argument("--case-id", required=True)
    exp_p.add_argument("--out", required=True)

    ver_p = sub.add_parser("verify-dnx", help="Verify SHA-256 manifest of a .dnx package")
    ver_p.add_argument("package")

    args = parser.parse_args(argv)

    if args.command == "doctor":
        print(json.dumps(run_doctor(), indent=2))
        return 0
    if args.command == "serve":
        from .rpc_server import serve_localhost

        serve_localhost(db_path=args.db, port=args.port)
        return 0
    if args.command == "export-dnx":
        vault = LocalVault(args.db)
        try:
            print(json.dumps(export_dnx_package(vault, args.case_id, args.out), indent=2))
        finally:
            vault.close()
        return 0
    if args.command == "verify-dnx":
        res = verify_dnx_package(args.package)
        print(json.dumps(res, indent=2))
        return 0 if res.get("ok") else 1

    return 1


if __name__ == "__main__":
    raise SystemExit(main())
