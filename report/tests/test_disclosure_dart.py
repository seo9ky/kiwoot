"""DART 공시 받기 시험. DART를 부르지 않고 가짜 응답으로만 해요. 회사·종목·번호는 지어낸 것이에요."""
import datetime as dt
import io
import json
import unittest
import urllib.parse
import zipfile

from report.disclosure import dart

KEY = "test-key-not-real"
STOCKS = [
    {"id": "K9001", "market": "국내", "name": "시험전자", "kiwoom_code": "900010", "sector_id": "N01"},
    {"id": "U9001", "market": "해외", "name": "시험테크", "kiwoom_code": "TEST", "sector_id": "N01"},
]
BY_CODE = dart.domestic_by_code(STOCKS)


def item(**over):
    base = {"corp_name": "시험전자", "stock_code": "900010", "report_nm": "단일판매ㆍ공급계약체결",
            "rcept_no": "20260302000111", "rcept_dt": "20260302"}
    base.update(over)
    return base


class FakeDart:
    """list.json은 (corp_cls, page_no)마다 정해 둔 답을, document.xml은 zip을 돌려줘요."""

    def __init__(self, pages=None, document=None, status=200):
        self.pages, self.document, self.status, self.calls = pages or {}, document, status, []

    def __call__(self, url, headers):
        parts = urllib.parse.urlsplit(url)
        q = dict(urllib.parse.parse_qsl(parts.query))
        self.calls.append((parts.path, q))
        if self.status != 200:
            return self.status, b""
        if parts.path.endswith("document.xml"):
            return 200, self.document
        data = self.pages.get((q["corp_cls"], int(q["page_no"])), {"status": "013", "message": "없음"})
        return 200, json.dumps(data, ensure_ascii=False).encode("utf-8")


def zipped(files):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as z:
        for name, raw in files.items():
            z.writestr(name, raw)
    return buffer.getvalue()


class PeriodTest(unittest.TestCase):
    def test_split(self):
        parts = dart.split_period(dt.date(2026, 1, 1), dt.date(2026, 6, 30))
        self.assertEqual(parts[0], (dt.date(2026, 1, 1), dt.date(2026, 3, 31)))
        self.assertEqual(parts[-1][1], dt.date(2026, 6, 30))
        for (a, b), (c, _) in zip(parts, parts[1:]):
            self.assertEqual(c, b + dt.timedelta(days=1))
        self.assertTrue(all((b - a).days < dart.MAX_SPAN_DAYS for a, b in parts))

    def test_one_day_and_bad_order(self):
        self.assertEqual(dart.split_period(dt.date(2026, 3, 2), dt.date(2026, 3, 2)), [(dt.date(2026, 3, 2),) * 2])
        with self.assertRaises(ValueError):
            dart.split_period(dt.date(2026, 3, 2), dt.date(2026, 3, 1))


class ListTest(unittest.TestCase):
    def test_pages_and_markets(self):
        fake = FakeDart({
            ("Y", 1): {"status": "000", "total_page": 2, "list": [item(rcept_no="1")]},
            ("Y", 2): {"status": "000", "total_page": 2, "list": [item(rcept_no="2")]},
            ("K", 1): {"status": "000", "total_page": 1, "list": [item(rcept_no="3")]},
        })
        got = list(dart.list_filings(dt.date(2026, 3, 1), dt.date(2026, 3, 5), KEY, fake, sleep=lambda s: None))
        self.assertEqual([g["rcept_no"] for g in got], ["1", "2", "3"])
        self.assertEqual([(q["corp_cls"], q["page_no"]) for _, q in fake.calls], [("Y", "1"), ("Y", "2"), ("K", "1")])
        self.assertEqual(fake.calls[0][1]["bgn_de"], "20260301")
        self.assertEqual(fake.calls[0][1]["crtfc_key"], KEY)

    def test_empty_is_not_error(self):
        fake = FakeDart()
        self.assertEqual(list(dart.list_filings(dt.date(2026, 3, 1), dt.date(2026, 3, 1), KEY, fake, sleep=lambda s: None)), [])

    def test_errors_do_not_show_key_or_url(self):
        for fake in (FakeDart(status=500), FakeDart({("Y", 1): {"status": "020", "message": "한도"}})):
            with self.assertRaises(RuntimeError) as ctx:
                list(dart.list_filings(dt.date(2026, 3, 1), dt.date(2026, 3, 1), KEY, fake, sleep=lambda s: None))
            self.assertNotIn(KEY, str(ctx.exception))
            self.assertNotIn("http", str(ctx.exception))


class ToRowTest(unittest.TestCase):
    def test_row(self):
        row, why = dart.to_row(item(report_nm="[기재정정]단일판매ㆍ공급계약체결   "), BY_CODE)
        self.assertEqual(why, "단일판매·공급계약")
        self.assertEqual(row, {
            "source": "dart", "source_ref": "20260302000111", "stock_id": "K9001",
            "disclosed_at": "2026-03-01T15:00:00Z",   # 3월 2일 한국시간 0시
            "time_precision": "date", "kind": "단일판매·공급계약", "title": "[기재정정]단일판매ㆍ공급계약체결",
            "url": "https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260302000111", "is_correction": True,
        })
        self.assertNotIn("summary", row)

    def test_dropped(self):
        self.assertEqual(dart.to_row(item(stock_code="123456"), BY_CODE), (None, "우리 종목 아님"))
        self.assertEqual(dart.to_row(item(stock_code="TEST"), BY_CODE), (None, "우리 종목 아님"))  # 해외 종목 코드
        self.assertEqual(dart.to_row(item(report_nm="분기보고서"), BY_CODE), (None, "범위 밖 유형"))
        self.assertEqual(dart.to_row(item(rcept_no=""), BY_CODE), (None, "번호 없음"))
        self.assertEqual(dart.to_row(item(rcept_dt="날짜아님"), BY_CODE), (None, "날짜 모양"))

    def test_collect_counts_once(self):
        fake = FakeDart({("Y", 1): {"status": "000", "total_page": 1, "list": [
            item(), item(), item(rcept_no="20260302000222", report_nm="사업보고서")]}})
        rows, tally = dart.collect(dt.date(2026, 3, 1), dt.date(2026, 3, 5), KEY, STOCKS, fake, sleep=lambda s: None)
        self.assertEqual([r["source_ref"] for r in rows], ["20260302000111"])
        self.assertEqual(tally[("넣음", "단일판매·공급계약")], 1)
        self.assertEqual(tally[("뺌", "범위 밖 유형")], 1)


class DocumentTest(unittest.TestCase):
    def test_text_from_zip(self):
        doc = "<DOCUMENT><TITLE>자리표시 제목</TITLE><P>시험용 본문</P><TABLE><TR><TD>계약금액</TD><TD>100</TD></TR></TABLE></DOCUMENT>"
        fake = FakeDart(document=zipped({"a.xml": doc.encode("utf-8"), "b.htm": "<p>두 번째 문서</p>".encode("cp949"),
                                         "c.png": b"\x00\x01"}))
        text = dart.document_text("20260302000111", KEY, fake)
        self.assertIn("시험용 본문", text)
        self.assertIn("계약금액", text)
        self.assertIn("두 번째 문서", text)
        self.assertNotIn("<", text)
        self.assertEqual(fake.calls[0][1]["rcept_no"], "20260302000111")

    def test_not_zip(self):
        fake = FakeDart(document=b'{"status":"014"}')
        with self.assertRaises(RuntimeError) as ctx:
            dart.document_text("1", KEY, fake)
        self.assertNotIn(KEY, str(ctx.exception))


if __name__ == "__main__":
    unittest.main()
