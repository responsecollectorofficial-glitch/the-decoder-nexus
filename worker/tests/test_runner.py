from __future__ import annotations

import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from nexus_worker.models import CaseBrief, ScopeMode
from nexus_worker.runner import run_case_discovery
from nexus_worker.vault import LocalVault


class RunnerTests(unittest.TestCase):
    def test_runner_persists_receipts_and_handles_search_errors(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            vault = LocalVault(Path(tmp) / "test.sqlite")
            brief = CaseBrief(
                case_id="case-runner-01",
                title="Audit Runner Fixture",
                target_entities=["Alpha Infra"],
                keywords=["tender", "sanction"],
                scope_mode=ScopeMode.COMPLETE_WEB,
            )
            fake_results = [
                {
                    "url": "https://example.gov.in/tender-notice",
                    "title": "Alpha Infra Tender Notice",
                    "snippet": "Alpha Infra awarded tender sanction",
                }
            ]
            with patch(
                "nexus_worker.runner._search_open_web",
                return_value=(fake_results, "bing_rss", None),
            ):
                with patch("nexus_worker.runner.httpx.Client") as mock_client_cls:
                    mock_resp = mock_client_cls.return_value.__enter__.return_value.stream.return_value.__enter__.return_value
                    mock_resp.status_code = 200
                    mock_resp.headers = {"Content-Type": "text/html"}
                    mock_resp.iter_bytes.return_value = [
                        b"<html><title>Alpha Infra Tender</title><body>Alpha Infra received tender sanction on 2026-01-12.</body></html>"
                    ]
                    res = run_case_discovery(vault, brief, max_queries=1, max_urls_to_fetch=2)

            self.assertTrue(res["ok"])
            self.assertEqual(res["fetch_errors"], [])
            self.assertEqual(res["urls_discovered"], 1)
            self.assertEqual(res["receipts_saved"], 1)
            self.assertGreaterEqual(res["stats"]["entities"], 1)
            receipts = vault.list_receipts("case-runner-01")
            self.assertEqual(len(receipts), 1)
            self.assertEqual(receipts[0].tier.value, "TIER_1_PRIMARY")
            vault.close()


if __name__ == "__main__":
    unittest.main()
