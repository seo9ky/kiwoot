"""백테스트 점검 시험. DB·키움을 부르지 않아요. 발언·판정은 지어낸 값이에요."""
import datetime as dt
import unittest
from collections import Counter

from report.backtest import backtest_rows, lean_of, lean_table, move_bucket, report_lines, same_way
from report.build import Calendar
from report.reaction import Reaction
from report.similar import Stmt

UTC = dt.timezone.utc


def base(i, day):
    return Stmt(i, "kr_gov", "trade", "plan", dt.datetime(2026, 3, day, 1, tzinfo=UTC), "base", {"N01": "support"})


def replay(i, day, sectors=None):
    return Stmt(i, "kr_gov", "trade", "plan", dt.datetime(2026, 4, day, 1, tzinfo=UTC), "replay", sectors or {"N01": "support"})


class BacktestTest(unittest.TestCase):
    def setUp(self):
        self.cal = Calendar.build([], dt.date(2026, 5, 31))
        self.hist = [base(i, d) for i, d in enumerate((2, 3, 4, 5, 6), 1)]  # 3/2~3/6 기준일 5개
        self.stocks = {"N01": [{"id": "K1"}, {"id": "K2"}, {"id": "K3"}], "N02": [{"id": "K9"}]}
        # 과거(3월): K1은 상승 3·하락 1·무반응 1, K2는 모두 무반응, K3는 근거 부족(사례 0)
        past = {"K1": ["up", "up", "up", "down", "none"], "K2": ["none"] * 5, "K3": ["insufficient"] * 5}
        # 실제(4월): K1 상승, K2 하락, K3 상승
        now = {"K1": "up", "K2": "down", "K3": "up", "K9": "up"}

        def reaction_of(stock, day, sector):
            if day.month == 3:
                return Reaction(day, past[stock["id"]][day.day - 2])
            return Reaction(day, now[stock["id"]])

        self.reaction_of = reaction_of

    def test_rows_and_tables(self):
        rows, skipped = backtest_rows(self.hist + [replay(90, 7)], self.cal, self.stocks, self.reaction_of)
        self.assertEqual([(r["stock_id"], r["actual"], r["up_count"], r["down_count"]) for r in rows],
                         [("K1", "up", 3, 1), ("K2", "down", 0, 0)])  # K3는 과거 사례 5건 미만이라 빠짐
        self.assertEqual(skipped, Counter())
        table = lean_table(rows)
        self.assertEqual(table["up_lean"]["up"], 1)
        self.assertEqual(table["even"]["down"], 1)
        self.assertEqual(same_way(rows), (1, 1))  # 쏠림이 있던 움직임 1줄(K1), 방향 같음

    def test_same_stock_same_day_counted_once(self):
        stmts = self.hist + [replay(90, 7), replay(91, 7)]  # 같은 날 두 발언
        rows, _ = backtest_rows(stmts, self.cal, self.stocks, self.reaction_of)
        self.assertEqual(len(rows), 2)

    def test_sector_without_evidence_skipped(self):
        rows, _ = backtest_rows(self.hist + [replay(92, 8, {"N02": "burden"})], self.cal, self.stocks, self.reaction_of)
        self.assertEqual(rows, [])

    def test_actual_insufficient_is_skipped(self):
        def reaction_of(stock, day, sector):
            r = self.reaction_of(stock, day, sector)
            return Reaction(day, "excluded") if day.month == 4 and stock["id"] == "K2" else r

        rows, skipped = backtest_rows(self.hist + [replay(90, 7)], self.cal, self.stocks, reaction_of)
        self.assertEqual([r["stock_id"] for r in rows], ["K1"])
        self.assertEqual(skipped, Counter({"excluded": 1}))

    def test_helpers_and_lines(self):
        self.assertEqual((lean_of(2, 1), lean_of(1, 2), lean_of(1, 1)), ("up_lean", "down_lean", "even"))
        self.assertEqual((move_bucket(0, 0, 5), move_bucket(1, 0, 10), move_bucket(1, 1, 5)), ("0%", "1~19%", "20% 이상"))
        rows, skipped = backtest_rows(self.hist + [replay(90, 7)], self.cal, self.stocks, self.reaction_of)
        text = "\n".join(report_lines(rows, skipped))
        self.assertIn("견준 줄 2개", text)
        self.assertIn("과거 쏠림과 방향이 같은 줄: 1 / 1", text)
        for word in ("확률", "예측", "추천"):  # 화면 말이 아니어도 결과 글에 남기지 않아요(주의 문장만 예외)
            self.assertLessEqual(text.count(word), 1 if word == "확률" else 0)


if __name__ == "__main__":
    unittest.main()
