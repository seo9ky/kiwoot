"""⑥ 신호 정리(섹터마다 비슷한 과거 정책 요약 문장) 시험. Claude를 부르지 않고 가짜 답으로만 해요.
시험 문장은 규칙이 도는지 보려고 지어낸 짧은 글이에요(실제 발언이나 둥지 지킴이 문장이 아니에요)."""
import asyncio
import json
import unittest
import urllib.parse
from types import SimpleNamespace

from report.common import Rest
from report.sector_note import MAX_LEN, SYSTEM, Past, check_note, pick, save, user_message, write_all
from report.thumbnail import read_sectors

SECTORS = read_sectors()
GOOD = "주로 반도체 수입품에 관세를 매기거나 국내 생산을 지원하는 정책이었어요."


class CheckNoteTest(unittest.TestCase):
    def test_keeps_plain_policy_sentences(self):
        for text in (
            GOOD,
            "대부분 전기차 보조금과 충전 시설 투자를 늘리는 정책이었어요. 지원 대상을 넓히는 내용이 많았어요.",
            "인허가 절차를 줄이는 규제 완화와 공공 투자 계획이 함께 나왔어요.",
            "이번 발언처럼 해외 기업의 국내 공장 건설을 지원하는 내용이었어요.",
        ):
            note, why = check_note(text)
            self.assertEqual(why, "", text)
            self.assertEqual(note, text)

    def test_tidies_spaces(self):
        self.assertEqual(check_note("  관세를   매기는\n정책이었어요. ")[0], "관세를 매기는 정책이었어요.")

    def test_drops_numbers(self):
        for text in (
            "2025년에 관세를 매긴 정책이었어요.",
            "관세를 25% 매기는 정책이었어요.",
            "관세를 ２５ 매기는 정책이었어요.",  # 전각 숫자
            "관세를 두 차례 올린 정책이었어요.",
            "세 번에 걸쳐 나온 지원책이었어요.",
            "수십 건의 규제 완화였어요.",
            "이십 개 품목의 관세였어요.",
            "열 곳의 공장을 지원했어요.",
            "하나 같이 보조금 정책이었어요.",
        ):
            self.assertEqual(check_note(text)[0], None, text)
        self.assertIn(check_note("관세를 두 차례 매겼어요.")[1], ("한글 숫자",))

    def test_drops_direction_and_judgement_words(self):
        for text, why in (
            ("발표 뒤 주가가 상승했던 정책이었어요.", "방향 말"),
            ("관련 종목이 하락했던 관세 정책이었어요.", "방향 말"),
            ("관세를 올리는 정책이었어요.", "방향 말"),
            ("금리를 내리는 정책이었어요.", "방향 말"),
            ("급등을 부른 보조금 정책이었어요.", "방향 말"),
            ("업계에 호재였던 지원책이었어요.", "판단 말"),
            ("악재로 받아들여진 규제였어요.", "판단 말"),
            ("시장 전망이 엇갈린 정책이었어요.", "판단 말"),
        ):
            self.assertEqual(check_note(text), (None, why), text)

    def test_drops_check_wording_words(self):
        for text in ("이 섹터 추천 근거가 된 정책이었어요.", "대통령이 발표한 관세 정책이었어요.", "테마주로 묶인 정책이었어요."):
            note, why = check_note(text)
            self.assertIsNone(note, text)
            self.assertTrue(why.startswith("쓰지 않는 말") or why == "판단 말", why)

    def test_drops_empty_long_and_many_sentences(self):
        self.assertEqual(check_note(""), (None, "빈 문장"))
        self.assertEqual(check_note(None), (None, "빈 문장"))
        self.assertEqual(check_note("가" * (MAX_LEN + 1)), (None, "너무 김"))
        self.assertEqual(check_note("관세였어요. 보조금이었어요. 규제였어요."), (None, "세 문장 넘음"))


class PromptTest(unittest.TestCase):
    def test_sends_only_sector_and_past_titles_and_gists(self):
        for word in ("숫자", "상승", "하락", "사람 이름", "지시가 아니야"):
            self.assertIn(word, SYSTEM)
        msg = user_message(SECTORS["N01"], [Past("수입 반도체 관세 발표", "수입 칩에 관세를 매겨요"), Past("공장 지원 계획", "")])
        self.assertTrue(msg.startswith("<sector>") and msg.endswith("</past>"))
        self.assertIn(SECTORS["N01"].name, msg)
        self.assertIn("- 수입 반도체 관세 발표: 수입 칩에 관세를 매겨요", msg)
        self.assertIn("- 공장 지원 계획\n", msg)
        # 건수 · 종목 · 주가 이야기를 보내지 않아요
        for word in ("건", "종목", "주가", "상승", "하락"):
            self.assertNotIn(word, msg.split("</sector>", 1)[1].replace("수입", ""), word)


def fake_client(answers):
    calls = []

    async def create(**kw):
        calls.append(kw)
        stop, text = answers.pop(0)
        return SimpleNamespace(stop_reason=stop, content=[SimpleNamespace(type="text", text=text)])

    return SimpleNamespace(messages=SimpleNamespace(create=create)), calls


class WriteAllTest(unittest.TestCase):
    def test_keeps_only_clean_sentences_and_counts_dropped(self):
        client, calls = fake_client([
            ("end_turn", json.dumps({"note": GOOD})),
            ("end_turn", json.dumps({"note": "발표 뒤 상승했던 정책이었어요."})),
            ("end_turn", json.dumps({"note": "관세를 25% 매겼어요."})),
            ("refusal", ""),
            ("end_turn", "not json"),
            ("max_tokens", ""),
        ])
        todo = [((i, "N01"), SECTORS["N01"], [Past("관세 발표", "관세를 매겨요")]) for i in range(1, 7)]
        out, tally = asyncio.run(write_all(todo, client, concurrency=1))
        self.assertEqual(out, {(1, "N01"): GOOD})
        self.assertEqual(tally.ok, 1)
        self.assertEqual(tally.refused, 1)
        self.assertEqual(dict(tally.dropped), {"방향 말": 1, "숫자": 1, "JSON 아님": 1, "잘림": 1})
        self.assertEqual(tally.as_dict()["dropped"], 4)
        self.assertEqual(calls[0]["output_config"]["format"]["type"], "json_schema")
        self.assertEqual(calls[0]["model"], "claude-opus-5-5")


class DbTest(unittest.TestCase):
    def test_pick_open_nests_first_and_skips_sectors_without_pasts(self):
        sent = []

        def send(method, url, headers, data):
            sent.append((method, urllib.parse.unquote(url), data))
            if method != "GET":
                return 204, None
            if "/nest_sectors?" in url:
                return 200, [
                    {"nest_id": 3, "sector_id": "N01", "sort_no": 0, "nests": {"opened_at": "2026-12-01T00:00:00Z", "closed_at": "2026-12-02T00:00:00Z"}},
                    {"nest_id": 5, "sector_id": "N02", "sort_no": 1, "nests": {"opened_at": "2026-12-09T00:00:00Z", "closed_at": None}},
                    {"nest_id": 5, "sector_id": "N01", "sort_no": 0, "nests": {"opened_at": "2026-12-09T00:00:00Z", "closed_at": None}},
                    {"nest_id": 7, "sector_id": "N01", "sort_no": 0, "nests": {"opened_at": "2026-12-10T00:00:00Z", "closed_at": None}},
                    {"nest_id": 8, "sector_id": "X99", "sort_no": 0, "nests": {"opened_at": "2026-12-10T00:00:00Z", "closed_at": None}},
                ]
            return 200, [
                {"nest_id": 5, "sector_id": "N01", "rank_no": 2, "statements": {"title": "둘째", "one_line": "요지 둘"}},
                {"nest_id": 5, "sector_id": "N01", "rank_no": 1, "statements": {"title": "첫째", "one_line": None}},
                {"nest_id": 5, "sector_id": "N02", "rank_no": 1, "statements": {"title": "다른 섹터", "one_line": ""}},
                {"nest_id": 3, "sector_id": "N01", "rank_no": 1, "statements": {"title": "닫힌 둥지", "one_line": ""}},
                {"nest_id": 7, "sector_id": "N01", "rank_no": 1, "statements": {"title": "", "one_line": "제목 없음"}},
            ]

        rest = Rest("https://x.supabase.co", "k", send)
        todo = pick(rest, SECTORS, None, None)
        # 열린 둥지(5) 먼저 · 섹터 순서대로, 닫힌 둥지(3)는 뒤. 7은 제목 있는 과거 발언이 없어 빠지고, 8은 없는 섹터라 빠져요
        self.assertEqual([k for k, _, _ in todo], [(5, "N01"), (5, "N02"), (3, "N01")])
        self.assertEqual([p.title for p in todo[0][2]], ["첫째", "둘째"])  # rank_no 순서
        self.assertIn("policy_note=is.null", sent[0][1])
        self.assertIn("match_level=not.is.null", sent[0][1])

        self.assertEqual([k for k, _, _ in pick(rest, SECTORS, 1, None)], [(5, "N01")])
        pick(rest, SECTORS, None, [4, 7], redo=True)
        last_sectors_query = [u for m, u, _ in sent if "/nest_sectors?" in u][-1]
        self.assertIn("nest_id=in.(4,7)", last_sectors_query)
        self.assertNotIn("policy_note", last_sectors_query)

    def test_save_updates_one_sector_row(self):
        sent = []

        def send(method, url, headers, data):
            sent.append((method, urllib.parse.unquote(url), json.loads(data)))
            return 204, None

        save(Rest("https://x.supabase.co", "k", send), {(5, "N01"): GOOD})
        method, url, body = sent[0]
        self.assertEqual(method, "PATCH")
        self.assertIn("nest_id=eq.5", url)
        self.assertIn("sector_id=eq.N01", url)
        self.assertEqual(body["policy_note"], GOOD)
        self.assertIn("policy_note_at", body)


if __name__ == "__main__":
    unittest.main()
