"""공시 AI 요약 시험: 가짜 응답, 지어낸 공시 번호 · 회사, 자리표시 글."""
import asyncio
import io
import json
import unittest
import zipfile
from types import SimpleNamespace

from report import disclosure_summary as ds
from report.collect.feeds import Got


def row(i, stock="U9001", filed="2026-12-0{}T05:00:00Z", summary=None, source="sec"):
    return {"id": i, "source": source, "source_ref": f"TEST-{i}", "stock_id": stock, "company": "시험회사",
            "title": "8-K Item 2.02", "items": ["2.02"], "url": f"https://www.sec.gov/Archives/edgar/data/1/{i}/doc.htm",
            "filed_at": filed.format(i % 9 + 1) if "{}" in filed else filed, "summary": summary}


class PickTest(unittest.TestCase):
    def test_newest_three_per_stock_without_summary(self):
        rows = [row(1), row(2), row(3, summary="이미 있음"), row(4), row(5, stock="U9002")]
        # U9001: 새것 3개는 4 · 3 · 2 → 3은 요약이 있어 빼요. 1은 네 번째라 화면에 안 보여 빼요.
        self.assertEqual([r["id"] for r in ds.pick(rows)], [2, 4, 5])


class CheckTest(unittest.TestCase):
    def test_ok(self):
        got, why = ds.check_answer({"headline": "분기 실적 발표",
                                    "summary": "회사가 지난 분기 실적을 발표했어요. 매출과 영업이익이 담겼어요."})
        self.assertEqual(why, "")
        self.assertEqual(got[0], "분기 실적 발표")

    def test_filing_facts_pass(self):
        for body in ["최대주주가 장내에서 주식을 매수해 보유 비율이 늘었어요. 보유 목적은 경영권 영향이에요.",
                     "회사가 주가 안정과 주주가치 제고를 목적으로 자기주식을 취득하기로 했어요."]:
            self.assertEqual(ds.check_answer({"headline": "지분 변동 보고", "summary": body})[1], "", body)

    def test_drops(self):
        base = "회사가 지난 분기 실적을 발표했어요. 매출과 영업이익이 담겼어요."
        cases = {
            "숫자": {"headline": "분기 실적 발표", "summary": base + " 매출은 3조예요."},
            "판단 · 권유 말": {"headline": "분기 실적 발표", "summary": base + " 호재로 읽혀요."},
            "판단 · 권유 말 ": {"headline": "분기 실적 발표", "summary": base + " 주가 상승이 이어졌어요."},
            "느낌표": {"headline": "분기 실적 발표!", "summary": base},
            "길이": {"headline": "", "summary": base},
            "모양": "글",
        }
        for why, answer in cases.items():
            self.assertEqual(ds.check_answer(answer), (None, why.strip()), why)


class FetchTest(unittest.TestCase):
    def test_dart_zip(self):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            z.writestr("TEST.xml", "<DOCUMENT><P>자리표시 본문</P></DOCUMENT>".encode("utf-8"))
        seen = []
        text = ds.dart_text(row(1, source="dart"), lambda u, h: seen.append(u) or Got(200, {}, buf.getvalue()), "KEY")
        self.assertIn("자리표시 본문", text)
        self.assertIn("rcept_no=TEST-1", seen[0])

    def test_dart_error(self):
        body = b"<result><status>014</status><message>placeholder error</message></result>"
        with self.assertRaisesRegex(RuntimeError, "placeholder error"):
            ds.dart_text(row(1, source="dart"), lambda u, h: Got(200, {}, body), "KEY")

    def test_sec_with_exhibit(self):
        folder = "https://www.sec.gov/Archives/edgar/data/1/1"
        pages = {
            folder + "/doc.htm": b"<html><p>placeholder cover</p></html>",
            folder + "/index.json": json.dumps({"directory": {"item": [
                {"name": "doc.htm"}, {"name": "test-ex99_1.htm"}, {"name": "test-ex10.htm"}]}}).encode(),
            folder + "/test-ex99_1.htm": b"<html><p>placeholder release</p></html>",
        }
        calls = []

        def fetch(url, headers):
            calls.append((url, headers["User-Agent"]))
            return Got(200, {}, pages[url]) if url in pages else Got(404, {}, b"")

        text = ds.sec_text(row(1), fetch, "Test Agent test@example.com", pause=0)
        self.assertEqual(text, "placeholder cover\n\nplaceholder release")
        self.assertTrue(all(a == "Test Agent test@example.com" for _, a in calls))
        self.assertNotIn(folder + "/test-ex10.htm", [u for u, _ in calls])


class FakeClient:
    def __init__(self, answers):
        self.answers = answers
        self.messages = self

    async def create(self, **kw):
        a = self.answers.pop(0)
        return SimpleNamespace(stop_reason="end_turn",
                               content=[SimpleNamespace(type="text", text=json.dumps(a, ensure_ascii=False))])


class SummarizeTest(unittest.TestCase):
    def test_keeps_only_clean(self):
        client = FakeClient([
            {"headline": "임원 교체", "summary": "회사가 최고재무책임자를 새로 정했어요. 전임자는 물러나요."},
            {"headline": "분기 실적 발표", "summary": "회사가 실적을 냈어요. 매출이 10% 늘었어요."},
        ])
        got, tally = asyncio.run(ds.summarize_all([(row(1), "자리표시"), (row(2), "자리표시")], client, concurrency=1))
        self.assertEqual(list(got), [1])
        self.assertEqual(tally.dropped["숫자"], 1)


if __name__ == "__main__":
    unittest.main()
