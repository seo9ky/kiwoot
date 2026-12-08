"""SEC 공시 받기 시험. SEC를 부르지 않고 가짜 응답으로만 해요. 회사·티커·번호는 지어낸 것이에요."""
import datetime as dt
import json
import os
import unittest
from unittest import mock

from report.disclosure import sec
from report.disclosure.net import Throttle, html_to_text

AGENT = "test-agent placeholder"
STOCKS = [
    {"id": "U9001", "market": "해외", "name": "시험테크", "kiwoom_code": "TSTA", "sector_id": "N01"},
    {"id": "U9002", "market": "해외", "name": "시험테크 B주", "kiwoom_code": "TSTB", "sector_id": "N01"},
    {"id": "U9003", "market": "해외", "name": "표에 없는 회사", "kiwoom_code": "NOPE", "sector_id": "N02"},
    {"id": "K9001", "market": "국내", "name": "시험전자", "kiwoom_code": "900010", "sector_id": "N01"},
]
CIK = "0000999001"


def recent(*rows):
    keys = ["accessionNumber", "filingDate", "acceptanceDateTime", "form", "items", "primaryDocument"]
    return {k: [r[i] for r in rows] for i, k in enumerate(keys)}


RECENT = recent(
    ("0000999001-26-000010", "2026-03-03", "2026-03-02T21:05:00.000Z", "8-K", "2.02,9.01", "a.htm"),
    ("0000999001-26-000011", "2026-03-04", "2026-03-04T13:00:00.000Z", "8-K", "5.02", "b.htm"),
    ("0000999001-26-000012", "2026-03-05", "2026-03-05T13:00:00.000Z", "4", "", "c.xml"),
    ("0000999001-25-000001", "2025-01-10", "2025-01-10T13:00:00.000Z", "8-K", "8.01", "old.htm"),
)
OLD = recent(("0000999001-26-000002", "2026-03-01", "2026-03-01T12:00:00.000Z", "8-K/A", "1.01", "d.htm"))


class FakeSec:
    def __init__(self, status=200):
        self.status, self.calls = status, []

    def __call__(self, url, headers):
        self.calls.append((url, headers))
        if self.status != 200:
            return self.status, b""
        if url == sec.TICKERS_URL:
            body = {"0": {"cik_str": 999001, "ticker": "TSTA", "title": "TEST CO"},
                    "1": {"cik_str": 999001, "ticker": "TSTB", "title": "TEST CO"}}
        elif url.endswith(f"CIK{CIK}.json"):
            body = {"filings": {"recent": RECENT, "files": [
                {"name": "CIK0000999001-submissions-001.json", "filingFrom": "2026-01-01", "filingTo": "2026-03-01"},
                {"name": "CIK0000999001-submissions-002.json", "filingFrom": "2020-01-01", "filingTo": "2020-12-31"},
            ]}}
        elif url.endswith("submissions-001.json"):
            body = OLD
        elif url.endswith(".htm"):
            return 200, ("<html><head><title>x</title><style>p{}</style></head><body><ix:header>숨은 값</ix:header>"
                         "<p>Placeholder filing text.</p><table><tr><td>Revenue</td><td>100</td></tr></table></body></html>").encode()
        else:
            return 404, b""
        return 200, json.dumps(body).encode()


def quiet():
    return Throttle(0, sleep=lambda s: None)


class AgentTest(unittest.TestCase):
    def test_missing_agent_stops_with_hint(self):
        with mock.patch.dict(os.environ, {}, clear=True):
            with self.assertRaises(SystemExit) as ctx:
                sec.user_agent()
        self.assertIn("SEC_USER_AGENT", str(ctx.exception.code))

    def test_agent_from_env_only(self):
        with mock.patch.dict(os.environ, {"SEC_USER_AGENT": f" {AGENT} "}, clear=True):
            self.assertEqual(sec.user_agent(), AGENT)


class TickerTest(unittest.TestCase):
    def test_both_shapes(self):
        self.assertEqual(sec.ticker_to_cik(AGENT, FakeSec(), quiet()), {"TSTA": CIK, "TSTB": CIK})
        body = json.dumps({"fields": ["cik", "name", "ticker", "exchange"], "data": [[999001, "TEST CO", "tst.a", "NYSE"]]}).encode()
        got = sec.ticker_to_cik(AGENT, lambda url, headers: (200, body), quiet())
        self.assertEqual(got, {"TST-A": CIK})

    def test_agent_header_sent(self):
        fake = FakeSec()
        sec.ticker_to_cik(AGENT, fake, quiet())
        self.assertEqual(fake.calls[0][1]["User-Agent"], AGENT)

    def test_blocked(self):
        with self.assertRaises(RuntimeError) as ctx:
            sec.ticker_to_cik(AGENT, FakeSec(status=403), quiet())
        self.assertIn("막았어요", str(ctx.exception))


class FilingsTest(unittest.TestCase):
    def test_range_and_history_files(self):
        fake = FakeSec()
        got = list(sec.filings(CIK, dt.date(2026, 3, 1), dt.date(2026, 3, 31), AGENT, fake, quiet()))
        self.assertEqual([g["accessionNumber"][-2:] for g in got], ["10", "11", "12", "02"])
        urls = [u for u, _ in fake.calls]
        self.assertTrue(any(u.endswith("submissions-001.json") for u in urls))
        self.assertFalse(any(u.endswith("submissions-002.json") for u in urls))  # 기간 밖 파일은 받지 않아요


class ToRowTest(unittest.TestCase):
    def test_row(self):
        filing = {"accessionNumber": "0000999001-26-000010", "acceptanceDateTime": "2026-03-02T21:05:00.000Z",
                  "form": "8-K", "items": "2.02,9.01", "primaryDocument": "a.htm"}
        row, why = sec.to_row(filing, STOCKS[0], CIK)
        self.assertEqual(why, "실적 및 재무상태")
        self.assertEqual(row, {
            "source": "sec", "source_ref": "0000999001-26-000010", "stock_id": "U9001",
            "disclosed_at": "2026-03-02T21:05:00Z", "time_precision": "time",
            "kind": "실적 및 재무상태", "title": "8-K · 실적 및 재무상태",
            "url": "https://www.sec.gov/Archives/edgar/data/999001/000099900126000010/a.htm", "is_correction": False,
        })

    def test_correction_and_drops(self):
        base = {"accessionNumber": "x-1", "acceptanceDateTime": "2026-03-02T21:05:00.000Z", "primaryDocument": "a.htm"}
        row, _ = sec.to_row(dict(base, form="8-K/A", items="1.01"), STOCKS[0], CIK)
        self.assertTrue(row["is_correction"])
        self.assertEqual(sec.to_row(dict(base, form="8-K", items="5.02"), STOCKS[0], CIK), (None, "범위 밖 서류·항목"))
        self.assertEqual(sec.to_row(dict(base, form="8-K", items="8.01", primaryDocument=""), STOCKS[0], CIK), (None, "문서 없음"))
        self.assertEqual(sec.to_row(dict(base, form="8-K", items="8.01", acceptanceDateTime="모름"), STOCKS[0], CIK), (None, "시각 모양"))

    def test_accepted_at_reads_naive_as_utc(self):
        self.assertTrue(sec.ACCEPTANCE_IS_UTC)
        self.assertEqual(sec.accepted_at(dt.datetime(2026, 3, 2, 21, 5)), "2026-03-02T21:05:00Z")
        self.assertEqual(sec.accepted_at("2026-03-02T16:05:00-05:00"), "2026-03-02T21:05:00Z")


class CollectTest(unittest.TestCase):
    def test_collect(self):
        rows, tally = sec.collect(dt.date(2026, 3, 1), dt.date(2026, 3, 31), AGENT, STOCKS, FakeSec(), quiet())
        self.assertEqual([(r["source_ref"][-2:], r["stock_id"]) for r in rows], [("02", "U9001"), ("10", "U9001")])
        self.assertEqual(tally[("뺌", "CIK 없는 종목")], 1)            # 표에 없는 티커
        self.assertEqual(tally[("뺌", "같은 회사의 다른 종목")], 2)      # B주는 같은 공시 번호
        self.assertEqual(tally[("뺌", "범위 밖 서류·항목")], 4)


class DocumentTest(unittest.TestCase):
    def test_text(self):
        text = sec.document_text("https://www.sec.gov/Archives/edgar/data/999001/x/a.htm", AGENT, FakeSec(), quiet())
        self.assertIn("Placeholder filing text.", text)
        self.assertIn("Revenue", text)
        self.assertNotIn("숨은 값", text)
        self.assertNotIn("p{}", text)

    def test_only_sec_host(self):
        with self.assertRaises(ValueError):
            sec.document_text("https://example.com/a.htm", AGENT, FakeSec(), quiet())


class NetTest(unittest.TestCase):
    def test_throttle_waits(self):
        slept, now = [], [0.0]
        t = Throttle(0.25, sleep=lambda s: (slept.append(s), now.__setitem__(0, now[0] + s)), clock=lambda: now[0])
        t.wait()
        t.wait()
        self.assertEqual(slept, [0.25])

    def test_html_to_text_keeps_words(self):
        self.assertEqual(html_to_text("<div>가&amp;나</div><br><p> 다  라 </p>"), "가&나\n다 라")


if __name__ == "__main__":
    unittest.main()
