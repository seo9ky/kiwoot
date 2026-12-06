"""Supabase 주소 다듬기 시험. 주소는 지어낸 값이에요."""
import unittest

from report.common import rest_base

WANT = "https://example.supabase.co/rest/v1"


class RestBaseTest(unittest.TestCase):
    def test_shapes(self):
        for url in ["https://example.supabase.co", "https://example.supabase.co/",
                    "https://example.supabase.co/rest/v1", "https://example.supabase.co/rest/v1/",
                    "  https://example.supabase.co  "]:
            self.assertEqual(rest_base(url), WANT, url)

    def test_bad(self):
        with self.assertRaises(ValueError):
            rest_base("example.supabase.co")
        with self.assertRaises(ValueError):
            rest_base("https://supabase.com/dashboard/project/example")


if __name__ == "__main__":
    unittest.main()
