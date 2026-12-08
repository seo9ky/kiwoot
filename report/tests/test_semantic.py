"""의미로 비슷한 발언 찾기 시험. 임베딩·BERTScore·Claude는 모두 가짜예요. 글은 자리표시예요."""
import asyncio
import datetime as dt
import json
import unittest
from types import SimpleNamespace

from report.build import match_for
from report.semantic import Candidate, check_verdict, db_rows, filter_candidates, rerank, search_one, verify_message
from report.similar import Stmt, semantic_match

UTC = dt.timezone.utc


def st(i, day, direction="support", role="base", sector="N01", event=None, month=3):
    return Stmt(i, "kr_gov", "trade", "plan", dt.datetime(2026, month, day, 1, tzinfo=UTC), role, {sector: direction}, event)


def bd(s):
    return s.published_at.date()


TARGET = Stmt(100, "us_gov", "trade", "plan", dt.datetime(2026, 3, 28, 1, tzinfo=UTC), "replay", {"N01": "support"}, 100)


class FakeScorer:
    def __init__(self, by_text):
        self.by_text, self.calls = by_text, []

    def score(self, target, texts):
        self.calls.append((target, list(texts)))
        return [self.by_text.get(t.split("\n")[-1], 0.0) for t in texts]


class FakeClaude:
    def __init__(self, answer, stop="end_turn"):
        self.answer, self.stop, self.calls = answer, stop, []
        self.messages = self

    async def create(self, **kw):
        self.calls.append(kw)
        if isinstance(self.answer, Exception):
            raise self.answer
        return SimpleNamespace(stop_reason=self.stop, content=[SimpleNamespace(type="text", text=self.answer)])


def rows_of(ids):
    return {i: {"id": i, "title": f"제목{i}", "korean_text": f"글{i}", "original_text": ""} for i in ids}


class FilterTest(unittest.TestCase):
    def test_rules(self):
        hist = [
            st(1, 2), st(2, 3),
            st(3, 4, direction="burden"),          # 방향이 다름
            st(4, 5, role="replay"),               # 근거용이 아님
            st(5, 28),                             # 기준일이 같음(앞서지 않음)
            st(6, 6, event=1),                     # 이벤트 대표가 아님
            st(7, 7, event=100),                   # 대상과 같은 이벤트
            st(8, 8, sector="N02"),                # 그 섹터가 없음
            st(9, 9),                              # 코사인이 낮음
        ]
        found = [(i, 0.9 - i * 0.01) for i in range(1, 9)] + [(9, 0.2), (999, 0.99)]
        got = filter_candidates(TARGET, "N01", found, hist, bd, cos_min=0.5)
        self.assertEqual([c.stmt.id for c in got], [1, 2])

    def test_rerank_threshold_order_and_keep(self):
        cands = [Candidate(st(i, i), 0.9) for i in (1, 2, 3, 4)]
        got = rerank(cands, [0.85, 0.79, 0.95, 0.9], bert_min=0.8, keep=2)
        self.assertEqual([(c.stmt.id, c.bertscore) for c in got], [(3, 0.95), (4, 0.9)])
        with self.assertRaises(ValueError):
            rerank(cands, [0.9])


class VerdictTest(unittest.TestCase):
    def test_both_must_be_true_and_missing_is_false(self):
        answer = {"items": [{"id": 1, "same_target": True, "same_direction": True},
                            {"id": 2, "same_target": True, "same_direction": False}]}
        self.assertEqual(check_verdict(answer, [1, 2, 3]), ({1: True, 2: False, 3: False}, ""))

    def test_rejects(self):
        ok = {"id": 1, "same_target": True, "same_direction": True}
        self.assertEqual(check_verdict({"items": [dict(ok, id=9)]}, [1])[1], "없는 id")
        self.assertEqual(check_verdict({"items": [ok, ok]}, [1])[1], "id 겹침")
        self.assertEqual(check_verdict({"items": [dict(ok, same_target="yes")]}, [1])[1], "값")
        self.assertEqual(check_verdict({"items": [dict(ok, id=True)]}, [1])[1], "없는 id")
        self.assertEqual(check_verdict([], [1])[1], "모양")

    def test_message_wraps_texts(self):
        msg = verify_message(rows_of([100])[100], "시험 섹터", "burden", [rows_of([1])[1]])
        self.assertIn("<target>제목100\n글100</target>", msg)
        self.assertIn('<past id="1">제목1\n글1</past>', msg)
        self.assertIn("부담", msg)


class SearchOneTest(unittest.TestCase):
    def run_one(self, claude, scores=None, found=None):
        hist = [st(i, i) for i in range(1, 8)]
        scorer = FakeScorer(scores or {f"글{i}": 0.9 - i * 0.01 for i in range(1, 8)})
        found = found if found is not None else [(i, 0.8) for i in range(1, 8)]
        return asyncio.run(search_one(TARGET, "N01", "시험 섹터", hist + [TARGET], bd, found, rows_of, scorer, claude)), scorer

    def test_three_steps(self):
        answer = {"items": [{"id": i, "same_target": i != 3, "same_direction": True} for i in range(1, 7)]}
        claude = FakeClaude(json.dumps(answer))
        result, scorer = self.run_one(claude, scores={**{f"글{i}": 0.9 - i * 0.01 for i in range(1, 7)}, "글7": 0.5})
        self.assertEqual((result.candidates, result.reranked, result.kept, result.failed), (7, 6, 5, ""))
        self.assertEqual([c.stmt.id for c in result.rows], [1, 2, 3, 4, 5, 6])  # BERTScore가 높은 것부터
        self.assertEqual([c.verified for c in result.rows], [True, True, False, True, True, True])
        self.assertEqual(scorer.calls[0][0], "제목100\n글100")
        call = claude.calls[0]
        self.assertEqual(call["output_config"]["format"]["type"], "json_schema")
        similar, run = db_rows(result)
        self.assertEqual([r["rank_no"] for r in similar], [1, 2, 3, 4, 5, 6])
        self.assertEqual((run["candidates"], run["reranked"], run["kept"]), (7, 6, 5))

    def test_no_candidates_is_recorded_without_claude(self):
        claude = FakeClaude("{}")
        result, _ = self.run_one(claude, found=[])
        self.assertEqual((result.candidates, result.kept, result.failed, claude.calls), (0, 0, "", []))
        self.assertEqual(db_rows(result)[0], [])

    def test_bad_answer_is_not_saved(self):
        for claude, want in ((FakeClaude("not json"), "JSON 아님"), (FakeClaude("", stop="refusal"), "거절"),
                             (FakeClaude(json.dumps({"items": [{"id": 999, "same_target": True, "same_direction": True}]})), "없는 id")):
            result, _ = self.run_one(claude)
            self.assertEqual(result.failed, want)

    def test_auth_error_goes_up(self):
        AuthenticationError = type("AuthenticationError", (Exception,), {})
        with self.assertRaises(AuthenticationError):
            self.run_one(FakeClaude(AuthenticationError()))


class MatchTest(unittest.TestCase):
    def test_semantic_result_is_level4_with_five_days(self):
        hist = [st(i, i) for i in range(1, 8)]
        m = semantic_match(TARGET, "N01", [7, 3, 1, 2, 5], hist, bd)
        self.assertEqual((m.level, m.days, [s.id for s in m.statements]), (4, 5, [7, 3, 1, 2, 5]))
        self.assertIsNone(semantic_match(TARGET, "N01", [1, 2, 3, 4], hist, bd).level)

    def test_semantic_result_is_guarded_again(self):
        hist = [st(i, i) for i in range(1, 6)] + [st(6, 6, role="replay"), st(7, 29), st(8, 8, event=1)]
        m = semantic_match(TARGET, "N01", [1, 2, 3, 4, 6, 7, 8], hist, bd)
        self.assertEqual((m.level, m.widest_days), (None, 4))  # 6·7·8은 규칙에 걸려 빠져요

    def test_match_for_prefers_semantic_run_even_when_empty(self):
        hist = [st(i, i) for i in range(1, 8)]
        self.assertEqual(match_for(TARGET, "N01", hist, bd, None).level, 2)             # 유형 라벨 방식(인물을 넓힘)
        self.assertEqual(match_for(TARGET, "N01", hist, bd, {}).level, 2)               # 찾아 본 기록이 없음
        self.assertIsNone(match_for(TARGET, "N01", hist, bd, {(100, "N01"): []}).level)  # 찾아 봤는데 0건 → 근거 부족
        self.assertEqual(match_for(TARGET, "N01", hist, bd, {(100, "N01"): [1, 2, 3, 4, 5]}).level, 4)

    def test_label_method_skips_event_members(self):
        hist = [st(i, i) for i in range(1, 5)] + [st(5, 5, event=1), st(6, 6, event=100)]
        from report.similar import find_similar
        self.assertIsNone(find_similar(TARGET, "N01", hist, bd).level)  # 대표가 아닌 5, 같은 이벤트인 6은 세지 않아요


if __name__ == "__main__":
    unittest.main()
