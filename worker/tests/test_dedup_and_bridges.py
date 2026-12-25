import unittest

from nexus_worker.intelligence import (
    cluster_syndicated_texts,
    compare_claim_vs_record,
    detect_sequence_anomalies,
    diff_amendment_clauses,
    find_bridge_paths,
)
from nexus_worker.models import EntityEdge, EvidenceTier


class DedupAndBridgeTests(unittest.TestCase):
    def test_syndicate_deduplication_groups_mirrored_releases(self) -> None:
        base = "State infrastructure board approved road package worth Rs 120 crore on Monday following committee review."
        mirror = "State infrastructure board approved road package worth Rs 120 crore on Monday following committee review. - PTI"
        distinct = "Municipal audit report flagged missing utilization certificates in Ward 14 drainage project."

        clusters = cluster_syndicated_texts(
            [("doc-1", base), ("doc-2", mirror), ("doc-3", distinct)]
        )
        self.assertEqual(clusters["doc-1"], clusters["doc-2"])
        self.assertNotEqual(clusters["doc-1"], clusters["doc-3"])

    def test_bridge_detector_finds_2hop_and_3hop_paths(self) -> None:
        edges = [
            EntityEdge(edge_id="e1", case_id="c1", source_id="target_a", target_id="trust_x", relation="trustee", receipt_id="r1", tier=EvidenceTier.TIER_1_PRIMARY),
            EntityEdge(edge_id="e2", case_id="c1", source_id="trust_x", target_id="target_b", relation="funded", receipt_id="r2", tier=EvidenceTier.TIER_2_CORROBORATED),
        ]
        paths = find_bridge_paths(edges, "target_a", "target_b", max_hops=3)
        self.assertEqual(len(paths), 1)
        self.assertEqual(paths[0].nodes, ["target_a", "trust_x", "target_b"])
        self.assertEqual(paths[0].hops, 2)

    def test_contradiction_amendment_and_sequence_anomaly(self) -> None:
        flags = compare_claim_vs_record(
            "c1",
            "Official statement said total payout was Rs 12 crore.",
            "Audit ledger records disbursement of Rs 48 crore.",
        )
        self.assertEqual(len(flags), 1)
        self.assertEqual(flags[0].kind, "numeric")

        diff = diff_amendment_clauses(
            "Eligibility: 5 years prior highway experience",
            "Eligibility: 2 years prior highway experience",
        )
        self.assertTrue(diff["has_material_delta"])

        seq = detect_sequence_anomalies("c1", "2026-03-01", "2026-03-10")
        self.assertEqual(len(seq), 1)
        self.assertEqual(seq[0].kind, "sequence_anomaly")


if __name__ == "__main__":
    unittest.main()
