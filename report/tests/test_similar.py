"""비슷한 과거 발언 찾기 시험. 발언은 지어낸 유형만 있어요(글 없음)."""
import datetime as dt
import unittest

from report.similar import Stmt, find_similar

UTC = dt.timezone.utc


def st(i, day, topic="trade", stage="plan", actor="kr_gov", direction="support", role="base", sector="N01"):
    return Stmt(i, actor, topic, stage, dt.datetime(2026, 3, day, 1, 0, tzinfo=UTC), role, {sector: direction})


def bd(s):
    return s.published_at.date()


TARGET = Stmt(100, "kr_gov", "trade", "plan", dt.datetime(2026, 3, 28, 1, 0, tzinfo=UTC), "replay", {"N01": "support"})


class SimilarTest(unittest.TestCase):
    def test_level0_when_five_days(self):
        hist = [st(i, i) for i in range(1, 6)]
        m = find_similar(TARGET, "N01", hist, bd)
        self.assertEqual((m.level, m.days), (0, 5))
        self.assertEqual([s.id for s in m.statements], [5, 4, 3, 2, 1])  # 최근 것부터

    def test_widens_stage_then_actor_then_topic(self):
        base = [st(i, i) for i in range(1, 3)]                                   # 0단계 2일
        stage = [st(10 + i, 5 + i, stage="mention") for i in range(3)]            # +3 → 1단계 5일
        self.assertEqual(find_similar(TARGET, "N01", base + stage, bd).level, 1)
        actor = [st(20 + i, 5 + i, stage="mention", actor="us_gov") for i in range(3)]
        self.assertEqual(find_similar(TARGET, "N01", base + actor, bd).level, 2)
        topic = [st(30 + i, 5 + i, topic="finance", actor="us_gov") for i in range(3)]
        self.assertEqual(find_similar(TARGET, "N01", base + topic, bd).level, 3)

    def test_direction_and_sector_never_widen(self):
        other_dir = [st(i, i, direction="burden") for i in range(1, 10)]
        other_sec = [st(20 + i, i, sector="N02") for i in range(1, 10)]
        m = find_similar(TARGET, "N01", other_dir + other_sec, bd)
        self.assertEqual((m.level, m.days, m.statements), (None, 0, ()))

    def test_same_day_counts_once(self):
        hist = [st(i, 1 + i % 4) for i in range(10)]  # 10건이지만 기준일 4개
        m = find_similar(TARGET, "N01", hist, bd)
        self.assertIsNone(m.level)
        self.assertEqual(m.widest_days, 4)

    def test_only_base_and_only_earlier_days(self):
        replay = [st(i, i, role="replay") for i in range(1, 8)]
        later = [st(20 + i, 28 + (i % 2), ) for i in range(4)]  # 같은 날(28일)·뒤
        same_day_earlier_time = [Stmt(30, "kr_gov", "trade", "plan", dt.datetime(2026, 3, 28, 0, 0, tzinfo=UTC), "base", {"N01": "support"})]
        m = find_similar(TARGET, "N01", replay + later + same_day_earlier_time + [st(1, 1)], bd)
        self.assertIsNone(m.level)
        self.assertEqual(m.widest_days, 1)  # 3월 1일 하나만

    def test_target_without_sector(self):
        with self.assertRaises(ValueError):
            find_similar(TARGET, "N09", [], bd)


if __name__ == "__main__":
    unittest.main()
