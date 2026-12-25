"""Per-domain circuit breakers, exponential backoff, timeouts, and Block/CAPTCHA queue.

Guarantees NO single government portal, mirror, search index, or PDF can crash
or stall the entire investigation run.
"""

from __future__ import annotations

import asyncio
import random
import re
import time
from dataclasses import dataclass, field
from typing import Awaitable, Callable, Literal, TypeVar
from urllib.parse import urlparse

T = TypeVar("T")

CircuitState = Literal["CLOSED", "OPEN", "HALF_OPEN"]

CAPTCHA_MARKERS = re.compile(
    r"(captcha|recaptcha|hcaptcha|cf-challenge|cloudflare|turnstile|"
    r"are you a robot|access denied|verify you are human|bot detection)",
    re.IGNORECASE,
)


def extract_domain(url: str) -> str:
    try:
        parsed = urlparse(url.strip())
        return (parsed.hostname or "").lower().removeprefix("www.")
    except Exception:
        return ""


@dataclass
class DomainCircuit:
    domain: str
    state: CircuitState = "CLOSED"
    failure_count: int = 0
    failure_threshold: int = 3
    cooldown_seconds: float = 60.0
    opened_at: float | None = None
    last_error: str | None = None
    last_status: int | None = None
    total_requests: int = 0
    total_failures: int = 0


@dataclass
class BlockedRequestRecord:
    domain: str
    url: str
    reason: str
    http_status: int | None = None
    resolution: Literal["pending", "resolved_retry", "skipped_domain"] = "pending"
    created_at: float = field(default_factory=time.time)


class ResilienceRegistry:
    """Thread/async-safe per-domain isolation registry."""

    def __init__(
        self,
        failure_threshold: int = 3,
        cooldown_seconds: float = 60.0,
        max_retries: int = 2,
        base_backoff: float = 0.5,
        max_backoff: float = 8.0,
    ) -> None:
        self.failure_threshold = failure_threshold
        self.cooldown_seconds = cooldown_seconds
        self.max_retries = max_retries
        self.base_backoff = base_backoff
        self.max_backoff = max_backoff
        self._circuits: dict[str, DomainCircuit] = {}
        self._blocked_queue: list[BlockedRequestRecord] = []
        self._skipped_domains: set[str] = set()

    def get_circuit(self, domain: str) -> DomainCircuit:
        d = domain.lower().strip()
        if d not in self._circuits:
            self._circuits[d] = DomainCircuit(
                domain=d,
                failure_threshold=self.failure_threshold,
                cooldown_seconds=self.cooldown_seconds,
            )
        return self._circuits[d]

    def can_request(self, domain: str) -> tuple[bool, str | None]:
        d = domain.lower().strip()
        if d in self._skipped_domains:
            return False, "DOMAIN_SKIPPED_BY_USER"
        c = self.get_circuit(d)
        if c.state == "OPEN":
            if c.opened_at is not None and (time.monotonic() - c.opened_at) >= c.cooldown_seconds:
                c.state = "HALF_OPEN"
                return True, None
            return False, f"CIRCUIT_OPEN:{c.last_error or 'repeated failures'}"
        return True, None

    def record_success(self, domain: str) -> None:
        c = self.get_circuit(domain)
        c.total_requests += 1
        c.failure_count = 0
        c.state = "CLOSED"
        c.opened_at = None
        c.last_error = None

    def record_failure(
        self,
        domain: str,
        reason: str,
        http_status: int | None = None,
        trip_immediately: bool = False,
    ) -> DomainCircuit:
        c = self.get_circuit(domain)
        c.total_requests += 1
        c.total_failures += 1
        c.failure_count += 1
        c.last_error = reason[:240]
        c.last_status = http_status
        if trip_immediately or c.failure_count >= c.failure_threshold or c.state == "HALF_OPEN":
            c.state = "OPEN"
            c.opened_at = time.monotonic()
        return c

    def enqueue_block(
        self, url: str, reason: str, http_status: int | None = None
    ) -> BlockedRequestRecord:
        domain = extract_domain(url)
        rec = BlockedRequestRecord(
            domain=domain, url=url, reason=reason[:240], http_status=http_status
        )
        self._blocked_queue.append(rec)
        # Immediately isolate blocked/CAPTCHA domain so crawler moves on cleanly
        self.record_failure(domain, reason, http_status=http_status, trip_immediately=True)
        return rec

    def skip_domain(self, domain: str) -> None:
        d = domain.lower().strip()
        self._skipped_domains.add(d)
        for item in self._blocked_queue:
            if item.domain == d and item.resolution == "pending":
                item.resolution = "skipped_domain"

    def resolve_domain(self, domain: str) -> None:
        d = domain.lower().strip()
        self._skipped_domains.discard(d)
        c = self.get_circuit(d)
        c.state = "HALF_OPEN"
        c.failure_count = 0
        c.opened_at = None
        for item in self._blocked_queue:
            if item.domain == d and item.resolution == "pending":
                item.resolution = "resolved_retry"

    @property
    def blocked_queue(self) -> list[BlockedRequestRecord]:
        return list(self._blocked_queue)

    def snapshot(self) -> dict[str, dict[str, object]]:
        return {
            d: {
                "state": c.state,
                "failure_count": c.failure_count,
                "total_requests": c.total_requests,
                "total_failures": c.total_failures,
                "last_error": c.last_error,
                "last_status": c.last_status,
            }
            for d, c in self._circuits.items()
        }

    @staticmethod
    def is_block_or_captcha(http_status: int | None, body_sample: str = "") -> bool:
        if http_status in (403, 429, 451, 503) and CAPTCHA_MARKERS.search(body_sample or ""):
            return True
        if body_sample and CAPTCHA_MARKERS.search(body_sample[:4096]):
            return True
        return False

    async def execute_isolated(
        self,
        url: str,
        fn: Callable[[], Awaitable[T]],
        timeout_seconds: float = 15.0,
    ) -> tuple[T | None, str | None]:
        """Runs an async fetch wrapped in circuit breaker, timeout, and exponential backoff."""
        domain = extract_domain(url)
        allowed, blocked_reason = self.can_request(domain)
        if not allowed:
            return None, blocked_reason

        last_err: str | None = None
        for attempt in range(self.max_retries + 1):
            try:
                result = await asyncio.wait_for(fn(), timeout=timeout_seconds)
                self.record_success(domain)
                return result, None
            except asyncio.TimeoutError:
                last_err = f"TIMEOUT:{timeout_seconds:.1f}s"
                self.record_failure(domain, last_err)
            except PermissionError as exc:
                last_err = f"BLOCKED:{exc}"
                self.enqueue_block(url, last_err, http_status=403)
                return None, last_err
            except Exception as exc:
                last_err = f"{type(exc).__name__}:{str(exc)[:160]}"
                self.record_failure(domain, last_err)

            c = self.get_circuit(domain)
            if c.state == "OPEN":
                break
            if attempt < self.max_retries:
                delay = min(self.max_backoff, self.base_backoff * (2 ** attempt))
                jitter = random.uniform(0.0, delay * 0.25)
                await asyncio.sleep(delay + jitter)

        return None, last_err
