"""Stream-Scan-Discard PDF & Forensics Engine (Zero SSD Bloat).

1. Pre-flight gate checks Content-Type, Content-Length, and skip rules.
2. Streams PDF bytes into a bounded RAM buffer (never writes temp PDFs to disk).
3. Computes SHA-256 fingerprint, extracts metadata, links, and page-indexed text.
4. Triggers local Tesseract OCR fallback (eng+hin) only when text is absent/sparse.
5. Scores & extracts excerpts, builds a Forensic X-Ray Receipt (even if filtered).
6. Immediately evicts raw PDF bytes from RAM unless explicitly pinned / Tier-1 hit.
"""

from __future__ import annotations

import hashlib
import io
import re
import shutil
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import AsyncIterator

from .models import EvidenceTier, MetadataAnomaly, PageExcerpt, XRayReceipt
from .resilience import extract_domain

DEFAULT_MAX_PDF_BYTES = 35 * 1024 * 1024  # 35 MB RAM cap tuned for 8 GB RAM laptops
MIN_TEXT_CHARS_BEFORE_OCR = 60

ID_PATTERNS: dict[str, re.Pattern[str]] = {
    "gstin": re.compile(r"\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b"),
    "cin": re.compile(r"\b[UL]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}\b"),
    "tender_id": re.compile(
        r"\b(?:NIT|RFP|EOI|GEM|TENDER|WO|WORK\s*ORDER)[\s:/#-]*[A-Z0-9][A-Z0-9/\-_.]{3,28}\b",
        re.IGNORECASE,
    ),
    "amount_inr": re.compile(
        r"(?:Rs\.?|INR|₹)\s*[\d,]+(?:\.\d+)?(?:\s*(?:crore|cr|lakh|lakhs|million|billion))?",
        re.IGNORECASE,
    ),
    "date": re.compile(
        r"\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4})\b",
        re.IGNORECASE,
    ),
}

OFFICIAL_DOMAIN_RE = re.compile(
    r"\.(gov|gov\.in|nic\.in|ac\.in|res\.in|edu)(\.[a-z]{2})?$",
    re.IGNORECASE,
)


@dataclass
class PreflightDecision:
    allow: bool
    reason: str


def preflight_check(
    url: str,
    content_type: str = "",
    content_length: int | None = None,
    max_bytes: int = DEFAULT_MAX_PDF_BYTES,
) -> PreflightDecision:
    lower_url = url.lower()
    if any(lower_url.endswith(ext) for ext in (".mp4", ".avi", ".mkv", ".zip", ".exe", ".dmg", ".iso", ".mp3", ".wav")):
        return PreflightDecision(False, "PREFLIGHT_SKIP_BINARY_EXTENSION")
    if content_length is not None and content_length > max_bytes:
        return PreflightDecision(False, f"PREFLIGHT_TOO_LARGE:{content_length}")
    ct = (content_type or "").lower()
    if ct and not any(k in ct for k in ("pdf", "html", "text", "xml", "json", "octet-stream")):
        return PreflightDecision(False, f"PREFLIGHT_SKIP_CONTENT_TYPE:{ct.split(';')[0]}")
    return PreflightDecision(True, "ALLOWED")


async def stream_into_bounded_ram(
    chunks: AsyncIterator[bytes],
    max_bytes: int = DEFAULT_MAX_PDF_BYTES,
) -> tuple[bytearray | None, int, str | None]:
    buf = bytearray()
    total = 0
    async for chunk in chunks:
        if not chunk:
            continue
        total += len(chunk)
        if total > max_bytes:
            buf.clear()
            del buf
            return None, total, f"STREAM_EXCEEDED_CAP:{max_bytes}"
        buf.extend(chunk)
    return buf, total, None


def _parse_pdf_date(raw: str) -> str | None:
    """Normalizes PDF D:YYYYMMDDHHmmSS dates to YYYY-MM-DD when valid."""
    m = re.search(r"(\d{4})(\d{2})(\d{2})", raw or "")
    if not m:
        return None
    y, mo, d = m.group(1), m.group(2), m.group(3)
    if 1970 <= int(y) <= 2100 and 1 <= int(mo) <= 12 and 1 <= int(d) <= 31:
        return f"{y}-{mo}-{d}"
    return None


def detect_metadata_anomalies(meta: dict[str, str], claimed_date: str | None = None) -> list[MetadataAnomaly]:
    anomalies: list[MetadataAnomaly] = []
    created = _parse_pdf_date(meta.get("CreationDate", ""))
    modified = _parse_pdf_date(meta.get("ModDate", ""))

    if created and modified and modified < created:
        anomalies.append(
            MetadataAnomaly(
                code="MOD_BEFORE_CREATION",
                severity="high",
                detail=f"ModDate ({modified}) precedes CreationDate ({created}).",
            )
        )
    if claimed_date and created and created > claimed_date:
        anomalies.append(
            MetadataAnomaly(
                code="CREATED_AFTER_CLAIMED_DATE",
                severity="medium",
                detail=f"PDF CreationDate ({created}) is later than claimed document date ({claimed_date}).",
            )
        )
    creator = (meta.get("Creator", "") + " " + meta.get("Producer", "")).lower()
    if any(tool in creator for tool in ("photoshop", "gimp", "ilovepdf", "sejda", "smallpdf", "canva")):
        anomalies.append(
            MetadataAnomaly(
                code="POST_PROCESSED_EDITOR_TRACE",
                severity="low",
                detail=f"Document metadata shows post-processing editor trace: {meta.get('Producer') or meta.get('Creator')}",
            )
        )
    return anomalies


def extract_ids_from_text(text: str) -> dict[str, list[str]]:
    found: dict[str, list[str]] = {}
    for key, pattern in ID_PATTERNS.items():
        vals = []
        seen = set()
        for m in pattern.findall(text):
            norm = re.sub(r"\s+", " ", m).strip()
            if norm.lower() not in seen:
                seen.add(norm.lower())
                vals.append(norm)
            if len(vals) >= 25:
                break
        if vals:
            found[key] = vals
    return found


def _try_ocr_pdf_bytes(raw_bytes: bytes, ocr_langs: str = "eng+hin", max_pages: int = 10) -> tuple[str, int]:
    """Optional local OCR fallback via Tesseract. Returns ('', 0) cleanly if unavailable."""
    if not shutil.which("tesseract"):
        return "", 0
    try:
        import pytesseract  # type: ignore
        import pdfplumber  # type: ignore
    except ImportError:
        return "", 0

    texts: list[str] = []
    ocr_pages = 0
    try:
        with pdfplumber.open(io.BytesIO(raw_bytes)) as pdf:
            for page in pdf.pages[:max_pages]:
                img = page.to_image(resolution=150).original
                ocr_text = pytesseract.image_to_string(img, lang=ocr_langs) or ""
                if ocr_text.strip():
                    texts.append(ocr_text.strip())
                    ocr_pages += 1
    except Exception:
        return "", 0
    return "\n\n".join(texts), ocr_pages


def _score_document(
    url: str,
    full_text: str,
    keywords: list[str],
    target_entities: list[str],
    track: str,
) -> tuple[float, dict[str, float], EvidenceTier, list[str], list[str], str | None]:
    lower = full_text.lower()
    domain = extract_domain(url)
    is_official = bool(OFFICIAL_DOMAIN_RE.search(domain)) or track == "TRACK_A_AUDIT"
    is_pdf = ".pdf" in url.lower()

    matched_kw = [k for k in keywords if k.strip() and k.lower() in lower]
    matched_ent = [e for e in target_entities if e.strip() and e.lower() in lower]

    breakdown: dict[str, float] = {
        "keyword_hits": float(len(matched_kw) * 15),
        "entity_hits": float(len(matched_ent) * 25),
        "official_source": 30.0 if is_official else 0.0,
        "pdf_bonus": 20.0 if is_pdf else 0.0,
    }
    total = sum(breakdown.values())

    if is_official and len(matched_ent) >= 1 and len(matched_kw) >= 1:
        return total, breakdown, EvidenceTier.TIER_1_PRIMARY, matched_kw, matched_ent, None
    if len(matched_ent) >= 2 or (len(matched_ent) >= 1 and len(matched_kw) >= 2):
        return total, breakdown, EvidenceTier.TIER_2_CORROBORATED, matched_kw, matched_ent, None
    if len(matched_ent) >= 1 or len(matched_kw) >= 1:
        return total, breakdown, EvidenceTier.TIER_3_UNVERIFIED, matched_kw, matched_ent, None
    return (
        total,
        breakdown,
        EvidenceTier.FILTERED_REVIEWED,
        matched_kw,
        matched_ent,
        "NO_TARGET_ENTITY_OR_KEYWORD_MATCH",
    )


def scan_pdf_bytes_and_evict(
    *,
    receipt_id: str,
    case_id: str,
    url: str,
    pdf_bytes: bytes | bytearray,
    keywords: list[str],
    target_entities: list[str],
    track: str = "TRACK_A_AUDIT",
    hop: int = 0,
    http_status: int | None = 200,
    content_type: str = "application/pdf",
    ocr_langs: str = "eng+hin",
    enable_ocr: bool = True,
    pin_dir: str | Path | None = None,
    force_pin: bool = False,
    claimed_date: str | None = None,
) -> XRayReceipt:
    """Inspects PDF bytes entirely in RAM, creates an X-Ray Receipt, and EVICTS raw bytes.

    Raw PDF bytes are written to disk ONLY if `force_pin=True` or Tier-1 hit with `pin_dir` provided.
    """
    raw = bytes(pdf_bytes)
    byte_size = len(raw)
    sha256 = hashlib.sha256(raw).hexdigest()

    metadata: dict[str, str] = {}
    embedded_links: list[str] = []
    page_texts: list[str] = []
    page_count = 0

    try:
        from pypdf import PdfReader  # type: ignore

        reader = PdfReader(io.BytesIO(raw))
        page_count = len(reader.pages)
        if reader.metadata:
            for k, v in reader.metadata.items():
                clean_k = str(k).lstrip("/")
                if v is not None:
                    metadata[clean_k] = str(v)[:300]

        for page in reader.pages:
            txt = page.extract_text() or ""
            page_texts.append(txt)
            annots = page.get("/Annots")
            if annots:
                for annot_ref in annots:
                    try:
                        annot = annot_ref.get_object()
                        action = annot.get("/A")
                        if action and action.get("/URI"):
                            uri = str(action.get("/URI")).strip()
                            if uri.startswith(("http://", "https://")) and uri not in embedded_links:
                                embedded_links.append(uri)
                    except Exception:
                        continue
    except Exception:
        # Fallback plain-text scan if buffer is a minimal synthetic/text-like PDF
        decoded = raw.decode("latin-1", errors="ignore")
        page_texts = [decoded]
        page_count = max(1, decoded.count("/Type /Page"))

    full_text = "\n\n".join(page_texts)
    ocr_used = False
    ocr_pages = 0

    if enable_ocr and len(re.sub(r"\s+", "", full_text)) < MIN_TEXT_CHARS_BEFORE_OCR:
        ocr_txt, ocr_pages = _try_ocr_pdf_bytes(raw, ocr_langs=ocr_langs)
        if ocr_txt:
            ocr_used = True
            full_text = ocr_txt
            page_texts = [ocr_txt]

    total_score, breakdown, tier, matched_kw, matched_ent, filter_reason = _score_document(
        url=url,
        full_text=full_text,
        keywords=keywords,
        target_entities=target_entities,
        track=track,
    )

    excerpts: list[PageExcerpt] = []
    search_terms = list(dict.fromkeys([*target_entities, *keywords]))
    for idx, ptxt in enumerate(page_texts, start=1):
        hits = [t for t in search_terms if t.strip() and t.lower() in ptxt.lower()]
        if hits:
            first_term = hits[0].lower()
            pos = max(0, ptxt.lower().find(first_term))
            start = max(0, pos - 140)
            end = min(len(ptxt), pos + 320)
            snippet = re.sub(r"\s+", " ", ptxt[start:end]).strip()
            excerpts.append(
                PageExcerpt(page=idx, offset=pos, text=snippet, matched_terms=hits)
            )
            if len(excerpts) >= 6:
                break

    anomalies = detect_metadata_anomalies(metadata, claimed_date=claimed_date)
    extracted_ids = extract_ids_from_text(full_text)

    # Selective pinning: write raw PDF ONLY for explicit user pin or Tier-1 hit
    pinned_path: str | None = None
    raw_evicted = True
    if pin_dir and (force_pin or tier == EvidenceTier.TIER_1_PRIMARY):
        target_dir = Path(pin_dir)
        target_dir.mkdir(parents=True, exist_ok=True)
        dest = target_dir / f"{sha256[:16]}.pdf"
        dest.write_bytes(raw)
        pinned_path = str(dest)
        raw_evicted = False

    # Explicitly drop raw bytes reference before returning receipt
    if isinstance(pdf_bytes, bytearray):
        pdf_bytes.clear()
    del raw

    return XRayReceipt(
        receipt_id=receipt_id,
        case_id=case_id,
        url=url,
        domain=extract_domain(url),
        track="TRACK_A_AUDIT" if track == "TRACK_A_AUDIT" else "TRACK_B_WEB",
        hop=hop,
        http_status=http_status,
        content_type=content_type,
        byte_size=byte_size,
        page_count=page_count,
        sha256=sha256,
        ocr_used=ocr_used,
        ocr_pages=ocr_pages,
        raw_bytes_evicted=raw_evicted,
        pinned_local_path=pinned_path,
        metadata=metadata,
        metadata_anomalies=anomalies,
        matched_keywords=matched_kw,
        extracted_entities=matched_ent,
        extracted_ids=extracted_ids,
        embedded_links=embedded_links[:50],
        excerpts=excerpts,
        score_breakdown=breakdown,
        total_score=total_score,
        tier=tier,
        filter_reason=filter_reason,
    )


def build_minimal_pdf_bytes(text: str, creator: str = "NexusFixture", producer: str = "NexusFixture", creation_date: str = "D:20260115100000", mod_date: str = "D:20260115100000") -> bytes:
    """Builds a valid minimal single-page PDF in memory (for automated tests)."""
    safe = text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    stream = f"BT /F1 11 Tf 40 740 Td ({safe}) Tj ET".encode("latin-1", errors="ignore")
    objs = [
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        b"3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /MediaBox [0 0 612 792] /Contents 5 0 R >>\nendobj\n",
        b"4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
        f"5 0 obj\n<< /Length {len(stream)} >>\nstream\n".encode("ascii") + stream + b"\nendstream\nendobj\n",
        f"6 0 obj\n<< /Creator ({creator}) /Producer ({producer}) /CreationDate ({creation_date}) /ModDate ({mod_date}) >>\nendobj\n".encode("latin-1"),
    ]
    out = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for o in objs:
        offsets.append(len(out))
        out.extend(o)
    xref_pos = len(out)
    out.extend(f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode("ascii"))
    for off in offsets[1:]:
        out.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    out.extend(
        f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii")
    )
    return bytes(out)
