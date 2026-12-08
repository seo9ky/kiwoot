"""저절로 둥지 열기(report/watch.py) 시험. 발언 번호 · 시각 · 섹터는 지어낸 값이고, 명령은 부르지 않아요.

돌리기: python3 -m unittest discover -s report/tests -t .
"""
import datetime as dt
import unittest

from report.watch import FAST, SLOW, one_round, to_classify, to_open

NOW = dt.datetime(2026, 12, 8, 12, 0, tzinfo=dt.timezone.utc)


def ago(hours):
    return (NOW - dt.timedelta(hours=hours)).isoformat()


def row(sid, topic=None, sectors=(), hours=1, speaker="시험계정"):
    return {"id": sid, "topic": topic, "speaker": speaker, "published_at": ago(hours),
            "statement_sectors": [{"sector_id": s} for s in sectors]}


class ToClassifyTest(unittest.TestCase):
    def test_only_unclassified_with_speaker(self):
        rows = [row(3), row(1, topic="trade"), row(2, speaker=None), row(4)]
        self.assertEqual(to_classify(rows), [3, 4])


class ToOpenTest(unittest.TestCase):
    def test_needs_topic_sector_recent_and_no_nest(self):
        rows = [
            row(1, topic="trade", sectors=["N01"], hours=2),   # 열어요
            row(2, topic="trade", sectors=[], hours=2),        # 섹터 0개: 안 열어요
            row(3, topic=None, sectors=["N01"], hours=2),      # 분류 전: 안 열어요
            row(4, topic="trade", sectors=["N02"], hours=30),  # 24시간 지남: 안 열어요
            row(5, topic="trade", sectors=["N03"], hours=1),   # 이미 둥지 있음
        ]
        self.assertEqual(to_open(rows, {5}, NOW), [1])

    def test_older_post_opens_first(self):
        rows = [row(7, topic="trade", sectors=["N01"], hours=1), row(6, topic="trade", sectors=["N01"], hours=3)]
        self.assertEqual(to_open(rows, set(), NOW), [6, 7])


class FakeRest:
    """statements · nests 읽기만 흉내 내요. 분류 명령이 돌면 classified의 주제 · 섹터가 붙어요."""

    def __init__(self, rows, nests=()):
        self.rows = rows
        self.nests = set(nests)
        self.classified = {}

    def select(self, table, query):
        if table == "statements":
            out = []
            for r in self.rows:
                r = dict(r)
                if r["id"] in self.classified:
                    r["topic"], secs = self.classified[r["id"]]
                    r["statement_sectors"] = [{"sector_id": s} for s in secs]
                out.append(r)
            return out
        return [{"statement_id": s} for s in self.nests]


class OneRoundTest(unittest.TestCase):
    def test_collect_classify_open_thumbnail(self):
        rest = FakeRest([row(10), row(11), row(12, topic="trade", sectors=["N05"])], nests=[12])
        calls = []

        def run(cmd):
            calls.append(cmd)
            if cmd[0] == "report.classify":
                rest.classified = {10: ("trade", ["N01"]), 11: ("other", [])}
            if cmd[0] == "report.build":
                rest.nests.add(int(cmd[2]))
            return 0

        got = one_round(rest, run, NOW, slow_due=False, dry_run=False, log=lambda _: None)
        self.assertEqual(got["classify"], [10, 11])
        self.assertEqual(got["open"], [10])
        self.assertEqual(calls[: len(FAST)], FAST)
        self.assertIn(["report.classify", "--redo", "10,11"], calls)
        self.assertIn(["report.build", "--open", "10"], calls)
        self.assertEqual(calls[-1], ["report.thumbnail"])
        self.assertNotIn(SLOW[0], calls)

    def test_slow_collectors_when_due(self):
        rest = FakeRest([])
        calls = []
        one_round(rest, lambda c: calls.append(c) or 0, NOW, slow_due=True, dry_run=False, log=lambda _: None)
        self.assertEqual(calls, FAST + SLOW)

    def test_collect_failure_does_not_stop_opening(self):
        rest = FakeRest([row(20, topic="trade", sectors=["N01"])])
        calls = []

        def run(cmd):
            calls.append(cmd)
            return 1 if cmd[0].startswith("report.collect") else 0

        got = one_round(rest, run, NOW, slow_due=False, dry_run=False, log=lambda _: None)
        self.assertEqual(got["open"], [20])

    def test_failed_open_is_reported_and_no_thumbnail(self):
        rest = FakeRest([row(30, topic="trade", sectors=["N01"])])
        calls = []

        def run(cmd):
            calls.append(cmd)
            return 1 if cmd[0] == "report.build" else 0

        got = one_round(rest, run, NOW, slow_due=False, dry_run=False, log=lambda _: None)
        self.assertEqual(got["failed"], [30])
        self.assertNotIn(["report.thumbnail"], calls)

    def test_dry_run_runs_nothing(self):
        rest = FakeRest([row(40), row(41, topic="trade", sectors=["N01"])])
        calls = []
        got = one_round(rest, lambda c: calls.append(c) or 0, NOW, slow_due=True, dry_run=True, log=lambda _: None)
        self.assertEqual(calls, [])
        self.assertEqual(got["classify"], [40])
        self.assertEqual(got["open"], [41])


if __name__ == "__main__":
    unittest.main()
