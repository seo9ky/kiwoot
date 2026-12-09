"""발언 분류 시험. Claude를 부르지 않고 가짜 답으로만 해요. 게시물 글은 지어낸 자리표시예요."""
import asyncio
import json
import unittest
from types import SimpleNamespace

from report.classify import (
    DIRECTIONS, STAGES, TOPICS, Label, align_duplicates, check_answer, find_leaders, load_known, normalize, classify_all, output_schema, read_sectors, save, summary,
    system_prompt, unclassified, user_message, check_resummary, resummarize_all, save_resummary, resummary_system,
    check_summary, summarize_all, save_summary, summary_system, without_summary,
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


class LongTextTest(unittest.TestCase):
    LONG = {**US, "original_text": "x " * 3000}

    def test_long_document_needs_no_translation(self):
        label, why = check_answer(self.LONG, good(korean_text="모델이 낸 번역"), IDS)
        self.assertEqual((why, label.korean_text, label.topic), ("", "", "trade"))

    def test_message_says_skip_translation_only_when_long(self):
        self.assertIn("번역은 받지 않아", user_message(self.LONG))
        self.assertNotIn("번역은 받지 않아", user_message(US))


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


def st(i, when, text, actor="kr_gov"):
    return {"id": i, "actor": actor, "published_at": when, "original_text": text}


BASE = "시험용 자리표시 문장입니다. 세금 제도를 이렇게 바꾸겠다는 내용이 길게 이어지는 글이에요. "


class DuplicateTest(unittest.TestCase):
    def test_normalize_drops_urls_and_marks(self):
        self.assertEqual(normalize("&lt;가&gt;  나 https://t.co/x\n다"), "<가> 나 다")

    def test_leaders_chain_window_and_actor(self):
        a = st(1, "2026-02-01T00:00:00Z", BASE + "https://t.co/a")
        b = st(2, "2026-02-01T05:00:00Z", BASE + "조금 고침 https://t.co/b")    # a와 거의 같음
        c = st(3, "2026-02-02T00:00:00Z", BASE + "조금 고침 다시")               # b와 같음 → 맨 앞 a
        d = st(4, "2026-02-10T00:00:00Z", BASE)                                  # 사흘 넘음
        e = st(5, "2026-02-01T06:00:00Z", BASE, actor="us_gov")                  # 다른 계정
        f = st(6, "2026-02-01T07:00:00Z", "전혀 다른 자리표시 글")
        self.assertEqual(find_leaders([b, c, d, e, f], [a]), {2: 1, 3: 1})

    def test_align_copies_types_keeps_own_text(self):
        head = Label(1, "앞 글", "앞 제목", "앞 한 줄", "reg_tighten", "confirmed", [(S1, "burden")])
        mine = Label(2, "내 글", "내 제목", "내 한 줄", "subsidy_tax", "plan", [(S2, "support")])
        n = align_duplicates([mine], {2: 1}, {1: head})
        self.assertEqual(n, 1)
        self.assertEqual((mine.topic, mine.stage, mine.sectors), ("reg_tighten", "confirmed", [(S1, "burden")]))
        self.assertEqual((mine.title, mine.korean_text), ("내 제목", "내 글"))

    def test_align_skips_when_head_dropped(self):
        mine = Label(2, "내 글", "t", "o", "trade", "plan", [])
        self.assertEqual(align_duplicates([mine], {2: 1}, {}), 0)
        self.assertEqual(mine.topic, "trade")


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

    def test_load_known_builds_labels(self):
        def send(method, url, headers, data):
            self.calls.append(url)
            if "/statements?" in url:
                return 200, [{"id": 3, "actor": "kr_gov", "published_at": "2026-02-01T00:00:00Z", "original_text": "x",
                              "korean_text": "x", "title": "t", "one_line": "o", "topic": "trade", "stage": "plan"}]
            return 200, [{"statement_id": 3, "sector_id": S1, "direction": "support"}]
        rest = Rest("https://db.supabase.co", "KEY", send)
        rows, labels = load_known(rest, [st(9, "2026-02-02T00:00:00Z", "y")])
        self.assertEqual([r["id"] for r in rows], [3])
        self.assertEqual(labels[3].sectors, [(S1, "support")])
        self.assertIn("published_at.gte.2026-01-30", self.calls[0].replace("%2C", ",").replace("%28", "(").replace("%3A", ":"))

    def test_summary_counts_only(self):
        label, _ = check_answer(US, good(), IDS)
        text = "\n".join(summary([label]))
        self.assertNotIn("시험 제목", text)
        self.assertIn("분류 1건", text)


class ResummaryTest(unittest.TestCase):
    def test_check(self):
        self.assertEqual(check_resummary({"one_line": " 시험 요약을 옮기겠습니다. "}), ("시험 요약을 옮기겠습니다.", ""))
        self.assertEqual(check_resummary({"one_line": ""})[1], "빈 요약")
        self.assertEqual(check_resummary({"one_line": "시험입니다!"})[1], "느낌표")
        self.assertEqual(check_resummary({"one_line": "대통령 시험"})[1], "쓰지 않는 말")
        self.assertEqual(check_resummary("x")[1], "모양")

    def test_prompt_asks_first_person(self):
        text = resummary_system()
        self.assertIn("1인칭 존댓말", text)
        self.assertIn("원문에 없는 사실", text)

    def test_resummarize_all(self):
        fake = FakeClaude({1: json.dumps({"one_line": "시험 정책을 추진하겠습니다."}), 2: json.dumps({"one_line": "시험!"})})
        out, tally = asyncio.run(resummarize_all([KR, US], fake))
        self.assertEqual(out, {1: "시험 정책을 추진하겠습니다."})
        self.assertEqual((tally.ok, dict(tally.dropped)), (1, {"느낌표": 1}))
        self.assertEqual(fake.calls[0]["output_config"]["format"]["schema"]["required"], ["one_line"])

    def test_save_updates_statement_and_nest(self):
        calls = []

        def send(method, url, headers, data):
            calls.append((method, url, json.loads(data) if data else None))
            if method == "GET":
                return 200, [{"id": 4}] if "statement_id=eq.7" in url else []
            return 204, None
        rest = Rest("https://db.supabase.co", "KEY", send)
        self.assertEqual(save_resummary(rest, {7: "가", 8: "나"}), 1)
        patches = [(c[1].split("?")[0].rsplit("/", 1)[1], c[2]) for c in calls if c[0] == "PATCH"]
        self.assertEqual(patches, [("statements", {"one_line": "가"}), ("nests", {"one_line": "가"}), ("statements", {"one_line": "나"})])


class SummaryTest(unittest.TestCase):
    SRC = "시험용 게시물이에요. 예산 1,200억 원을 3년 동안 넣어요."

    def test_check(self):
        self.assertEqual(check_summary({"summary": " 시험 내용을\n 밝혔어요. "}, self.SRC), ("시험 내용을 밝혔어요.", ""))
        self.assertEqual(check_summary({"summary": "예산 1200억 원을 3년 동안 넣는다고 밝혔어요."}, self.SRC)[1], "")
        self.assertEqual(check_summary({"summary": "예산 5조 원을 넣는다고 밝혔어요."}, self.SRC)[1], "원문에 없는 숫자")
        self.assertEqual(check_summary({"summary": ""}, self.SRC)[1], "빈 요약")
        self.assertEqual(check_summary({"summary": "시험이에요!"}, self.SRC)[1], "느낌표")
        self.assertEqual(check_summary({"summary": "대통령 시험이에요."}, self.SRC)[1], "쓰지 않는 말")
        self.assertEqual(check_summary({"summary": "가" * 401}, self.SRC)[1], "너무 김")
        self.assertEqual(check_summary("x", self.SRC)[1], "모양")

    def test_prompt(self):
        text = summary_system()
        self.assertIn("3인칭", text)
        self.assertIn("게시물에 없는 사실", text)

    def test_summarize_all(self):
        fake = FakeClaude({1: json.dumps({"summary": "시험 정책을 추진한다고 밝혔어요."}), 2: json.dumps({"summary": "시험 99건이에요."})})
        out, tally = asyncio.run(summarize_all([KR, US], fake))
        self.assertEqual(out, {1: "시험 정책을 추진한다고 밝혔어요."})
        self.assertEqual((tally.ok, dict(tally.dropped)), (1, {"원문에 없는 숫자": 1}))
        self.assertEqual(fake.calls[0]["output_config"]["format"]["schema"]["required"], ["summary"])

    def test_without_summary_and_save(self):
        calls = []

        def send(method, url, headers, data):
            calls.append((method, url, json.loads(data) if data else None))
            if method == "GET":
                return 200, [{"id": 3}, {"id": 9}, {"id": 5}]
            return 204, None
        rest = Rest("https://db.supabase.co", "KEY", send)
        self.assertEqual([r["id"] for r in without_summary(rest, [3, 5, 9], 2)], [9, 5])
        self.assertIn("summary=is.null", calls[0][1])
        self.assertEqual(save_summary(rest, {7: "가"}), 1)
        self.assertEqual([c[2] for c in calls if c[0] == "PATCH"], [{"summary": "가"}])


if __name__ == "__main__":
    unittest.main()
