"""PyInstaller entry point for the standalone Windows sidecar `nexus-worker.exe`."""

from __future__ import annotations

import os
import sys
from pathlib import Path

from nexus_worker.rpc_server import serve_localhost


def _default_vault_path() -> str:
    local_app_data = os.environ.get("LOCALAPPDATA") or str(Path.home())
    vault_dir = Path(local_app_data) / "The Decoder Nexus Pro"
    vault_dir.mkdir(parents=True, exist_ok=True)
    return str(vault_dir / "nexus_vault.sqlite")


def main() -> int:
    db_path = _default_vault_path()
    port = 8765
    args = sys.argv[1:]
    i = 0
    while i < len(args):
        if args[i] == "--db" and i + 1 < len(args):
            db_path = args[i + 1]
            i += 2
        elif args[i] == "--port" and i + 1 < len(args):
            port = int(args[i + 1])
            i += 2
        else:
            i += 1

    # Point Tesseract at bundled resources/tessdata when running beside the app exe
    if not os.environ.get("TESSDATA_PREFIX"):
        exe_dir = Path(sys.executable).resolve().parent if getattr(sys, "frozen", False) else Path(__file__).resolve().parent
        bundled_tess = exe_dir / "resources" / "tessdata"
        if bundled_tess.is_dir():
            os.environ["TESSDATA_PREFIX"] = str(bundled_tess)

    serve_localhost(db_path=db_path, port=port)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
