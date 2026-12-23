import tempfile
import unittest
from pathlib import Path

from nexus_worker.models import EvidenceTier
from nexus_worker.pdf_forensics import (
    build_minimal_pdf_bytes,
    detect_metadata_anomalies,
    scan_pdf_bytes_and_evict,
)


class RamStreamEvictTests(unittest.TestCase):
    def test_non_pinned_pdf_leaves_zero_binary_on_disk(self) -> None:
        pdf_bytes = bytearray(build_minimal_pdf_bytes("General routine circular about office stationery."))
        with tempfile.TemporaryDirectory() as tmp:
            pin_dir = Path(tmp) / "pinned"
            receipt = scan_pdf_bytes_and_evict(
                receipt_id="rcpt-evict-1",
                case_id="case-1",
                url="https://example.org/routine-circular.pdf",
                pdf_bytes=pdf_bytes,
                keywords=["tender", "sanction"],
                target_entities=["Acme Infra"],
                track="TRACK_B_WEB",
                enable_ocr=False,
                pin_dir=pin_dir,
                force_pin=False,
            )
            self.assertEqual(receipt.tier, EvidenceTier.FILTERED_REVIEWED)
            self.assertTrue(receipt.raw_bytes_evicted)
            self.assertIsNone(receipt.pinned_local_path)
            self.assertEqual(len(receipt.sha256), 64)
            # Bytearray buffer must be evicted/cleared in RAM
            self.assertEqual(len(pdf_bytes), 0)
            # Zero PDF files written to disk
            self.assertFalse(pin_dir.exists())

    def test_tier1_or_force_pin_persists_pdf(self) -> None:
        pdf_bytes = bytearray(
            build_minimal_pdf_bytes("Sanction order awarded tender NIT/2026/009 to Acme Infra Ltd for Rs 45 crore.")
        )
        with tempfile.TemporaryDirectory() as tmp:
            pin_dir = Path(tmp) / "pinned"
            receipt = scan_pdf_bytes_and_evict(
                receipt_id="rcpt-pin-1",
                case_id="case-1",
                url="https://works.maharashtra.gov.in/order-009.pdf",
                pdf_bytes=pdf_bytes,
                keywords=["tender", "sanction"],
                target_entities=["Acme Infra"],
                track="TRACK_A_AUDIT",
                enable_ocr=False,
                pin_dir=pin_dir,
            )
            self.assertEqual(receipt.tier, EvidenceTier.TIER_1_PRIMARY)
            self.assertFalse(receipt.raw_bytes_evicted)
            self.assertIsNotNone(receipt.pinned_local_path)
            self.assertTrue(Path(receipt.pinned_local_path or "").is_file())

    def test_metadata_anomaly_detection(self) -> None:
        anomalies = detect_metadata_anomalies(
            {
                "CreationDate": "D:20260501120000",
                "ModDate": "D:20260401120000",
                "Producer": "iLovePDF Online",
            }
        )
        codes = {a.code for a in anomalies}
        self.assertIn("MOD_BEFORE_CREATION", codes)
        self.assertIn("POST_PROCESSED_EDITOR_TRACE", codes)


if __name__ == "__main__":
    unittest.main()
