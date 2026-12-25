"""Desktop (Pro) Access Key verification via Supabase RPC (no service_role secret).

Calls ONLY the PostgreSQL RPC `verify_pro_access_key(p_key_text)` over HTTPS using
the public anon/publishable key. Revoked or deleted keys immediately lock Pro access.
"""

from __future__ import annotations

import os
from typing import Any

import httpx


def verify_pro_access_key(
    key_text: str,
    supabase_url: str | None = None,
    supabase_anon_key: str | None = None,
    timeout_seconds: float = 10.0,
) -> dict[str, Any]:
    cleaned = (key_text or "").strip().upper()
    if len(cleaned) < 8:
        return {
            "ok": False,
            "status": "invalid",
            "message": "Enter a valid Pro Access Key (e.g., DNX-PRO-XXXX-XXXX-XXXX).",
        }

    url = (supabase_url or os.environ.get("NEXT_PUBLIC_SUPABASE_URL") or "").strip().rstrip("/")
    anon_key = (supabase_anon_key or os.environ.get("NEXT_PUBLIC_SUPABASE_ANON_KEY") or "").strip()

    if not url or not anon_key:
        return {
            "ok": False,
            "status": "unconfigured",
            "message": "Supabase endpoint is not configured for Pro key verification.",
        }

    rpc_url = f"{url}/rest/v1/rpc/verify_pro_access_key"
    try:
        resp = httpx.post(
            rpc_url,
            headers={
                "Content-Type": "application/json",
                "apikey": anon_key,
                "Authorization": f"Bearer {anon_key}",
            },
            json={"p_key_text": cleaned},
            timeout=timeout_seconds,
        )
        if resp.status_code != 200:
            return {
                "ok": False,
                "status": "error",
                "message": f"Verification server returned HTTP {resp.status_code}.",
            }
        data = resp.json()
        status = str(data.get("status", "invalid"))
        if status == "active" and data.get("ok") is True:
            return {
                "ok": True,
                "status": "active",
                "label": data.get("label", ""),
                "key_preview": data.get("key_preview", ""),
            }
        if status == "revoked":
            return {
                "ok": False,
                "status": "revoked",
                "message": "This Pro Access Key has been deactivated/revoked by the administrator.",
            }
        return {
            "ok": False,
            "status": "invalid",
            "message": "Invalid or deleted Pro Access Key.",
        }
    except Exception as exc:
        return {
            "ok": False,
            "status": "error",
            "message": f"Unable to verify Pro Access Key ({type(exc).__name__}).",
        }
