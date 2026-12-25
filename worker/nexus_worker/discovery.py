"""4-Layer Unlimited Open-Pattern Discovery Mesh (No Hardcoded 10-20 Site Cap).

- Layer A: Multi-Engine Metasearch Fan-Out query matrix + URL normalization
- Layer B: Structural & Wildcard Expansion across public/gov TLDs & audit lexemes
- Layer C: Live Outbound Link-Hopping (HTML anchors, iframes, PDF embedded URIs)
- Layer D: Deep Pagination, Table & Archive Sweeper with stop-on-repeat guards
"""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass, field
from urllib.parse import parse_qsl, urlencode, urljoin, urlparse, urlunparse

from .models import CaseBrief, ScopeMode

AUDIT_LEXEMES: list[str] = [
    "tender",
    "sanction",
    "gazette",
    "CAG",
    "affidavit",
    "corrigendum",
    "BoQ",
    "work order",
    "utilization certificate",
    "NOC",
    "allotment",
    "minutes",
    "order no",
    "RTI",
]

PUBLIC_TLD_PATTERNS: list[str] = [
    "*.gov.in",
    "*.nic.in",
    "*.org.in",
    "*.res.in",
    "*.ac.in",
    "*.gov",
]

# Deterministic Devanagari/English transliteration hints (seed expansion helper)
TRANSLITERATION_HINTS: dict[str, list[str]] = {
    "tender": ["निविदा"],
    "gazette": ["राजपत्र"],
    "affidavit": ["शपथ पत्र"],
    "order": ["आदेश"],
    "notice": ["सूचना"],
    "audit": ["लेखा परीक्षा"],
    "sanction": ["स्वीकृति"],
    "allotment": ["आवंटन"],
}

DROP_QUERY_PARAMS = {
    "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content",
    "fbclid", "gclid", "mc_cid", "mc_eid", "ref",
}


def canonicalize_url(raw_url: str) -> str:
    try:
        p = urlparse(raw_url.strip())
        if p.scheme not in ("http", "https"):
            return ""
        host = (p.hostname or "").lower().removeprefix("www.")
        path = re.sub(r"/+", "/", p.path).rstrip("/") or "/"
        kept = [
            (k, v)
            for k, v in parse_qsl(p.query, keep_blank_values=False)
            if k.lower() not in DROP_QUERY_PARAMS
        ]
        kept.sort()
        return urlunparse((p.scheme.lower(), host, path, "", urlencode(kept), ""))
    except Exception:
        return ""


@dataclass
class PlannedQuery:
    query_id: str
    layer: str
    track: str
    hop: int
    query: str
    target_engines: list[str] = field(default_factory=list)


def expand_entity_variants(brief: CaseBrief) -> list[str]:
    variants: list[str] = []
    seen: set[str] = set()
    for item in [*brief.target_entities, *brief.aliases]:
        clean = item.strip()
        if clean and clean.lower() not in seen:
            seen.add(clean.lower())
            variants.append(clean)
        # Add simple hyphen/space collapse variant for org names
        compact = re.sub(r"\s+", " ", clean.replace("-", " ")).strip()
        if compact and compact.lower() not in seen:
            seen.add(compact.lower())
            variants.append(compact)
    return variants


def expand_hindi_terms(keywords: list[str]) -> list[str]:
    extras: list[str] = []
    for k in keywords:
        for eng, hi_list in TRANSLITERATION_HINTS.items():
            if eng in k.lower():
                extras.extend(hi_list)
    return list(dict.fromkeys(extras))


def build_discovery_matrix(brief: CaseBrief) -> list[PlannedQuery]:
    """Generates a deterministic, bounded multi-layer query plan (no hardcoded site whitelist)."""
    entities = expand_entity_variants(brief)
    quoted_entities = [f'"{e}"' for e in entities[:4]]
    kw_pool = brief.keywords or ["tender", "audit", "affidavit", "sanction"]
    audit_or = "(" + " OR ".join(f'"{t}"' if " " in t else t for t in AUDIT_LEXEMES[:10]) + ")"
    kw_or = "(" + " OR ".join(f'"{k}"' if " " in k else k for k in kw_pool[:8]) + ")"
    hi_terms = expand_hindi_terms(kw_pool)

    planned: list[PlannedQuery] = []
    idx = 1

    def _add(layer: str, track: str, hop: int, q: str, engines: list[str]) -> None:
        nonlocal idx
        planned.append(
            PlannedQuery(
                query_id=f"Q-{idx:03d}",
                layer=layer,
                track=track,
                hop=hop,
                query=q.strip(),
                target_engines=engines,
            )
        )
        idx += 1

    primary_pair = " ".join(quoted_entities[:2]) if quoted_entities else kw_or

    # Layer B (Track A): Broad public TLD wildcard + filetype:pdf + audit lexemes
    tld_clause = "(" + " OR ".join(f"site:{t}" for t in PUBLIC_TLD_PATTERNS[:4]) + ")"
    _add("B", "TRACK_A_AUDIT", 0, f"{primary_pair} {kw_or} filetype:pdf", ["google", "bing", "ddg", "brave"])
    _add("B", "TRACK_A_AUDIT", 0, f"{primary_pair} {tld_clause} {audit_or}", ["google", "bing", "ddg"])

    if hi_terms:
        hi_or = "(" + " OR ".join(f'"{h}"' if " " in h else h for h in hi_terms[:5]) + ")"
        _add("B", "TRACK_A_AUDIT", 1, f"{primary_pair} {hi_or} filetype:pdf", ["google", "ddg"])

    # Layer A (Track B): Open-web exact phrase metasearch (only in COMPLETE_WEB)
    if brief.scope_mode == ScopeMode.COMPLETE_WEB:
        _add("A", "TRACK_B_WEB", 0, f"{primary_pair} {kw_or}", ["ddg", "bing", "searxng", "google"])
        if len(quoted_entities) >= 2:
            for e in quoted_entities[:2]:
                _add(
                    "A",
                    "TRACK_B_WEB",
                    1,
                    f'{e} {kw_or} -site:wikipedia.org',
                    ["ddg", "searxng", "bing"],
                )

    return planned


def extract_outbound_links(html: str, base_url: str, max_links: int = 80) -> list[str]:
    """Layer C: Extracts HTML anchors, iframes, and pagination links."""
    urls: list[str] = []
    seen: set[str] = set()
    try:
        from bs4 import BeautifulSoup  # type: ignore

        soup = BeautifulSoup(html, "lxml")
        for tag, attr in (("a", "href"), ("iframe", "src"), ("link", "href")):
            for el in soup.find_all(tag):
                raw = el.get(attr)
                if not raw or not isinstance(raw, str):
                    continue
                absolute = urljoin(base_url, raw.strip())
                canon = canonicalize_url(absolute)
                if canon and canon not in seen:
                    seen.add(canon)
                    urls.append(canon)
                    if len(urls) >= max_links:
                        return urls
    except Exception:
        # Regex fallback if BeautifulSoup/lxml unavailable
        for raw in re.findall(r'(?:href|src)=["\']([^"\']+)["\']', html, re.IGNORECASE):
            absolute = urljoin(base_url, raw.strip())
            canon = canonicalize_url(absolute)
            if canon and canon not in seen:
                seen.add(canon)
                urls.append(canon)
                if len(urls) >= max_links:
                    return urls
    return urls


def page_signature(html_or_text: str) -> str:
    """Stop-on-repeat guard for Layer D deep pagination sweeper."""
    normalized = re.sub(r"\s+", " ", html_or_text).strip().lower()
    return hashlib.sha256(normalized[:12000].encode("utf-8", errors="ignore")).hexdigest()
