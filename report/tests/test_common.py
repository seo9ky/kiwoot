"""Supabase 주소 다듬기 시험. 주소는 지어낸 값이에요."""
import unittest

import os
import tempfile
from pathlib import Path

from report.common import Rest, load_root_env, rest_base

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


class DeleteGuardTest(unittest.TestCase):
    def test_needs_eq_or_in(self):
        calls = []
        rest = Rest("https://db.supabase.co", "KEY", lambda m, u, h, d: (calls.append((m, u)) or (204, None)))
        for bad in ({}, {"id": "gt.0"}, {"id": "not.is.null"}):
            with self.assertRaises(ValueError):
                rest.delete("nest_similar", bad)
        rest.delete("nest_similar", {"nest_id": "eq.7"})
        self.assertEqual(calls, [("DELETE", "https://db.supabase.co/rest/v1/nest_similar?nest_id=eq.7")])


class RpcTest(unittest.TestCase):
    def test_call_and_error(self):
        calls = []

        def send(m, u, h, d):
            calls.append((m, u, d))
            return (200, {"ok": True, "nest_id": 5}) if "open_nest" in u else (404, {"code": "PGRST202"})

        rest = Rest("https://db.supabase.co", "KEY", send)
        self.assertEqual(rest.rpc("open_nest", {"p_statement_id": 3}), {"ok": True, "nest_id": 5})
        self.assertEqual(calls[0][:2], ("POST", "https://db.supabase.co/rest/v1/rpc/open_nest"))
        with self.assertRaises(RuntimeError):
            rest.rpc("nope", {})


class EnvFileTest(unittest.TestCase):
    def test_comments_quotes_and_existing(self):
        path = Path(tempfile.mkdtemp()) / ".env"
        path.write_text("# 줄 주석\nZZ_T1=abc # 설명\nZZ_T2='q'\nZZ_T3=\nZZ_T4=new\n", encoding="utf-8")
        os.environ["ZZ_T4"] = "old"
        try:
            load_root_env(path)
            self.assertEqual((os.environ["ZZ_T1"], os.environ["ZZ_T2"]), ("abc", "q"))
            self.assertNotIn("ZZ_T3", os.environ)       # 빈 값은 넣지 않아요
            self.assertEqual(os.environ["ZZ_T4"], "old")  # 이미 있는 값이 먼저
        finally:
            for k in ("ZZ_T1", "ZZ_T2", "ZZ_T3", "ZZ_T4"):
                os.environ.pop(k, None)


if __name__ == "__main__":
    unittest.main()
