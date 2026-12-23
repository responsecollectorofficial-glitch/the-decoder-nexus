import asyncio
import unittest

from nexus_worker.resilience import ResilienceRegistry


class CircuitBreakerIsolationTests(unittest.TestCase):
    def test_timeout_opens_only_failing_domain(self) -> None:
        reg = ResilienceRegistry(failure_threshold=2, cooldown_seconds=30.0, max_retries=0, base_backoff=0.01)

        async def slow_fail() -> str:
            await asyncio.sleep(0.2)
            return "never"

        async def healthy_fetch() -> str:
            return "ok-data"

        async def run() -> None:
            for _ in range(2):
                res, err = await reg.execute_isolated("https://bad-portal.gov.in/doc.pdf", slow_fail, timeout_seconds=0.03)
                self.assertIsNone(res)
                self.assertIn("TIMEOUT", err or "")

            # Failing domain circuit must now be OPEN
            allowed, reason = reg.can_request("bad-portal.gov.in")
            self.assertFalse(allowed)
            self.assertIn("CIRCUIT_OPEN", reason or "")

            # Healthy domain must remain completely unaffected!
            ok_res, ok_err = await reg.execute_isolated("https://healthy-agency.nic.in/notice.pdf", healthy_fetch, timeout_seconds=1.0)
            self.assertEqual(ok_res, "ok-data")
            self.assertIsNone(ok_err)

        asyncio.run(run())

    def test_captcha_block_queues_domain_and_isolates(self) -> None:
        reg = ResilienceRegistry(failure_threshold=3, cooldown_seconds=60.0)
        self.assertTrue(reg.is_block_or_captcha(403, "Please verify you are human - reCAPTCHA"))
        rec = reg.enqueue_block("https://portal.example.gov.in/login", "CAPTCHA_DETECTED", http_status=403)
        self.assertEqual(rec.resolution, "pending")
        self.assertFalse(reg.can_request("portal.example.gov.in")[0])

        # User resolves CAPTCHA in mini-browser -> domain transitions to HALF_OPEN
        reg.resolve_domain("portal.example.gov.in")
        self.assertTrue(reg.can_request("portal.example.gov.in")[0])

        # Or user skips domain
        reg.enqueue_block("https://skipme.example.org/data", "WAF_BLOCK", http_status=403)
        reg.skip_domain("skipme.example.org")
        allowed, reason = reg.can_request("skipme.example.org")
        self.assertFalse(allowed)
        self.assertEqual(reason, "DOMAIN_SKIPPED_BY_USER")


if __name__ == "__main__":
    unittest.main()
