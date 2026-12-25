"""Live zero-API-burn discovery, fetch, RAM-scan-discard & vault persistence runner.

Executes a planned 4-layer discovery matrix against public open indexes
(DuckDuckGo HTML, zero paid API keys required), honors per-domain circuit
breakers (`ResilienceRegistry`), streams PDFs & HTML into bounded RAM, computes
real SHA-256 fingerprints, triggers optional local Tesseract OCR (`eng+hin`),
persists every X-Ray receipt (including filtered/evicted items) into SQLite WAL,
and populates entity nodes, edges, timeline events, and the Block/CAPTCHA queue.

Never fabricates URLs, hashes, or results.
"""

from __future__ import annotations

import hashlib
import os
import re
import shutil
import time
from typing import Any
from urllib.parse import parse_qs, unquote, urlparse

import httpx

from .discovery import build_discovery_matrix, canonicalize_url, extract_outbound_links
from .models import (
    BlockQueueItem,
    CaseBrief,
    EntityEdge,
    EntityNode,
    EvidenceTier,
    PageExcerpt,
    TimelineEvent,
    XRayReceipt,
)
from .pdf_forensics import preflight_check, scan_pdf_bytes_and_evict
from .resilience import ResilienceRegistry, extract_domain
from .vault import LocalVault

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/131.0.0.0 Safari/537.36"
)


def _decode_ddg_href(href: str) -> str:
    """Extracts the real target URL from DuckDuckGo HTML redirect links."""
    raw = (href or "").strip()
    if raw.startswith("//"):
        raw = "https:" + raw
    parsed = urlparse(raw)
    if "duckduckgo.com" in (parsed.hostname or "") and parsed.path.startswith("/l/"):
        uddg = parse_qs(parsed.query).get("uddg")
        if uddg:
            return unquote(uddg[0])
    return raw


def _search_duckduckgo_html(query: str, max_results: int = 8, timeout: float = 12.0) -> tuple[list[dict[str, str]], str | None]:
    """Queries DuckDuckGo HTML endpoint (zero API key required).

    Returns (results, error_message). Never fabricates results on failure.
    """
    try:
        resp = httpx.post(
            "https://html.duckduckgo.com/html/",
            data={"q": query},
            headers={
                "User-Agent": USER_AGENT,
                "Accept": "text/html,application/xhtml+xml",
                "Accept-Language": "en-US,en;q=0.9",
            },
            timeout=timeout,
            follow_redirects=True,
        )
    except Exception as exc:
        return [], f"DuckDuckGo search network error: {type(exc).__name__}: {str(exc)[:140]}"

    if resp.status_code != 200:
        return [], f"DuckDuckGo returned HTTP {resp.status_code}"

    html = resp.text or ""
    if ResilienceRegistry.is_block_or_captcha(resp.status_code, html[:3000]) and "result__a" not in html:
        return [], "DuckDuckGo presented a bot/CAPTCHA check"

    results: list[dict[str, str]] = []
    seen: set[str] = set()
    try:
        from bs4 import BeautifulSoup  # type: ignore

        soup = BeautifulSoup(html, "lxml")
        for anchor in soup.select("a.result__a"):
            href = _decode_ddg_href(str(anchor.get("href", "")))
            canon = canonicalize_url(href)
            if not canon or canon in seen:
                continue
            seen.add(canon)
            title = anchor.get_text(" ", strip=True)
            parent = anchor.find_parent(class_="result")
            snippet_el = parent.select_one(".result__snippet") if parent else None
            snippet = snippet_el.get_text(" ", strip=True) if snippet_el else ""
            results.append({"url": canon, "title": title[:200], "snippet": snippet[:400]})
            if len(results) >= max_results:
                break
    except Exception as exc:
        return [], f"Failed parsing DuckDuckGo HTML: {type(exc).__name__}"

    return results, None


def _html_to_receipt(
    *,
    receipt_id: str,
    case_id: str,
    url: str,
    html_bytes: bytes,
    title_hint: str,
    snippet_hint: str,
    keywords: list[str],
    target_entities: list[str],
    track: str,
    hop: int,
    http_status: int | None,
    content_type: str,
) -> tuple[XRayReceipt, list[str]]:
    sha256 = hashlib.sha256(html_bytes).hexdigest()
    html_text = html_bytes.decode("utf-8", errors="ignore")
    outbound = extract_outbound_links(html_text, url, max_links=30)

    title = title_hint
    body_text = snippet_hint
    try:
        from bs4 import BeautifulSoup  # type: ignore

        soup = BeautifulSoup(html_text, "lxml")
        if soup.title and soup.title.string:
            title = soup.title.string.strip()[:200] or title
        for tag in soup(["script", "style", "noscript", "svg"]):
            tag.decompose()
        body_text = re.sub(r"\s+", " ", soup.get_text(" ", strip=True))
    except Exception:
        pass

    combined = f"{title}\n{snippet_hint}\n{body_text}".strip()
    lower = combined.lower()
    domain = extract_domain(url)
    is_official = bool(re.search(r"\.(gov|gov\.in|nic\.in|ac\.in|res\.in|edu)(\.[a-z]{2})?$", domain, re.I)) or track == "TRACK_A_AUDIT"

    matched_kw = [k for k in keywords if k.strip() and k.lower() in lower]
    matched_ent = [e for e in target_entities if e.strip() and e.lower() in lower]

    breakdown: dict[str, float] = {
        "keyword_hits": float(len(matched_kw) * 15),
        "entity_hits": float(len(matched_ent) * 25),
        "official_source": 30.0 if is_official else 0.0,
    }
    total = sum(breakdown.values())

    filter_reason: str | None = None
    if is_official and len(matched_ent) >= 1 and len(matched_kw) >= 1:
        tier = EvidenceTier.TIER_1_PRIMARY
    elif len(matched_ent) >= 2 or (len(matched_ent) >= 1 and len(matched_kw) >= 2):
        tier = EvidenceTier.TIER_2_CORROBORATED
    elif len(matched_ent) >= 1 or len(matched_kw) >= 1:
        tier = EvidenceTier.TIER_3_UNVERIFIED
    else:
        tier = EvidenceTier.FILTERED_REVIEWED
        filter_reason = "NO_TARGET_ENTITY_OR_KEYWORD_MATCH"

    excerpts: list[PageExcerpt] = []
    search_terms = list(dict.fromkeys([*target_entities, *keywords]))
    for term in search_terms:
        clean = term.strip()
        if not clean:
            continue
        pos = lower.find(clean.lower())
        if pos >= 0:
            start = max(0, pos - 120)
            end = min(len(combined), pos + 280)
            excerpts.append(
                PageExcerpt(
                    page=1,
                    offset=pos,
                    text=combined[start:end].strip(),
                    matched_terms=[clean],
                )
            )
            if len(excerpts) >= 3:
                break
    if not excerpts and snippet_hint:
        excerpts.append(PageExcerpt(page=1, offset=0, text=snippet_hint[:320], matched_terms=[]))

    receipt = XRayReceipt(
        receipt_id=receipt_id,
        case_id=case_id,
        url=url,
        domain=domain,
        track="TRACK_A_AUDIT" if track == "TRACK_A_AUDIT" else "TRACK_B_WEB",
        hop=hop,
        http_status=http_status,
        content_type=content_type,
        byte_size=len(html_bytes),
        page_count=1,
        sha256=sha256,
        ocr_used=False,
        ocr_pages=0,
        raw_bytes_evicted=True,
        pinned_local_path=None,
        metadata={"Title": title} if title else {},
        metadata_anomalies=[],
        matched_keywords=matched_kw,
        extracted_entities=matched_ent,
        extracted_ids={},
        embedded_links=outbound[:25],
        excerpts=excerpts,
        score_breakdown=breakdown,
        total_score=total,
        tier=tier,
        filter_reason=filter_reason,
    )
    return receipt, outbound


def _search_bing_rss(query: str, max_results: int = 10, timeout: float = 12.0) -> tuple[list[dict[str, str]], str | None]:
    """Queries Bing RSS XML endpoint (zero API key required, clean structured links)."""
    try:
        resp = httpx.get(
            "https://www.bing.com/search",
            params={"q": query, "format": "rss"},
            headers={
                "User-Agent": USER_AGENT,
                "Accept": "application/rss+xml,application/xml,text/xml;q=0.9",
                "Accept-Language": "en-US,en;q=0.9",
            },
            timeout=timeout,
            follow_redirects=True,
        )
    except Exception as exc:
        return [], f"Bing RSS network error: {type(exc).__name__}: {str(exc)[:140]}"

    if resp.status_code != 200:
        return [], f"Bing RSS returned HTTP {resp.status_code}"

    results: list[dict[str, str]] = []
    seen: set[str] = set()
    try:
        import xml.etree.ElementTree as ET

        root = ET.fromstring(resp.text)
        for item in root.findall(".//item"):
            link_el = item.find("link")
            title_el = item.find("title")
            desc_el = item.find("description")
            raw_link = (link_el.text or "").strip() if link_el is not None else ""
            canon = canonicalize_url(raw_link)
            if not canon or canon in seen:
                continue
            seen.add(canon)
            title = (title_el.text or "").strip() if title_el is not None else ""
            snippet = (desc_el.text or "").strip() if desc_el is not None else ""
            results.append({"url": canon, "title": title[:200], "snippet": snippet[:400]})
            if len(results) >= max_results:
                break
    except Exception as exc:
        return [], f"Failed parsing Bing RSS XML: {type(exc).__name__}"

    return results, None


def _search_open_web(query: str, max_results: int = 8) -> tuple[list[dict[str, str]], str, str | None]:
    """Multi-engine zero-key open-web search: Bing RSS -> DuckDuckGo HTML."""
    results, err_bing = _search_bing_rss(query, max_results=max_results)
    if results:
        return results, "bing_rss", None
    results_ddg, err_ddg = _search_duckduckgo_html(query, max_results=max_results)
    if results_ddg:
        return results_ddg, "duckduckgo_html", None
    combined = "; ".join(e for e in (err_bing, err_ddg) if e) or "No search hits returned"
    return [], "none", combined


def _find_tesseract_exe() -> str | None:
    found = shutil.which("tesseract")
    if found:
        return found
    for candidate in (
        r"C:\Program Files\Tesseract-OCR\tesseract.exe",
        r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
    ):
        if os.path.isfile(candidate):
            return candidate
    return None


def detect_capabilities() -> dict[str, Any]:
    """Reports local runtime capabilities accurately (no stubs)."""
    tess_exe = _find_tesseract_exe()
    tess_langs: list[str] = []
    if tess_exe:
        try:
            import subprocess

            out = subprocess.check_output(
                [tess_exe, "--list-langs"],
                stderr=subprocess.STDOUT,
                text=True,
                timeout=5,
                env=os.environ.copy(),
            )
            tess_langs = [l.strip() for l in out.splitlines()[1:] if l.strip()]
        except Exception:
            tess_langs = []

    pw_installed = False
    try:
        __import__("playwright")
        pw_installed = True
    except ImportError:
        pw_installed = False

    return {
        "tesseract_available": bool(tess_exe),
        "tesseract_path": tess_exe or "",
        "tesseract_langs": tess_langs,
        "tessdata_prefix": os.environ.get("TESSDATA_PREFIX") or "",
        "playwright_available": pw_installed,
        "external_api_keys_required": False,
        "discovery_engine": "bing_rss + duckduckgo_html fallback (zero-cost open web)",
    }


def run_case_discovery(
    vault: LocalVault,
    brief: CaseBrief,
    *,
    max_queries: int = 3,
    max_urls_to_fetch: int = 8,
    max_pdf_bytes: int = 12 * 1024 * 1024,
) -> dict[str, Any]:
    """Runs live open-web discovery + RAM-stream-scan-discard into SQLite WAL."""
    started = time.monotonic()
    vault.upsert_case(brief)
    planned = build_discovery_matrix(brief)
    executed_queries = planned[: max(1, max_queries)]
    registry = ResilienceRegistry(failure_threshold=2, cooldown_seconds=45.0, max_retries=1)

    warnings: list[str] = []
    caps = detect_capabilities()
    if not caps["tesseract_available"]:
        warnings.append(
            "Tesseract OCR binary not found on PATH — text-based PDFs & HTML still scan fully; install Tesseract to enable scanned PDF OCR (eng+hin)."
        )

    candidates: list[dict[str, Any]] = []
    seen_canon: set[str] = set()
    search_errors: list[str] = []

    for q in executed_queries:
        results, engine_used, err = _search_open_web(q.query, max_results=6)
        if err:
            search_errors.append(f"{q.query_id}: {err}")
            continue
        for r in results:
            canon = r["url"]
            if canon in seen_canon:
                continue
            seen_canon.add(canon)
            candidates.append(
                {
                    "url": canon,
                    "title": r.get("title", ""),
                    "snippet": r.get("snippet", ""),
                    "track": q.track,
                    "hop": q.hop,
                    "layer": q.layer,
                    "engine": engine_used,
                }
            )

    # Enqueue all discovered URLs into crawl_frontier
    frontier_rows = [
        (c["url"], c["url"], extract_domain(c["url"]), c["track"], c["hop"], c["layer"])
        for c in candidates
    ]
    urls_enqueued = vault.enqueue_urls(brief.case_id, frontier_rows) if frontier_rows else 0

    pin_dir = vault.db_path.parent / "pinned_pdfs"
    receipts_saved = 0
    blocked_count = 0
    fetch_errors: list[str] = []

    for c in candidates[: max(1, max_urls_to_fetch)]:
        url = c["url"]
        domain = extract_domain(url)
        allowed, blocked_reason = registry.can_request(domain)
        if not allowed:
            fetch_errors.append(f"{domain}: skipped ({blocked_reason})")
            continue

        decision = preflight_check(url, max_bytes=max_pdf_bytes)
        if not decision.allow:
            fetch_errors.append(f"{domain}: {decision.reason}")
            continue

        receipt_id = f"rcpt-{hashlib.sha1(url.encode('utf-8')).hexdigest()[:12]}"
        try:
            with httpx.Client(
                timeout=12.0,
                follow_redirects=True,
                headers={"User-Agent": USER_AGENT, "Accept": "*/*"},
            ) as client:
                with client.stream("GET", url) as resp:
                    status = resp.status_code
                    ct = (resp.headers.get("Content-Type") or "").lower()
                    cl_header = resp.headers.get("Content-Length")
                    cl = int(cl_header) if cl_header and cl_header.isdigit() else None

                    pf = preflight_check(url, content_type=ct, content_length=cl, max_bytes=max_pdf_bytes)
                    if not pf.allow:
                        fetch_errors.append(f"{domain}: {pf.reason}")
                        continue

                    if status in (401, 403, 429, 451, 503):
                        sample = b""
                        for chunk in resp.iter_bytes():
                            sample += chunk
                            if len(sample) >= 4096:
                                break
                        reason = f"HTTP {status} from {domain}"
                        registry.enqueue_block(url, reason, http_status=status)
                        vault.save_block_item(
                            BlockQueueItem(
                                block_id=f"blk-{hashlib.sha1(url.encode()).hexdigest()[:10]}",
                                case_id=brief.case_id,
                                domain=domain,
                                url=url,
                                reason=reason,
                                http_status=status,
                            )
                        )
                        blocked_count += 1
                        continue

                    buf = bytearray()
                    too_big = False
                    for chunk in resp.iter_bytes():
                        buf.extend(chunk)
                        if len(buf) > max_pdf_bytes:
                            too_big = True
                            break
                    if too_big:
                        buf.clear()
                        fetch_errors.append(f"{domain}: exceeded {max_pdf_bytes // (1024 * 1024)} MB RAM cap")
                        continue

            registry.record_success(domain)
            is_pdf = "pdf" in ct or url.lower().split("?")[0].endswith(".pdf") or buf[:4] == b"%PDF"

            if is_pdf:
                receipt = scan_pdf_bytes_and_evict(
                    receipt_id=receipt_id,
                    case_id=brief.case_id,
                    url=url,
                    pdf_bytes=buf,
                    keywords=brief.keywords,
                    target_entities=brief.target_entities,
                    track=c["track"],
                    hop=c["hop"],
                    http_status=status,
                    content_type=ct or "application/pdf",
                    ocr_langs="eng+hin" if "hin" in caps["tesseract_langs"] else "eng",
                    enable_ocr=bool(caps["tesseract_available"]),
                    pin_dir=pin_dir,
                )
            else:
                receipt, _outbound = _html_to_receipt(
                    receipt_id=receipt_id,
                    case_id=brief.case_id,
                    url=url,
                    html_bytes=bytes(buf),
                    title_hint=c["title"],
                    snippet_hint=c["snippet"],
                    keywords=brief.keywords,
                    target_entities=brief.target_entities,
                    track=c["track"],
                    hop=c["hop"],
                    http_status=status,
                    content_type=ct or "text/html",
                )
                buf.clear()

            vault.save_receipt(receipt)
            receipts_saved += 1

            # Persist lightweight entity nodes, edges & timeline event grounded in this receipt
            matched_ents = receipt.extracted_entities
            for idx, ent in enumerate(matched_ents):
                nid = f"ent-{hashlib.sha1(ent.lower().encode()).hexdigest()[:10]}"
                vault.save_node(
                    EntityNode(
                        node_id=nid,
                        case_id=brief.case_id,
                        label=ent,
                        entity_type="org",
                        hop=receipt.hop,
                        metadata={"receipt_id": receipt.receipt_id, "url": receipt.url},
                    )
                )
                if idx > 0:
                    prev_nid = f"ent-{hashlib.sha1(matched_ents[0].lower().encode()).hexdigest()[:10]}"
                    vault.save_edge(
                        EntityEdge(
                            edge_id=f"edg-{hashlib.sha1(f'{prev_nid}:{nid}:{receipt.receipt_id}'.encode()).hexdigest()[:10]}",
                            case_id=brief.case_id,
                            source_id=prev_nid,
                            target_id=nid,
                            relation="co_occurrence",
                            receipt_id=receipt.receipt_id,
                            page=receipt.excerpts[0].page if receipt.excerpts else None,
                            evidence_snippet=receipt.excerpts[0].text[:200] if receipt.excerpts else "",
                            tier=receipt.tier,
                        )
                    )

            dates = receipt.extracted_ids.get("date") or []
            if dates and receipt.tier != EvidenceTier.FILTERED_REVIEWED:
                vault.save_timeline_event(
                    TimelineEvent(
                        event_id=f"tl-{receipt.receipt_id}",
                        case_id=brief.case_id,
                        event_date=dates[0],
                        title=receipt.metadata.get("Title") or receipt.domain,
                        detail=receipt.excerpts[0].text[:200] if receipt.excerpts else receipt.url,
                        receipt_id=receipt.receipt_id,
                        tier=receipt.tier,
                    )
                )
        except Exception as exc:
            reason = f"{type(exc).__name__}: {str(exc)[:140]}"
            registry.record_failure(domain, reason)
            fetch_errors.append(f"{domain}: {reason}")

    elapsed_ms = int((time.monotonic() - started) * 1000)
    if search_errors:
        warnings.extend(search_errors)

    return {
        "ok": True,
        "case_id": brief.case_id,
        "queries_planned": len(planned),
        "queries_executed": [q.__dict__ for q in executed_queries],
        "urls_discovered": len(candidates),
        "urls_enqueued": urls_enqueued,
        "receipts_saved": receipts_saved,
        "blocked_queued": blocked_count,
        "fetch_errors": fetch_errors[:10],
        "warnings": warnings,
        "capabilities": caps,
        "elapsed_ms": elapsed_ms,
        "stats": vault.case_stats(brief.case_id),
    }
