import unittest
from unittest.mock import MagicMock, patch

from nexus_worker.pro_auth import verify_pro_access_key


class ProAccessKeyTests(unittest.TestCase):
    def test_rejects_short_key_locally(self) -> None:
        res = verify_pro_access_key("abc")
        self.assertFalse(res["ok"])
        self.assertEqual(res["status"], "invalid")

    def test_unconfigured_supabase_fails_closed(self) -> None:
        res = verify_pro_access_key("DNX-PRO-1234-5678-ABCD", supabase_url="", supabase_anon_key="")
        self.assertFalse(res["ok"])
        self.assertEqual(res["status"], "unconfigured")

    @patch("nexus_worker.pro_auth.httpx.post")
    def test_active_revoked_and_deleted_responses(self, mock_post: MagicMock) -> None:
        active_resp = MagicMock(status_code=200)
        active_resp.json.return_value = {"ok": True, "status": "active", "label": "Desk 01", "key_preview": "DNX-PRO-••••-ABCD"}
        mock_post.return_value = active_resp
        ok = verify_pro_access_key("DNX-PRO-1234-5678-ABCD", "https://example.supabase.co", "anon-key")
        self.assertTrue(ok["ok"])
        self.assertEqual(ok["status"], "active")

        revoked_resp = MagicMock(status_code=200)
        revoked_resp.json.return_value = {"ok": False, "status": "revoked"}
        mock_post.return_value = revoked_resp
        rev = verify_pro_access_key("DNX-PRO-1234-5678-ABCD", "https://example.supabase.co", "anon-key")
        self.assertFalse(rev["ok"])
        self.assertEqual(rev["status"], "revoked")

        deleted_resp = MagicMock(status_code=200)
        deleted_resp.json.return_value = {"ok": False, "status": "invalid"}
        mock_post.return_value = deleted_resp
        inv = verify_pro_access_key("DNX-PRO-1234-5678-ABCD", "https://example.supabase.co", "anon-key")
        self.assertFalse(inv["ok"])
        self.assertEqual(inv["status"], "invalid")


if __name__ == "__main__":
    unittest.main()
