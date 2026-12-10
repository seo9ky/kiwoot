"""report/similar_compare.py 시험: 지어낸 발언 · 벡터 · 답(자리표시 글)."""
import datetime as dt
import unittest

from report.similar import Stmt
from report.similar_compare import cosine, decide, parse_same, pool_for, signal_diff, top_k


def stmt(i, day, sectors, role="base", topic="trade"):
    return Stmt(i, "kr_gov", topic, "plan", dt.datetime(2026, 1, day, 1, 0, tzinfo=dt.timezone.utc), role, sectors)


def bd(s):
    return s.published_at.date()


class PoolTest(unittest.TestCase):
    def test_same_sector_direction_base_and_earlier(self):
        target = stmt(100, 20, {"N01": "support"}, role="replay")
        history = [
            target,
            stmt(1, 5, {"N01": "support"}),
            stmt(2, 5, {"N01": "burden"}),            # 방향 다름
            stmt(3, 5, {"N02": "support"}),           # 섹터 다름
            stmt(4, 5, {"N01": "support"}, "replay"),  # 근거용 아님
            stmt(5, 20, {"N01": "support"}),          # 같은 기준일
            stmt(6, 25, {"N01": "support"}),          # 뒤
        ]
        self.assertEqual([s.id for s in pool_for(target, "N01", history, bd)], [1])


class TopKTest(unittest.TestCase):
    def test_cosine_order_then_recent(self):
        pool = [stmt(1, 1, {}), stmt(2, 2, {}), stmt(3, 3, {})]
        vec = {1: [1.0, 0.0], 2: [0.0, 1.0], 3: [1.0, 0.0]}
        got = top_k([1.0, 0.0], pool, vec, k=2)
        self.assertEqual([s.id for s in got], [3, 1])

    def test_cosine_zero_vector(self):
        self.assertEqual(cosine([0.0, 0.0], [1.0, 0.0]), 0.0)


class DecideTest(unittest.TestCase):
    def test_new_when_five_days(self):
        target = stmt(100, 28, {"N01": "support"}, role="replay")
        confirmed = [stmt(i, i, {"N01": "support"}) for i in range(1, 6)]
        m, is_new = decide(target, "N01", confirmed + [target], confirmed, bd)
        self.assertTrue(is_new)
        self.assertEqual(m.days, 5)
        self.assertEqual(m.statements[0].id, 5)

    def test_same_day_counts_once_then_falls_back(self):
        target = stmt(100, 28, {"N01": "support"}, role="replay")
        confirmed = [stmt(i, 3, {"N01": "support"}) for i in range(1, 7)]  # 기준일 1개
        history = [stmt(10 + d, d, {"N01": "support"}, topic="other") for d in range(1, 6)] + [target]
        m, is_new = decide(target, "N01", history, confirmed, bd)
        self.assertFalse(is_new)
        self.assertEqual(m.level, 3)  # 지금 방식: 주제까지 넓혀 섹터 · 방향만
        self.assertEqual(m.days, 5)


class ParseTest(unittest.TestCase):
    def test_keeps_numbers_in_range(self):
        self.assertEqual(parse_same('{"same": [3, 1, 3, 9, "2"]}', 5), [1, 3])

    def test_bad_shape(self):
        self.assertIsNone(parse_same("not json", 5))
        self.assertIsNone(parse_same('{"other": []}', 5))


class DiffTest(unittest.TestCase):
    def test_changed_and_missing(self):
        now = [{"stock_id": "K1", "cases": 5, "up_count": 1, "down_count": 1, "none_count": 3}]
        new = [{"stock_id": "K1", "cases": 5, "up_count": 1, "down_count": 1, "none_count": 3},
               {"stock_id": "K2", "cases": 6, "up_count": 2, "down_count": 0, "none_count": 4}]
        got = signal_diff(now, new)
        self.assertFalse(got[0]["changed"])
        self.assertTrue(got[1]["changed"])
        self.assertIsNone(got[1]["now_cases"])


if __name__ == "__main__":
    unittest.main()
