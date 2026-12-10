"""지난 발언으로 닫힌 둥지 만들기(report/past_nests.py) 시험. 발언 · 시각 · 글은 지어낸 값이고 DB · Claude는 가짜예요.

돌리기: python3 -m unittest discover -s report/tests -t .
"""
import datetime as dt
import unittest

from report.past_nests import as_of, clip_end, kst_range, period, run, targets
from report.same_event import Post

T0 = dt.datetime(2026, 3, 2, 0, 0, tzinfo=dt.timezone.utc)


def row(sid, hours=0, topic="trade", sectors=("N01",), actor="kr_gov", stage="plan", text=None):
    return {"id": sid, "topic": topic, "actor": actor, "stage": stage,
            "published_at": (T0 + dt.timedelta(hours=hours)).isoformat(),
            "title": f"제목 {sid}", "one_line": f"요약 {sid}",
            "original_text": text if text is not None else f"자리표시 {sid} " + "글" * sid,
            "statement_sectors": [{"sector_id": s} for s in sectors]}


def post(sid, hours=0, **kw):
    return targets([row(sid, hours, **kw)], [])[0]


class TargetsTest(unittest.TestCase):
    def test_classified_with_sectors_without_nest_in_time_order(self):
        rows = [row(3, hours=5), row(1, hours=9), row(2, topic=None), row(4, sectors=()), row(5, hours=1)]
        self.assertEqual([p.id for p in targets(rows, has_nest=[5])], [3, 1])

    def test_clip_end(self):
        lo, hi = kst_range(dt.date(2026, 12, 9), dt.date(2026, 12, 9))
        now = dt.datetime(2026, 12, 10, 16, 0, tzinfo=dt.timezone(dt.timedelta(hours=9)))
        self.assertEqual(clip_end(lo, hi, now), now - dt.timedelta(hours=24))
        self.assertEqual(clip_end(lo, hi, now + dt.timedelta(days=2)), hi)
        self.assertIsNone(clip_end(lo, hi, lo + dt.timedelta(hours=23)))

    def test_kst_range(self):
        lo, hi = kst_range(dt.date(2026, 1, 1), dt.date(2026, 9, 30))
        self.assertEqual(lo.isoformat(), "2026-01-01T00:00:00+09:00")
        self.assertEqual(hi.isoformat(), "2026-10-01T00:00:00+09:00")

    def test_period_defaults_to_24h_ago_and_includes_replay_months(self):
        now = dt.datetime(2026, 12, 9, 3, 0, tzinfo=dt.timezone.utc)
        lo, hi = period(dt.date(2026, 1, 1), None, now)
        self.assertEqual(lo.isoformat(), "2026-01-01T00:00:00+09:00")
        self.assertEqual(hi, now - dt.timedelta(hours=24))
        lo, hi = period(dt.date(2026, 10, 1), dt.date(2026, 12, 7), now)
        self.assertEqual(hi.isoformat(), "2026-12-08T00:00:00+09:00")
        # 끝 날을 가깝게 줘도 멈추지 않고 24시간 전으로 잘라요(12/10)
        lo, hi = period(dt.date(2026, 10, 1), dt.date(2026, 12, 8), now)
        self.assertEqual(hi, now - dt.timedelta(hours=24))
        self.assertIsNone(period(dt.date(2026, 12, 9), None, now))


class AsOfTest(unittest.TestCase):
    def test_open_only_within_24h_and_earlier_only(self):
        peers = [post(1, hours=0), post(2, hours=30), post(3, hours=50)]
        got = {p.id: p.is_open for p in as_of(peers, T0 + dt.timedelta(hours=40))}
        self.assertEqual(got, {1: False, 2: True})


class RunTest(unittest.TestCase):
    def test_skips_same_event_and_thin_and_makes_rest(self):
        text = "자리표시 발표 문장입니다 " * 4
        cands = [post(1, hours=0, text=text), post(2, hours=3, text=text),
                 post(3, hours=5, sectors=("N02",)), post(4, hours=6, sectors=("N03",))]
        made = []

        def make(sid):
            made.append(sid)
            return 100 + sid

        got = run(cands, [], count_rows=lambda sid: 0 if sid == 4 else 7, make=make,
                  ask=lambda a, b: False, log=lambda _: None)
        self.assertEqual(got["made"], [1, 3])
        self.assertEqual(got["same"], [2])
        self.assertEqual(got["thin"], [4])
        self.assertEqual(made, [1, 3])

    def test_repeat_after_close_needs_stage_up(self):
        yes = lambda a, b: True  # noqa: E731
        cands = [post(1, hours=0, stage="plan"), post(2, hours=30, stage="plan"), post(3, hours=40, stage="confirmed")]
        got = run(cands, [], count_rows=lambda sid: 5, make=lambda sid: sid, ask=yes, log=lambda _: None)
        self.assertEqual(got["made"], [1, 3])
        self.assertEqual(got["same"], [2])

    def test_dry_run_and_limit(self):
        cands = [post(1, sectors=("N01",)), post(2, hours=1, sectors=("N02",)), post(3, hours=2, sectors=("N03",))]
        got = run(cands, [], count_rows=lambda sid: 5, make=None, ask=None, limit=2, log=lambda _: None)
        self.assertEqual(got["made"], [1, 2])

    def test_failed_make_is_reported(self):
        got = run([post(1)], [], count_rows=lambda sid: 5, make=lambda sid: None, ask=None, log=lambda _: None)
        self.assertEqual(got["failed"], [1])


if __name__ == "__main__":
    unittest.main()
