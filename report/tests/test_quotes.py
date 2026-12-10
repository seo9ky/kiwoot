"""현재가 중계 시험. 키움 · DB를 부르지 않고 가짜 응답으로만 해요. 값과 종목은 지어낸 것이에요."""
import json
import tempfile
import unittest
from pathlib import Path

from report.kiwoom.client import Kiwoom, Reply
from report.kiwoom.quotes import ShapeError, demo_stock_ids, quote, run_once, signed, targets


def client(answers):
    """종목코드마다 정해 둔 응답을 돌려주는 가짜 키움."""
    def send(url, headers, data):
        if url.endswith("/oauth2/token"):
            return Reply(200, {"token": "TKN", "return_code": 0}, {})
        assert url.endswith("/api/dostk/stkinfo") and headers["api-id"] == "ka10001"
        code = json.loads(data)["stk_cd"]
        return Reply(200, {**answers[code], "return_code": 0}, {})
    return Kiwoom("APP", "SECRET", transport=send, sleep=lambda s: None)


class FakeRest:
    def __init__(self):
        self.calls = []

    def upsert(self, table, rows, on_conflict=None):
        self.calls.append((table, list(rows), on_conflict))


STOCKS = [
    {"id": "K9001", "market": "국내", "name": "가나전자", "kiwoom_code": "000001", "sector_id": "N01"},
    {"id": "K9001", "market": "국내", "name": "가나전자", "kiwoom_code": "000001", "sector_id": "N02"},
    {"id": "K9002", "market": "국내", "name": "다라화학", "kiwoom_code": "000002", "sector_id": "N03"},
    {"id": "U9001", "market": "해외", "name": "에이비", "kiwoom_code": "AB", "sector_id": "N01"},
]


class QuoteTest(unittest.TestCase):
    def test_signed(self):
        self.assertEqual(signed("-1.25"), -1.25)
        self.assertEqual(signed("+0.40"), 0.4)
        self.assertEqual(signed("0.00"), 0.0)
        self.assertIsNone(signed(""))

    def test_quote_strips_price_sign_keeps_rate_sign(self):
        k = client({"000001": {"cur_prc": "-12,300", "flu_rt": "-1.60"}})
        self.assertEqual(quote(k, "000001"), {"price": 12300.0, "change_pct": -1.6})

    def test_empty_price_is_none(self):
        k = client({"000001": {"cur_prc": "", "flu_rt": "0"}})
        self.assertIsNone(quote(k, "000001"))

    def test_missing_rate_is_none(self):
        k = client({"000001": {"cur_prc": "+500"}})
        self.assertEqual(quote(k, "000001"), {"price": 500.0, "change_pct": None})

    def test_missing_price_field_stops(self):
        k = client({"000001": {"price": "1", "flu_rt": "0"}})
        with self.assertRaises(ShapeError) as e:
            quote(k, "000001")
        self.assertIn("'price': 'str'", str(e.exception))


class TargetTest(unittest.TestCase):
    def test_demo_ids_in_order_without_repeat(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "demo.ts"
            p.write_text('a { stockId: "K9002" } b { stockId: "U9001" } c {stockId:"K9001"} d { stockId: "K9002" }', encoding="utf-8")
            self.assertEqual(demo_stock_ids(p), ["K9002", "K9001"])

    def test_targets_domestic_once(self):
        rows = targets(["K9002", "K9001", "U9001", "K0000"], STOCKS)
        self.assertEqual([r["id"] for r in rows], ["K9002", "K9001"])

    def test_real_demo_file_ids_are_in_reference(self):
        from report.kiwoom.load_daily import read_stocks
        ids = demo_stock_ids()
        self.assertGreaterEqual(len(ids), 10)
        self.assertEqual(len(targets(ids, read_stocks())), len(ids))


class RunOnceTest(unittest.TestCase):
    def test_upserts_good_rows_and_counts_failures(self):
        k = client({
            "000001": {"cur_prc": "+1,000", "flu_rt": "+2.00"},
            "000002": {"cur_prc": "0", "flu_rt": "0"},
        })
        rest = FakeRest()
        failed = run_once(k, rest, targets(["K9001", "K9002"], STOCKS), verbose=False)
        self.assertEqual(failed, 1)
        table, rows, key = rest.calls[0]
        self.assertEqual((table, key), ("live_quotes", "stock_id"))
        self.assertEqual(len(rows), 1)
        self.assertEqual({k: rows[0][k] for k in ("stock_id", "price", "change_pct")}, {"stock_id": "K9001", "price": 1000.0, "change_pct": 2.0})
        self.assertIn("quoted_at", rows[0])

    def test_dry_run_writes_nothing(self):
        k = client({"000001": {"cur_prc": "1000", "flu_rt": "0"}})
        self.assertEqual(run_once(k, None, targets(["K9001"], STOCKS), verbose=False), 0)


if __name__ == "__main__":
    unittest.main()
