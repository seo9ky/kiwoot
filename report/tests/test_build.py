"""둥지 리포트 만들기 시험. DB·키움을 부르지 않아요. 가격·발언은 지어낸 값이에요."""
import datetime as dt
import unittest

from report.build import Calendar, Engine, US_CLOSE, US_TZ, candidates, coverage, nest_rows, react, Prices
from report.reaction import Reaction
from report.similar import Match, Stmt

KST = dt.timezone(dt.timedelta(hours=9))


def weekdays(start, n):
    out, d = [], start
    while len(out) < n:
        if d.weekday() < 5:
            out.append(d)
        d += dt.timedelta(days=1)
    return out


class CalendarTest(unittest.TestCase):
    def test_known_then_approx(self):
        known = weekdays(dt.date(2026, 11, 2), 5)  # 11/2~11/6
        cal = Calendar.build(known, dt.date(2026, 11, 12))
        self.assertEqual(cal.approx_from, dt.date(2026, 11, 7))
        self.assertEqual(cal.days[5:], [dt.date(2026, 11, 9), dt.date(2026, 11, 10), dt.date(2026, 11, 11), dt.date(2026, 11, 12)])
        # 장 마감(15:30) 뒤 발언 → 다음 거래일
        self.assertEqual(cal.base_date(dt.datetime(2026, 11, 3, 16, 0, tzinfo=KST)), dt.date(2026, 11, 4))
        self.assertEqual(cal.base_date(dt.datetime(2026, 11, 3, 10, 0, tzinfo=KST)), dt.date(2026, 11, 3))

    def test_no_reaction_on_approx_days(self):
        cal = Calendar.build(weekdays(dt.date(2026, 11, 2), 5), dt.date(2026, 11, 12))
        r = react(Prices({}), {}, cal, dt.date(2026, 11, 10), ())
        self.assertEqual(r.verdict, "insufficient")


def stmt(i, sector="N01", direction="support", role="base", day=1):
    return Stmt(i, "kr_gov", "trade", "plan", dt.datetime(2026, 3, day, 1, tzinfo=dt.timezone.utc), role, {sector: direction})


class NestRowsTest(unittest.TestCase):
    def test_rows(self):
        hist = tuple(stmt(i, day=i) for i in range(1, 7))
        found = Match("N01", 1, tuple(reversed(hist)), 6, 6)
        none = Match("N02", None, (), 0, 2)
        stocks = {"N01": [{"id": "K1"}, {"id": "K2"}], "N02": [{"id": "K9"}]}
        verdicts = {"K1": ["up", "up", "down", "none", "none", "excluded"], "K2": ["insufficient"] * 6}

        def reaction_of(stock, day, sector):
            return Reaction(day, verdicts[stock["id"]][day.day - 1])

        sectors, similar, signals = nest_rows(7, [none, found], stocks, reaction_of, lambda s, market: s.published_at.date())
        self.assertEqual(sectors, [
            {"nest_id": 7, "sector_id": "N01", "sort_no": 0, "match_level": 1},
            {"nest_id": 7, "sector_id": "N02", "sort_no": 1, "match_level": None},
        ])
        self.assertEqual([r["statement_id"] for r in similar], [6, 5, 4, 3, 2, 1])
        self.assertEqual(signals, [
            {"nest_id": 7, "stock_id": "K1", "cases": 5, "up_count": 2, "down_count": 1, "none_count": 2},
            {"nest_id": 7, "stock_id": "K2", "cases": 0, "up_count": 0, "down_count": 0, "none_count": 0},
        ])  # 근거 부족 섹터(N02)의 종목 줄은 만들지 않아요


class CoverageTest(unittest.TestCase):
    def test_counts_only(self):
        cal = Calendar.build([], dt.date(2026, 4, 30))
        hist = [stmt(i, day=2 + i) for i in range(5)]  # 3/2~3/6 평일 5일
        target = Stmt(99, "kr_gov", "trade", "plan", dt.datetime(2026, 3, 20, 1, tzinfo=dt.timezone.utc), "replay", {"N01": "support", "N02": "burden"})
        lines = coverage(hist + [target], cal)
        self.assertIn("replay 발언 1건(섹터 있음) · 발언·섹터 짝 2개", lines[0])
        self.assertIn("0단계(모두 같음)에서 찾음 1", lines[1])
        self.assertIn("근거 부족(3단계까지 5건 미만) 1", lines[5])
        self.assertIn("근거 있는 섹터가 하나라도 있는 발언 1 / 1", lines[6])


class CandidatesTest(unittest.TestCase):
    def test_order_and_counts(self):
        cal = Calendar.build([], dt.date(2026, 4, 30))
        hist = [stmt(i, day=2 + i) for i in range(5)]  # 3/2~3/6 근거 5개(N01·support)
        good = Stmt(90, "kr_gov", "trade", "plan", dt.datetime(2026, 3, 20, 1, tzinfo=dt.timezone.utc), "replay", {"N01": "support", "N02": "burden"})
        weak = Stmt(91, "kr_gov", "trade", "plan", dt.datetime(2026, 3, 25, 1, tzinfo=dt.timezone.utc), "replay", {"N02": "burden"})
        stocks = {"N01": [{"id": "K1"}, {"id": "K2"}], "N02": [{"id": "K9"}]}

        def reaction_of(stock, day, sector):
            return Reaction(day, "none" if stock["id"] == "K1" else "insufficient")

        rows = candidates(hist + [good, weak], cal, stocks, reaction_of)
        self.assertEqual([r["statement_id"] for r in rows], [90, 91])
        self.assertEqual((rows[0]["sectors_found"], rows[0]["sectors"], rows[0]["levels"], rows[0]["stocks_enough"]), (1, 2, [0], 1))
        self.assertEqual((rows[1]["sectors_found"], rows[1]["stocks_enough"]), (0, 0))


if __name__ == "__main__":
    unittest.main()


class UsMarketTest(unittest.TestCase):
    """미국 종목(12/10): 시장마다 기준일 · 지수가 달라요. 지어낸 시각 · 날짜 · 가격."""

    def test_us_calendar_base_date(self):
        days = [dt.date(2026, 12, 7), dt.date(2026, 12, 8), dt.date(2026, 12, 9)]
        cal = Calendar.build(days, dt.date(2026, 12, 9), US_CLOSE, US_TZ)
        # 한국시간 12/8 22:00 = 뉴욕 12/8 08:00 → 장 마감 전이라 미국 기준일은 12/8
        t = dt.datetime(2026, 12, 8, 13, 0, tzinfo=dt.timezone.utc)
        self.assertEqual(cal.base_date(t), dt.date(2026, 12, 8))
        # 뉴욕 12/8 17:00(마감 뒤) → 다음 거래일 12/9
        t = dt.datetime(2026, 12, 8, 22, 0, tzinfo=dt.timezone.utc)
        self.assertEqual(cal.base_date(t), dt.date(2026, 12, 9))

    def test_nest_rows_days_per_market(self):
        hist = tuple(stmt(i, day=i) for i in range(1, 7))
        found = Match("N01", 1, hist, 6, 6)
        stocks = {"N01": [{"id": "K1", "market": "국내"}, {"id": "U1", "market": "해외"}]}
        seen = {"K1": [], "U1": []}

        def reaction_of(stock, day, sector):
            seen[stock["id"]].append(day)
            return Reaction(day, "none")

        def base_date_of(s, market):
            d = s.published_at.date()
            return d + dt.timedelta(days=10) if market == "해외" else d  # 미국 기준일을 일부러 다르게

        _, _, signals = nest_rows(1, [found], stocks, reaction_of, base_date_of)
        self.assertEqual(seen["K1"][0], hist[0].published_at.date())
        self.assertEqual(seen["U1"][0], hist[0].published_at.date() + dt.timedelta(days=10))
        self.assertEqual([x["cases"] for x in signals], [6, 6])

    def test_engine_uses_spy_for_us(self):
        kr = Calendar.build([dt.date(2026, 12, 1)], dt.date(2026, 12, 3))
        index = {"KOSPI": {dt.date(2026, 12, 1): 1.0}, "KOSDAQ": {}, "SPY": {dt.date(2026, 12, 1): 2.0}}
        engine = Engine(None, [], kr, index)
        self.assertIs(engine.index_of({"market": "해외", "kiwoom_market": "NASDAQ"}), index["SPY"])
        self.assertIs(engine.index_of({"market": "국내", "kiwoom_market": "코스피"}), index["KOSPI"])
        self.assertEqual(engine.cals["해외"].tz, US_TZ)
        self.assertEqual(engine.cals["해외"].days[0], dt.date(2026, 12, 1))

    def test_engine_without_spy_is_approx(self):
        kr = Calendar.build([dt.date(2026, 12, 1)], dt.date(2026, 12, 3))
        engine = Engine(None, [], kr, {"KOSPI": {}, "KOSDAQ": {}})
        self.assertIsNotNone(engine.cals["해외"].approx_from)  # SPY가 없으면 모두 어림 → 판정하지 않아요
