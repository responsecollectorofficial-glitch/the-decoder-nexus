import tempfile
import unittest
from pathlib import Path

from nexus_worker.models import CaseBrief, EvidenceTier, XRayReceipt
from nexus_worker.supabase_sanitizer import (
    FORBIDDEN_KEYS,
    assert_no_forbidden_fields,
    build_final_board_payload,
)
from nexus_worker.vault import LocalVault


class SupabaseSanitizerTests(unittest.TestCase):
    def test_sanitizer_excludes_raw_crawl_logs_and_filtered_items(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            vault = LocalVault(Path(tmp) / "v.sqlite")
            try:
                vault.upsert_case(CaseBrief(case_id="c-san", title="Sanitizer Test"))
                vault.enqueue_urls(
                    "c-san",
                    [("https://secret-internal.gov.in/crawl-seed", "https://secret-internal.gov.in/crawl-seed", "secret-internal.gov.in", "TRACK_A_AUDIT", 0, "B")],
                )

                vault.save_receipt(
                    XRayReceipt(
                        receipt_id="r-t1",
                        case_id="c-san",
                        url="https://audit.gov.in/report.pdf",
                        domain="audit.gov.in",
                        sha256="a" * 64,
                        tier=EvidenceTier.TIER_1_PRIMARY,
                        metadata={"Title": "Primary Audit Report"},
                        embedded_links=["https://hidden-outbound.example.com/private"],
                    )
                )
                vault.save_receipt(
                    XRayReceipt(
                        receipt_id="r-filt",
                        case_id="c-san",
                        url="https://noise.example.com/discarded.pdf",
                        domain="noise.example.com",
                        sha256="b" * 64,
                        tier=EvidenceTier.FILTERED_REVIEWED,
                        filter_reason="NO_MATCH",
                    )
                )

                payload = build_final_board_payload(vault, "c-san")
                dumped = payload.model_dump()

                # Verify NO forbidden keys anywhere in serialized payload
                assert_no_forbidden_fields(dumped)
                for key in FORBIDDEN_KEYS:
                    self.assertNotIn(key, dumped)

                # Verify ONLY Tier-1/Tier-2 citations are included (filtered item excluded!)
                urls = [c["url"] for c in dumped["graded_evidence_index"]]
                self.assertEqual(urls, ["https://audit.gov.in/report.pdf"])
                self.assertNotIn("https://noise.example.com/discarded.pdf", urls)
                self.assertNotIn("https://secret-internal.gov.in/crawl-seed", str(dumped))
                self.assertNotIn("https://hidden-outbound.example.com/private", str(dumped))
            finally:
                vault.close()

    def test_sanitizer_rejects_injected_forbidden_field(self) -> None:
        with self.assertRaises(ValueError):
            assert_no_forbidden_fields({"executive_summary": "ok", "crawl_frontier": ["http://x"]})


if __name__ == "__main__":
    unittest.main()
