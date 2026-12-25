import tempfile
import unittest
from pathlib import Path

from nexus_worker.models import CaseBrief, EvidenceTier, FollowOnJob
from nexus_worker.pdf_forensics import build_minimal_pdf_bytes, scan_pdf_bytes_and_evict
from nexus_worker.portability import export_dnx_package, verify_dnx_package
from nexus_worker.vault import LocalVault


class XRayAndFollowOnTests(unittest.TestCase):
    def test_filtered_xray_receipt_persisted_and_follow_on_queued(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            db = Path(tmp) / "vault.sqlite"
            vault = LocalVault(db)
            try:
                self.assertEqual(vault.journal_mode().lower(), "wal")
                vault.upsert_case(
                    CaseBrief(
                        case_id="case-xray",
                        title="Procurement Test Case",
                        target_entities=["Alpha Corp"],
                        keywords=["tender"],
                    )
                )

                # Filtered receipt (still MUST be persisted with reason!)
                raw = bytearray(build_minimal_pdf_bytes("Holiday list for regional office."))
                filtered_receipt = scan_pdf_bytes_and_evict(
                    receipt_id="r-filtered",
                    case_id="case-xray",
                    url="https://dept.gov.in/holidays.pdf",
                    pdf_bytes=raw,
                    keywords=["tender"],
                    target_entities=["Alpha Corp"],
                    track="TRACK_A_AUDIT",
                    enable_ocr=False,
                )
                vault.save_receipt(filtered_receipt)

                stored = vault.get_receipt("r-filtered")
                self.assertIsNotNone(stored)
                self.assertEqual(stored.tier, EvidenceTier.FILTERED_REVIEWED)
                self.assertEqual(stored.filter_reason, "NO_TARGET_ENTITY_OR_KEYWORD_MATCH")

                # Follow-On re-fetch job flow
                job = FollowOnJob(
                    job_id="job-1",
                    case_id="case-xray",
                    trigger_type="receipt_refetch",
                    target_value="r-filtered",
                    status="queued",
                    notes="Manual re-inspect with Hindi OCR",
                )
                vault.save_follow_on_job(job)
                jobs = vault.list_follow_on_jobs("case-xray")
                self.assertEqual(len(jobs), 1)
                self.assertEqual(jobs[0].target_value, "r-filtered")

                # Portable .dnx export & SHA-256 verification
                dnx_path = Path(tmp) / "procurement-case.dnx"
                export_info = export_dnx_package(vault, "case-xray", dnx_path)
                self.assertTrue(Path(str(export_info["path"])).is_file())
                verify_res = verify_dnx_package(dnx_path)
                self.assertTrue(verify_res["ok"])
            finally:
                vault.close()


if __name__ == "__main__":
    unittest.main()
