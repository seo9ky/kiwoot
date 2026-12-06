"""발언 분류 시험. Claude를 부르지 않고 가짜 답으로만 해요. 게시물 글은 지어낸 자리표시예요."""
import asyncio
import json
import unittest
from types import SimpleNamespace

from report.classify import (
    DIRECTIONS, STAGES, TOPICS, check_answer, classify_all, output_schema, read_sectors, save, summary,
    system_prompt, unclassified, user_message,
)
from report.common import Rest

SECTORS = read_sectors()
IDS = {s.id for s in SECTORS}
S1, S2, S3, S4 = sorted(IDS)[:4]

KR = {"id": 1, "actor": "kr_gov", "published_at": "2026-03-02T01:00:00Z", "original_text": "시험용 한국어 게시물"}
US = {"id": 2, "actor": "us_gov", "published_at": "2026-03-02T15:00:00Z", "original_text": "test post placeholder"}


def good(**over):
    a = {"korean_text": "시험 번역", "title": "시험 제목", "one_line": "시험 한 줄", "topic": "trade",
         "stage": "plan", "sectors": [{"sector_id": S1, "direction": "support"}]}
    a.update(over)
    return a


class SectorFileTest(unittest.TestCase):
    def test_62_sectors_in_prompt_and_schema(self):
        self.assertEqual(len(SECTORS), 62)
        prompt = system_prompt(SECTORS)
        for s in SECTORS:
            self.assertIn(s.id, prompt)
        schema = output_schema(SECTORS)
        enum = schema["properties"]["sectors"]["items"]["properties"]["sector_id"]["enum"]
        self.assertEqual(set(enum), IDS)
        self.assertEqual(schema["properties"]["topic"]["enum"], TOPICS)

    def test_post_is_wrapped(self):
        msg = user_message(US)
        self.assertIn("<post>test post placeholder</post>", msg)
        self.assertIn("미국 정부", msg)


class CheckAnswerTest(unittest.TestCase):
    def test_good_us(self):
        label, why = check_answer(US, good(), IDS)
        self.assertEqual(why, "")
        self.assertEqual((label.korean_text, label.topic, label.sectors), ("시험 번역", "trade", [(S1, "support")]))

    def test_kr_keeps_original(self):
        label, _ = check_answer(KR, good(korean_text="모델이 바꾼 글"), IDS)
        self.assertEqual(label.korean_text, KR["original_text"])

    def test_html_marks_restored(self):
        st = dict(KR, original_text="&lt;시험&gt; A &amp; B")
        label, _ = check_answer(st, good(), IDS)
        self.assertEqual(label.korean_text, "<시험> A & B")
        self.assertIn("<post><시험> A & B</post>", user_message(st))

    def test_prompt_lists_banned_words(self):
        prompt = system_prompt(SECTORS)
        for word in ("대통령", "정치인", "테마주", "예측"):
            self.assertIn(word, prompt)

    def test_zero_sectors_ok(self):
        label, why = check_answer(US, good(sectors=[], topic="other"), IDS)
        self.assertEqual((why, label.sectors), ("", []))

    def test_rejects(self):
        cases = {
            "없는 섹터": good(sectors=[{"sector_id": "N99", "direction": "support"}]),
            "섹터 수": good(sectors=[{"sector_id": s, "direction": "neutral"} for s in (S1, S2, S3, S4)]),
            "섹터 겹침": good(sectors=[{"sector_id": S1, "direction": "support"}, {"sector_id": S1, "direction": "burden"}]),
            "방향 값": good(sectors=[{"sector_id": S1, "direction": "up"}]),
            "유형 값": good(topic="tax"),
            "빈 요약": good(one_line=" "),
            "번역 없음": good(korean_text=""),
            "모양": ["not", "a", "dict"],
            "쓰지 않는 말": good(one_line="시험 대통령 한 줄"),
        }
        for want, answer in cases.items():
            label, why = check_answer(US, answer, IDS)
            self.assertIsNone(label, want)
            self.assertEqual(why, want)


class FakeClaude:
    def __init__(self, answers):
        self.answers, self.calls = answers, []
        self.messages = self

    async def create(self, **kw):
        self.calls.append(kw)
        sid = int(kw["messages"][0]["content"].count("한국 정부") == 0) + 1  # KR→1, US→2
        a = self.answers[sid]
        if isinstance(a, Exception):
            raise a
        if a == "refusal":
            return SimpleNamespace(stop_reason="refusal", content=[])
        return SimpleNamespace(stop_reason="end_turn", content=[
            SimpleNamespace(type="thinking", text=None), SimpleNamespace(type="text", text=a)])


class ClassifyAllTest(unittest.TestCase):
    def test_ok_and_dropped(self):
        fake = FakeClaude({1: json.dumps(good()), 2: "not json"})
        labels, tally = asyncio.run(classify_all([KR, US], SECTORS, fake))
        self.assertEqual([lb.statement_id for lb in labels], [1])
        self.assertEqual((tally.ok, dict(tally.dropped)), (1, {"JSON 아님": 1}))
        call = fake.calls[0]
        self.assertEqual(call["output_config"]["format"]["type"], "json_schema")
        self.assertEqual(call["system"][0]["cache_control"], {"type": "ephemeral"})

    def test_refusal_and_api_error_not_saved(self):
        class Boom(Exception):
            pass
        fake = FakeClaude({1: "refusal", 2: Boom()})
        labels, tally = asyncio.run(classify_all([KR, US], SECTORS, fake))
        self.assertEqual((labels, tally.refused, tally.api_errors), ([], 1, 1))

    def test_auth_error_stops(self):
        AuthenticationError = type("AuthenticationError", (Exception,), {})
        fake = FakeClaude({1: AuthenticationError(), 2: AuthenticationError()})
        with self.assertRaises(Exception):
            asyncio.run(classify_all([KR, US], SECTORS, fake))


class DbTest(unittest.TestCase):
    def setUp(self):
        self.calls = []

        def send(method, url, headers, data):
            self.calls.append((method, url, json.loads(data) if data else None))
            if method == "GET":
                return 200, [] if "gt.0" not in url else [{"id": 5}, {"id": 9}]
            return 204, None
        self.rest = Rest("https://db.supabase.co", "KEY", send)

    def test_save_sectors_before_topic(self):
        label, _ = check_answer(US, good(sectors=[{"sector_id": S1, "direction": "burden"}]), IDS)
        save(self.rest, [label])
        self.assertEqual([c[0] for c in self.calls], ["POST", "PATCH"])
        self.assertIn("statement_sectors?on_conflict=statement_id%2Csector_id", self.calls[0][1].replace(",", "%2C"))
        self.assertEqual(self.calls[0][2], [{"statement_id": 2, "sector_id": S1, "direction": "burden", "labeled_by": "llm"}])
        self.assertIn("id=eq.2", self.calls[1][1])
        self.assertEqual(self.calls[1][2]["topic"], "trade")

    def test_update_needs_filter(self):
        with self.assertRaises(ValueError):
            self.rest.update("statements", {}, {"topic": "trade"})

    def test_unclassified_pages(self):
        rows = unclassified(self.rest, None, "base")
        self.assertEqual([r["id"] for r in rows], [5, 9])
        self.assertIn("topic=is.null", self.calls[0][1])
        self.assertIn("actor=not.is.null", self.calls[0][1])  # '시연용'(계정 없음)은 빼요
        self.assertIn("role=eq.base", self.calls[0][1])
        self.assertIn("id=gt.9", self.calls[1][1])  # 다음 쪽은 마지막 id 뒤부터

    def test_summary_counts_only(self):
        label, _ = check_answer(US, good(), IDS)
        text = "\n".join(summary([label]))
        self.assertNotIn("시험 제목", text)
        self.assertIn("분류 1건", text)


if __name__ == "__main__":
    unittest.main()
