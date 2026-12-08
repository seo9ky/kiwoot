"""둥지 리포트 글 시험. Claude를 부르지 않고 가짜 답으로만 해요. 이름과 글은 지어낸 자리표시예요."""
import asyncio
import json
import unittest
from types import SimpleNamespace

from report.brief import FOOTER, build_facts, check_brief, compose, numbers_in, sectors_to_write, user_message, write_brief

NEST = {"id": 7, "title": "시험 품목 지원 계획", "one_line": "시험 품목 지원을 넓히겠습니다."}
STATEMENT = {"actor": "kr_gov", "published_at": "2026-10-12T01:00:00Z"}
NEST_SECTORS = [{"sector_id": "N01", "sort_no": 0, "match_level": 4}, {"sector_id": "N02", "sort_no": 1, "match_level": None}]
STOCKS = {
    "K1": {"name": "시험전자", "sector_id": "N01", "market_cap": 900},
    "K2": {"name": "시험소재", "sector_id": "N01", "market_cap": 500},
    "K3": {"name": "시험화학", "sector_id": "N02", "market_cap": 100},
}
SIGNALS = [
    {"stock_id": "K2", "cases": 6, "up_count": 1, "down_count": 2, "none_count": 3},
    {"stock_id": "K1", "cases": 8, "up_count": 3, "down_count": 1, "none_count": 4},
    {"stock_id": "K3", "cases": 2, "up_count": 0, "down_count": 0, "none_count": 2},
]
SIMILAR = [{"sector_id": "N01", "rank_no": 1, "title": "시험 품목 지원 검토", "published_at": "2026-05-06T15:30:00Z"}]
DISCLOSURES = [
    {"stock_id": "K1", "kind": "단일판매·공급계약", "title": "시험 공급계약 체결", "summary": "시험전자가 공급 계약을 맺었어요.",
     "relation": "before", "gap_days": 3},
    {"stock_id": "K2", "kind": "유상증자", "title": "시험 유상증자 결정", "summary": None, "relation": "same_day", "gap_days": 0},
]


def facts():
    return build_facts(NEST, STATEMENT, NEST_SECTORS, {"N01": "support", "N02": "burden"},
                       {"N01": "시험 섹터", "N02": "다른 섹터"}, SIMILAR, SIGNALS, STOCKS, DISCLOSURES)


def good(**over):
    a = {"overview": "한국 정부가 시험 품목 지원을 넓히겠다고 했어요.",
         "sectors": [{"sector_id": "N01", "text": "의미가 비슷한 과거 발언과 견줬어요. 시험전자는 8건 중 상승 3 · 하락 1 · 무반응 4였어요."}],
         "disclosures": "시험전자는 발언 3일 전에 공급 계약 공시가 있었어요."}
    a.update(over)
    return a


class FactsTest(unittest.TestCase):
    def test_counts_come_from_signals_only(self):
        f = facts()
        s1, s2 = f["sectors"]
        self.assertEqual((s1["how"], s1["direction"], s1["stocks_total"], s1["stocks_enough"]), ("의미가 비슷한 과거 발언", "지원", 2, 2))
        self.assertEqual(s1["stocks"][0], {"name": "시험전자", "cases": 8, "up": 3, "down": 1, "none": 4})  # 시가총액 큰 것부터
        self.assertEqual(s1["similar"], [{"date": "2026-05-07", "title": "시험 품목 지원 검토"}])        # 한국 날짜
        self.assertEqual((s2["how"], s2["stocks_enough"], s2["stocks"]), ("근거 부족", 0, []))
        self.assertEqual(f["statement"]["date"], "2026-10-12")
        self.assertEqual(sectors_to_write(f), ["N01"])

    def test_only_explained_disclosures(self):
        d = facts()["disclosures"]
        self.assertEqual(len(d), 1)
        self.assertEqual((d[0]["stock"], d[0]["when"]), ("시험전자", "발언 3일 전"))
        self.assertIn("<facts>", user_message(facts()))


class CheckTest(unittest.TestCase):
    def test_good(self):
        parts, why = check_brief(good(), facts())
        self.assertEqual(why, "")
        body = compose(facts(), parts)
        self.assertIn("■ 시험 섹터: 의미가 비슷한", body)
        self.assertIn("■ 다른 섹터: 비슷한 과거 발언이 5건이 안 돼 근거가 부족해요.", body)  # 코드가 붙인 문장
        self.assertIn("[최근 공시]", body)
        self.assertTrue(body.endswith(FOOTER))

    def test_rejects(self):
        n01 = good()["sectors"][0]
        cases = {
            "없는 숫자": good(sectors=[dict(n01, text=n01["text"] + " 상승한 비율은 38%였어요. 하락도 있었어요.")]),
            "쓰지 않는 말": good(overview="앞으로 오를 것으로 전망돼요."),
            "한쪽만": good(sectors=[dict(n01, text="시험전자는 8건 중 상승 3이었어요.")]),
            "섹터": good(sectors=[n01, {"sector_id": "N02", "text": "상승과 하락이 있었어요."}]),
            "섹터 빠짐": good(sectors=[]),
            "느낌표": good(overview="한국 정부가 지원을 넓혀요!"),
            "너무 김": good(overview="가" * 301),
            "모양": "글",
        }
        for want, answer in cases.items():
            self.assertEqual(check_brief(answer, facts())[1], want, want)

    def test_disclosure_text_needs_disclosure_facts(self):
        f = facts()
        f["disclosures"] = []
        self.assertEqual(check_brief(good(), f)[1], "없는 공시")
        parts, why = check_brief(good(disclosures=""), f)
        self.assertEqual(why, "")
        self.assertNotIn("[최근 공시]", compose(f, parts))

    def test_numbers(self):
        self.assertEqual(numbers_in("8건 중 상승 3, 1,234원, 2026-10-12"), {"8", "3", "1234", "2026", "10", "12"})


class FakeClaude:
    def __init__(self, answer, stop="end_turn"):
        self.answer, self.stop, self.calls = answer, stop, []
        self.messages = self

    async def create(self, **kw):
        self.calls.append(kw)
        return SimpleNamespace(stop_reason=self.stop, content=[SimpleNamespace(type="text", text=self.answer)])


class WriteTest(unittest.TestCase):
    def test_ok_and_schema_lists_only_asked_sectors(self):
        fake = FakeClaude(json.dumps(good()))
        body, why = asyncio.run(write_brief(facts(), fake))
        self.assertEqual(why, "")
        self.assertIn("[이번 발언]", body)
        enum = fake.calls[0]["output_config"]["format"]["schema"]["properties"]["sectors"]["items"]["properties"]["sector_id"]["enum"]
        self.assertEqual(enum, ["N01"])

    def test_dropped(self):
        for fake, want in ((FakeClaude("not json"), "JSON 아님"), (FakeClaude("", "refusal"), "거절"),
                           (FakeClaude("", "max_tokens"), "잘림"),
                           (FakeClaude(json.dumps(good(overview="매수를 추천해요."))), "쓰지 않는 말")):
            self.assertEqual(asyncio.run(write_brief(facts(), fake)), (None, want))


if __name__ == "__main__":
    unittest.main()
