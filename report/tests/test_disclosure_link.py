"""둥지에 공시 붙이기 시험. 시각과 번호는 지어낸 것이에요."""
import datetime as dt
import unittest

from report.disclosure import link

UTC = dt.timezone.utc
SEOUL, NEW_YORK = "Asia/Seoul", "America/New_York"
# 발언: 2026-03-10 10:00 한국시간(= 01:00 UTC)
STATEMENT = dt.datetime(2026, 3, 10, 1, 0, tzinfo=UTC)


def d(i, when, precision="date"):
    return {"id": i, "disclosed_at": when, "time_precision": precision}


def kst_day(month, day):
    """그날 한국시간 0시(DART 줄의 모양)."""
    return (dt.datetime(2026, month, day, tzinfo=dt.timezone(dt.timedelta(hours=9)))).astimezone(UTC).isoformat()


class PickTest(unittest.TestCase):
    def test_latest_before(self):
        got = link.pick(STATEMENT, "time", [d(1, kst_day(3, 2)), d(2, kst_day(3, 6)), d(3, kst_day(2, 20))], SEOUL)
        self.assertEqual(got, {"disclosure_id": 2, "relation": "before", "gap_days": 4, "gap_minutes": None})

    def test_same_day_is_marked(self):
        got = link.pick(STATEMENT, "time", [d(1, kst_day(3, 6)), d(2, kst_day(3, 10))], SEOUL)
        self.assertEqual((got["disclosure_id"], got["relation"], got["gap_days"]), (2, "same_day", 0))

    def test_after_statement_day_not_used(self):
        self.assertIsNone(link.pick(STATEMENT, "time", [d(1, kst_day(3, 11))], SEOUL))

    def test_lookback_limit(self):
        old = (STATEMENT - dt.timedelta(days=link.LOOKBACK_DAYS + 1)).isoformat()
        edge = (STATEMENT - dt.timedelta(days=link.LOOKBACK_DAYS)).isoformat()
        self.assertIsNone(link.pick(STATEMENT, "time", [d(1, old, "time")], SEOUL))
        self.assertEqual(link.pick(STATEMENT, "time", [d(1, edge, "time")], SEOUL)["gap_days"], link.LOOKBACK_DAYS)

    def test_several_same_day_takes_latest(self):
        a = d(1, "2026-03-09T16:00:00+00:00", "time")   # 한국 3월 10일 01:00
        b = d(2, "2026-03-10T00:30:00+00:00", "time")   # 한국 3월 10일 09:30
        c = d(3, "2026-03-10T05:00:00+00:00", "time")   # 한국 3월 10일 14:00 (발언 뒤, 같은 날)
        got = link.pick(STATEMENT, "time", [a, b, c], SEOUL)
        self.assertEqual((got["disclosure_id"], got["relation"], got["gap_minutes"]), (3, "same_day", None))
        got = link.pick(STATEMENT, "time", [a, b], SEOUL)
        self.assertEqual((got["disclosure_id"], got["relation"], got["gap_minutes"]), (2, "same_day", 30))

    def test_gap_minutes_only_when_both_have_time(self):
        before = d(1, "2026-03-09T23:00:00+00:00", "time")   # 발언 2시간 전
        self.assertEqual(link.pick(STATEMENT, "time", [before], SEOUL)["gap_minutes"], 120)
        self.assertIsNone(link.pick(STATEMENT, "date", [before], SEOUL)["gap_minutes"])
        self.assertIsNone(link.pick(STATEMENT, "time", [d(1, "2026-03-09T23:00:00+00:00", "date")], SEOUL)["gap_minutes"])

    def test_market_date_differs_by_zone(self):
        # 공시 2026-03-09 22:00 UTC = 뉴욕 3월 9일 18:00, 한국 3월 10일 07:00. 발언은 뉴욕 3월 9일 21:00, 한국 3월 10일 10:00.
        x = d(1, "2026-03-09T22:00:00+00:00", "time")
        self.assertEqual(link.pick(STATEMENT, "time", [x], NEW_YORK)["relation"], "same_day")
        y = d(2, "2026-03-09T03:00:00+00:00", "time")   # 뉴욕 3월 8일 23:00, 한국 3월 9일 12:00
        self.assertEqual(link.pick(STATEMENT, "time", [y], NEW_YORK)["gap_days"], 1)
        self.assertEqual(link.pick(STATEMENT, "time", [y], SEOUL)["gap_days"], 1)


class NestRowsTest(unittest.TestCase):
    def test_rows_per_stock(self):
        stocks = [{"id": "U9001", "market": "해외"}, {"id": "K9001", "market": "국내"}, {"id": "K9002", "market": "국내"}]
        by_stock = {
            "K9001": [d(1, kst_day(3, 6))],
            "U9001": [d(2, "2026-03-09T22:00:00+00:00", "time")],
        }
        rows = link.nest_rows(7, STATEMENT, "time", stocks, by_stock)
        self.assertEqual(rows, [
            {"nest_id": 7, "stock_id": "K9001", "disclosure_id": 1, "relation": "before", "gap_days": 4, "gap_minutes": None},
            {"nest_id": 7, "stock_id": "U9001", "disclosure_id": 2, "relation": "same_day", "gap_days": 0, "gap_minutes": 180},
        ])


class FakeRest:
    def __init__(self, tables):
        self.tables, self.deleted, self.upserts = tables, [], []

    def select(self, table, query):
        rows = self.tables.get(table, [])
        if table == "disclosures" and int(query.get("offset", "0")) > 0:
            return []
        return rows

    def delete(self, table, filters):
        self.deleted.append((table, filters))

    def upsert(self, table, rows, on_conflict):
        self.upserts.append((table, rows, on_conflict))


class RunTest(unittest.TestCase):
    TABLES = {
        "nests": [{"id": 7, "statement_id": 55}],
        "statements": [{"id": 55, "published_at": "2026-03-10T01:00:00+00:00", "time_precision": "time"}],
        "nest_signals": [{"stock_id": "K9001"}, {"stock_id": "K9002"}],
        "disclosures": [{"id": 1, "stock_id": "K9001", "disclosed_at": kst_day(3, 6), "time_precision": "date"}],
    }
    STOCKS = {"K9001": {"id": "K9001", "market": "국내"}, "K9002": {"id": "K9002", "market": "국내"}}

    def test_replaces_rows_of_that_nest(self):
        rest = FakeRest(self.TABLES)
        lines = link.run_nest(rest, 7, self.STOCKS)
        self.assertEqual(rest.deleted, [("nest_disclosures", {"nest_id": "eq.7"})])
        table, rows, conflict = rest.upserts[0]
        self.assertEqual((table, conflict, len(rows)), ("nest_disclosures", "nest_id,stock_id", 1))
        self.assertIn("종목 2개 중 공시가 붙는 종목 1개", lines[0])

    def test_dry_run_writes_nothing(self):
        rest = FakeRest(self.TABLES)
        link.run_nest(rest, 7, self.STOCKS, dry_run=True)
        self.assertEqual((rest.deleted, rest.upserts), ([], []))

    def test_missing_nest(self):
        with self.assertRaises(SystemExit):
            link.run_nest(FakeRest({}), 7, self.STOCKS)


if __name__ == "__main__":
    unittest.main()
