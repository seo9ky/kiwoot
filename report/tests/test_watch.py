"""저절로 둥지 열기(report/watch.py) 시험. 발언 번호 · 시각 · 섹터는 지어낸 값이고, 명령은 부르지 않아요.

돌리기: python3 -m unittest discover -s report/tests -t .
"""
import datetime as dt
import subprocess
import unittest
from unittest import mock

from report.watch import FAST, SLOW, module_run, one_round, to_classify, to_open

NOW = dt.datetime(2026, 12, 8, 12, 0, tzinfo=dt.timezone.utc)


def ago(hours):
    return (NOW - dt.timedelta(hours=hours)).isoformat()


def row(sid, topic=None, sectors=(), hours=1, speaker="시험계정", actor="kr_gov", stage="plan", text=None):
    return {"id": sid, "topic": topic, "speaker": speaker, "actor": actor, "stage": stage,
            "published_at": ago(hours), "title": f"제목 {sid}", "one_line": f"요약 {sid}",
            "original_text": text if text is not None else f"자리표시 글 {sid} " + "가나다라마바사" * sid,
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


class NewsTest(unittest.TestCase):
    """12/10: 정책브리핑 정책뉴스(source_ref가 숫자만)는 분류 · 열기를 하지 않아요. 보도자료(press-)는 그대로."""

    def test_policy_news_is_skipped(self):
        news = dict(row(8, topic="trade", sectors=["N01"], hours=1), source="policy_kr", source_ref="1234")
        press = dict(row(9, topic="trade", sectors=["N01"], hours=1), source="policy_kr", source_ref="press-1234")
        self.assertEqual(to_open([news, press], set(), NOW), [9])
        raw_news = dict(news, topic=None, speaker="부처")
        raw_press = dict(press, topic=None, speaker="부처")
        self.assertEqual(to_classify([raw_news, raw_press]), [9])


class FakeRest:
    """statements · nests 읽기만 흉내 내요. 분류 명령이 돌면 classified의 주제 · 섹터가 붙어요."""

    def __init__(self, rows, nests=(), peer_nests=()):
        self.rows = rows
        self.nests = set(nests)
        self.peer_nests = list(peer_nests)  # 최근에 연 둥지(같은 사건 견주기): nests 줄 + statements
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
        if "opened_at" in query:
            return self.peer_nests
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
        # 둥지를 연 뒤 그림 → 과거 정책 요약 문장 순서(둥지 열기는 둘을 기다리지 않아요)
        self.assertEqual(calls[-2:], [["report.thumbnail"], ["report.sector_note"]])
        self.assertNotIn(SLOW[0], calls)

    def test_sector_note_failure_does_not_undo_opening(self):
        rest = FakeRest([row(40, topic="trade", sectors=["N01"])])
        logs = []
        got = one_round(rest, lambda c: 1 if c[0] == "report.sector_note" else 0, NOW,
                        slow_due=False, dry_run=False, log=logs.append)
        self.assertEqual(got["open"], [40])
        self.assertTrue(any("과거 정책 요약 문장 실패" in line for line in logs))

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
        self.assertNotIn(["report.sector_note"], calls)

    def test_dry_run_runs_nothing(self):
        rest = FakeRest([row(40), row(41, topic="trade", sectors=["N01"])])
        calls = []
        got = one_round(rest, lambda c: calls.append(c) or 0, NOW, slow_due=True, dry_run=True, log=lambda _: None)
        self.assertEqual(calls, [])
        self.assertEqual(got["classify"], [40])
        self.assertEqual(got["open"], [41])


class SameEventGateTest(unittest.TestCase):
    """같은 사건 거르기 · 종목 0개 거르기(12/9)."""

    def run_round(self, rest, build_code=0, ask=None, memo=None):
        calls = []

        def run(cmd):
            calls.append(cmd)
            if cmd[0] == "report.build" and build_code == 0:
                rest.nests.add(int(cmd[2]))
            return build_code if cmd[0] == "report.build" else 0

        got = one_round(rest, run, NOW, slow_due=False, dry_run=False, log=lambda _: None, ask=ask, memo=memo)
        return got, calls

    def test_same_text_in_one_round_opens_once(self):
        text = "자리표시 발표 글입니다 " * 5
        rest = FakeRest([row(50, topic="trade", sectors=["N01"], hours=3, text=text),
                         row(51, topic="trade", sectors=["N01", "N02"], hours=2, text=text + " https://x")])
        got, _ = self.run_round(rest, ask=lambda a, b: False)
        self.assertEqual(got["open"], [50])
        self.assertEqual(got["same"], [51])

    def test_open_nest_with_same_event_blocks(self):
        peer = {"id": 9, "closed_at": None, "closes_at": ago(-20),
                "statements": row(5, topic="trade", sectors=["N01"], hours=5)}
        rest = FakeRest([row(60, topic="trade", sectors=["N01"], hours=1)], peer_nests=[peer])
        asked = []
        got, calls = self.run_round(rest, ask=lambda a, b: asked.append((a.id, b.id)) or True)
        self.assertEqual(asked, [(60, 5)])
        self.assertEqual(got["same"], [60])
        self.assertNotIn(["report.build", "--open", "60"], calls)

    def test_other_actor_or_sector_is_not_asked(self):
        peer = {"id": 9, "closed_at": None, "closes_at": ago(-20),
                "statements": row(5, topic="trade", sectors=["N01"], hours=5)}
        rest = FakeRest([row(61, topic="trade", sectors=["N02"]), row(62, topic="trade", sectors=["N01"], actor="us_gov")],
                        peer_nests=[peer])
        asked = []
        got, _ = self.run_round(rest, ask=lambda a, b: asked.append(a.id) or True)
        self.assertEqual(asked, [])
        self.assertEqual(got["open"], [61, 62])

    def test_ask_failure_waits_without_memo(self):
        peer = {"id": 9, "closed_at": None, "closes_at": ago(-20),
                "statements": row(5, topic="trade", sectors=["N01"], hours=5)}
        rest = FakeRest([row(63, topic="trade", sectors=["N01"])], peer_nests=[peer])
        memo = {}
        got, calls = self.run_round(rest, ask=lambda a, b: None, memo=memo)
        self.assertEqual(got["open"], [])
        self.assertEqual(memo, {})
        self.assertNotIn(["report.build", "--open", "63"], calls)

    def test_thin_is_remembered(self):
        rest = FakeRest([row(70, topic="trade", sectors=["N01"])])
        memo = {}
        got, calls = self.run_round(rest, build_code=3, memo=memo)
        self.assertEqual(got["thin"], [70])
        self.assertNotIn(["report.thumbnail"], calls)
        got, calls = self.run_round(rest, build_code=3, memo=memo)
        self.assertNotIn(["report.build", "--open", "70"], calls)


class ModuleRunTest(unittest.TestCase):
    def test_child_gets_empty_stdin(self):
        # 켠 터미널이 닫혀도 자식 파이썬이 끊긴 입력을 물려받아 죽지 않게 비워서 넘겨요(12/9).
        with mock.patch("report.watch.subprocess.run") as run:
            run.return_value.returncode = 3
            self.assertEqual(module_run(["report.build", "--open", "1"]), 3)
        self.assertEqual(run.call_args.args[0][1:], ["-m", "report.build", "--open", "1"])
        self.assertIs(run.call_args.kwargs["stdin"], subprocess.DEVNULL)


if __name__ == "__main__":
    unittest.main()
