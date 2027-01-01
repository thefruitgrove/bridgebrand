import unittest
from unittest.mock import patch
from collectors import collect_dart as dart

class DartResilience(unittest.TestCase):
    def test_no_data_is_valid(self):
        with patch.object(dart, "_get", return_value={"status":"013"}):
            self.assertEqual(dart.fetch_filings("12345678","20261225","20261231"), [])

    def test_api_failure_is_not_empty_evidence(self):
        for status in ("ERR","020","010","999"):
            with self.subTest(status=status), patch.object(dart, "_get", return_value={"status":status}):
                with self.assertRaises(dart.DartCollectionError):
                    dart.fetch_filings("12345678","20261225","20261231")

    def test_partial_page_failure_is_not_success(self):
        with patch.object(dart,"_get",side_effect=[{"status":"000","list":[{"rcept_no":"one"}],"total_page":2},{"status":"013"}]), patch.object(dart.time,"sleep"):
            with self.assertRaises(dart.DartCollectionError):
                dart.fetch_filings("12345678","20261225","20261231")

    def test_complete_pages(self):
        with patch.object(dart,"_get",side_effect=[{"status":"000","list":[1],"total_page":2},{"status":"000","list":[2],"total_page":2}]), patch.object(dart.time,"sleep"):
            self.assertEqual(dart.fetch_filings("12345678","20261225","20261231"),[1,2])

    def test_timeout_retries_bounded_and_redacted(self):
        with patch.object(dart,"DART_KEY","test-key"), patch.object(dart.urllib.request,"urlopen",side_effect=TimeoutError("secret-url")) as request, patch.object(dart.time,"sleep"):
            with self.assertRaisesRegex(dart.DartCollectionError,"after 3 attempts: TimeoutError") as exc:
                dart._get({})
            self.assertNotIn("secret-url",str(exc.exception))
            self.assertEqual(request.call_count,3)

    def test_expired_deadline_no_request(self):
        with patch.object(dart,"DART_KEY","test-key"), patch.object(dart.urllib.request,"urlopen") as request:
            with self.assertRaisesRegex(dart.DartCollectionError,"deadline"):
                dart._get({},deadline=dart.time.monotonic()-1)
            request.assert_not_called()

if __name__ == "__main__":
    unittest.main()
