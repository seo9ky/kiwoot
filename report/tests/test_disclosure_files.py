"""공시 파일 넣기 시험. 줄은 지어낸 것이에요(회사·종목·번호 모두 가짜). 엑셀은 임시 폴더에 만들어 읽어요."""
import tempfile
import unittest
from pathlib import Path

from report.disclosure import files

STOCKS = [
    {"id": "K9001", "market": "국내", "name": "시험전자", "kiwoom_code": "900010", "sector_id": "N01"},
    {"id": "U9001", "market": "해외", "name": "시험테크", "kiwoom_code": "TSTA", "sector_id": "N01"},
]
DART_ROWS = [
    {"corp_name": "시험전자", "stock_code": "900010", "report_nm": "단일판매ㆍ공급계약체결", "rcept_no": "20260302000111", "rcept_dt": "20260302"},
    {"corp_name": "시험전자", "stock_code": "900010", "report_nm": "단일판매ㆍ공급계약체결", "rcept_no": "20260302000111", "rcept_dt": "20260302"},
    {"corp_name": "다른회사", "stock_code": "900099", "report_nm": "유상증자결정", "rcept_no": "20260303000222", "rcept_dt": "20260303"},
    {"corp_name": "시험전자", "stock_code": "900010", "report_nm": "분기보고서", "rcept_no": "20260304000333", "rcept_dt": "20260304"},
]
SEC_ROWS = [
    {"accessionNumber": "0000999001-26-000010", "acceptanceDateTime": "2026-03-02T21:05:00.000Z", "form": "8-K",
     "items": "2.02,9.01", "primaryDocument": "a.htm", "cik": "0000999001", "ticker": "TSTA", "all_tickers": "TSTA, TSTA-PA",
     "original_url": "https://www.sec.gov/Archives/edgar/data/999001/000099900126000010/a.htm"},
    {"accessionNumber": "0000999002-26-000001", "acceptanceDateTime": "2026-03-02T21:05:00.000Z", "form": "8-K",
     "items": "8.01", "primaryDocument": "b.htm", "cik": "0000999002", "ticker": "TST-PB", "all_tickers": "TST-PB, TSTA",
     "original_url": "https://www.sec.gov/Archives/edgar/data/999002/000099900226000001/b.htm"},
    {"accessionNumber": "0000999003-26-000001", "acceptanceDateTime": "2026-03-02T21:05:00.000Z", "form": "8-K",
     "items": "8.01", "primaryDocument": "c.htm", "cik": "0000999003", "ticker": "ZZZZ", "all_tickers": "ZZZZ"},
]


class BuildTest(unittest.TestCase):
    def test_build_counts(self):
        rows, tally = files.build([("dart", DART_ROWS), ("sec", SEC_ROWS)], STOCKS)
        self.assertEqual([(r["source"], r["stock_id"]) for r in rows], [("dart", "K9001"), ("sec", "U9001"), ("sec", "U9001")])
        self.assertEqual(tally[("dart", "넣음", "단일판매·공급계약")], 1)
        self.assertEqual(tally[("dart", "뺌", "겹침")], 1)
        self.assertEqual(tally[("dart", "뺌", "우리 종목 아님")], 1)
        self.assertEqual(tally[("dart", "뺌", "범위 밖 유형")], 1)
        self.assertEqual(tally[("sec", "넣음", "실적 및 재무상태")], 1)
        self.assertEqual(tally[("sec", "넣음", "기타 주요 경영사항")], 1)   # all_tickers로 찾음
        self.assertEqual(tally[("sec", "뺌", "우리 종목 아님")], 1)
        for r in rows:
            self.assertNotIn("summary", r)
            self.assertTrue(r["url"].startswith("https://"))

    def test_report_lines_have_no_names(self):
        rows, tally = files.build([("dart", DART_ROWS), ("sec", SEC_ROWS)], STOCKS)
        text = "\n".join(files.report_lines(rows, tally))
        self.assertIn("dart: 넣을 공시 1건 · 붙은 종목 1개", text)
        self.assertIn("sec: 넣을 공시 2건 · 붙은 종목 1개", text)
        self.assertNotIn("시험전자", text)


class ReadTest(unittest.TestCase):
    def test_kind_of_file(self):
        self.assertEqual(files.kind_of_file(["corp_code", "rcept_no"]), "dart")
        self.assertEqual(files.kind_of_file(["accessionNumber", "form"]), "sec")
        self.assertIsNone(files.kind_of_file(["username", "text"]))

    def test_read_xlsx(self):
        try:
            import openpyxl
        except ImportError:
            self.skipTest("openpyxl이 없어요(uv sync)")
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "dart.xlsx"
            book = openpyxl.Workbook()
            sheet = book.active
            keys = list(DART_ROWS[0])
            sheet.append(keys)
            for r in DART_ROWS:
                sheet.append([r[k] for k in keys])
            sheet.append([None] * len(keys))
            book.save(path)
            header, raws = files.read_rows(path)
            raws = list(raws)
        self.assertEqual(files.kind_of_file(header), "dart")
        self.assertEqual(len(raws), len(DART_ROWS))
        self.assertEqual(raws[0]["stock_code"], "900010")   # 앞자리 0이 살아 있어야 해요(글로 저장된 칸)


if __name__ == "__main__":
    unittest.main()
