"""하루 업데이트(report/update.py)의 판단 부분 시험. 시각·둥지·판정은 지어낸 값이에요.

돌리기: python3 -m unittest discover -s report/tests -t .
"""
import datetime as dt
import unittest

from report.update import last_complete_day, open_nest_ids, verdict_changes

KST = dt.timezone(dt.timedelta(hours=9))


class LastCompleteDayTest(unittest.TestCase):
    def test_after_cutoff_is_today(self):
        self.assertEqual(last_complete_day(dt.datetime(2026, 12, 7, 16, 0, tzinfo=KST)), dt.date(2026, 12, 7))

    def test_before_cutoff_is_yesterday(self):
        self.assertEqual(last_complete_day(dt.datetime(2026, 12, 7, 15, 59, tzinfo=KST)), dt.date(2026, 12, 6))

    def test_utc_input_uses_korean_clock(self):
        # 07:30 UTC = 16:30 KST
        self.assertEqual(last_complete_day(dt.datetime(2026, 12, 7, 7, 30, tzinfo=dt.timezone.utc)), dt.date(2026, 12, 7))
        # 23:00 UTC 12/6 = 08:00 KST 12/7 → 장 전이라 12/6까지
        self.assertEqual(last_complete_day(dt.datetime(2026, 12, 6, 23, 0, tzinfo=dt.timezone.utc)), dt.date(2026, 12, 6))


class OpenNestIdsTest(unittest.TestCase):
    def test_keeps_only_open_and_not_expired(self):
        now = dt.datetime(2026, 12, 7, 0, 0, tzinfo=dt.timezone.utc)
        nests = [
            {"id": 3, "closed_at": None, "closes_at": "2026-12-07T05:38:52+00:00"},
            {"id": 1, "closed_at": None, "closes_at": "2026-12-07T01:06:28.306126+00:00"},
            {"id": 2, "closed_at": "2026-12-06T10:00:00+00:00", "closes_at": "2026-12-07T04:30:00+00:00"},
            {"id": 4, "closed_at": None, "closes_at": "2026-12-06T23:59:59Z"},
            {"id": 5, "closed_at": None, "closes_at": None},
        ]
        self.assertEqual(open_nest_ids(nests, now), [1, 3, 5])


class VerdictChangesTest(unittest.TestCase):
    def test_counts_only_changed_rows(self):
        before = {(10, "K0001"): "insufficient", (10, "K0002"): "none", (11, "K0001"): "up"}
        after = [
            {"statement_id": 10, "stock_id": "K0001", "verdict": "up"},
            {"statement_id": 10, "stock_id": "K0002", "verdict": "none"},
            {"statement_id": 11, "stock_id": "K0001", "verdict": "none"},
            {"statement_id": 12, "stock_id": "K0003", "verdict": "insufficient"},
        ]
        changes = verdict_changes(before, after)
        self.assertEqual(changes, {"insufficient→up": 1, "up→none": 1, "없음→insufficient": 1})


if __name__ == "__main__":
    unittest.main()
