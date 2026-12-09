"""같은 사건 거르기(report/same_event.py) 시험. 발언 · 시각 · 글은 지어낸 값이고 Claude는 가짜예요.

돌리기: python3 -m unittest discover -s report/tests -t .
"""
import datetime as dt
import json
import unittest
from types import SimpleNamespace

from report.same_event import Post, claude_ask, close_enough, decide, stage_up

T0 = dt.datetime(2026, 12, 8, 6, 0, tzinfo=dt.timezone.utc)


def post(pid, hours=0, actor="kr_gov", sectors=("N01",), stage="plan", text=None, nest_id=None, is_open=False):
    return Post(id=pid, actor=actor, stage=stage, published_at=T0 + dt.timedelta(hours=hours),
                sectors=frozenset(sectors), title=f"제목 {pid}", one_line=f"요약 {pid}",
                text=text if text is not None else f"자리표시 {pid} " + "글" * pid, nest_id=nest_id, is_open=is_open)


class CloseEnoughTest(unittest.TestCase):
    def test_actor_sector_and_time(self):
        a = post(1)
        self.assertTrue(close_enough(a, post(2, hours=47)))
        self.assertFalse(close_enough(a, post(3, hours=49)))
        self.assertFalse(close_enough(a, post(4, actor="us_gov")))
        self.assertFalse(close_enough(a, post(5, sectors=("N02",))))
        self.assertTrue(close_enough(a, post(6, sectors=("N02", "N01"))))


class DecideTest(unittest.TestCase):
    def test_same_text_needs_no_question(self):
        text = "자리표시 발표 문장입니다 " * 4
        never = lambda a, b: self.fail("묻지 않아야 해요")  # noqa: E731
        verdict, peer = decide(post(2, text=text + "https://a.b/c"), [post(1, text=text, nest_id=7, is_open=True)], never)
        self.assertEqual((verdict, peer.nest_id), ("same", 7))

    def test_asks_when_text_differs(self):
        verdict, _ = decide(post(2), [post(1, nest_id=7, is_open=True)], lambda a, b: True)
        self.assertEqual(verdict, "same")
        verdict, _ = decide(post(2), [post(1, nest_id=7, is_open=True)], lambda a, b: False)
        self.assertEqual(verdict, "open")

    def test_closed_repeat_opens_only_when_stage_goes_up(self):
        closed = post(1, stage="plan", nest_id=7, is_open=False)
        yes = lambda a, b: True  # noqa: E731
        self.assertEqual(decide(post(2, stage="plan"), [closed], yes)[0], "same")
        self.assertEqual(decide(post(3, stage="mention"), [closed], yes)[0], "same")
        self.assertEqual(decide(post(4, stage="confirmed"), [closed], yes)[0], "open")

    def test_open_nest_blocks_even_if_stage_up(self):
        self.assertEqual(decide(post(2, stage="in_effect"), [post(1, stage="mention", nest_id=7, is_open=True)],
                                lambda a, b: True)[0], "same")

    def test_failure_waits_and_no_ask_means_open(self):
        peers = [post(1, nest_id=7, is_open=True)]
        self.assertEqual(decide(post(2), peers, lambda a, b: None)[0], "wait")
        self.assertEqual(decide(post(2), peers, None)[0], "open")

    def test_nearest_peer_first(self):
        asked = []
        decide(post(5, hours=10), [post(1, hours=0, nest_id=1), post(2, hours=9, nest_id=2)],
               lambda a, b: asked.append(b.id) or False)
        self.assertEqual(asked, [2, 1])

    def test_stage_up(self):
        self.assertTrue(stage_up(post(1, stage="confirmed"), post(2, stage="plan")))
        self.assertFalse(stage_up(post(1, stage=""), post(2, stage="plan")))


class FakeClient:
    def __init__(self, text=None, stop="end_turn", error=None):
        self.sent = []
        self.text, self.stop, self.error = text, stop, error
        self.messages = self

    def create(self, **kw):
        self.sent.append(kw)
        if self.error:
            raise self.error
        return SimpleNamespace(stop_reason=self.stop, content=[SimpleNamespace(type="text", text=self.text)])


class ClaudeAskTest(unittest.TestCase):
    def test_answer_and_message_has_no_text(self):
        client = FakeClient(json.dumps({"same": True}))
        a = post(1, text="원문은 보내지 않아요")
        self.assertTrue(claude_ask(client)(a, post(2)))
        body = client.sent[0]["messages"][0]["content"]
        self.assertIn("제목 1", body)
        self.assertNotIn("원문은 보내지 않아요", body)

    def test_bad_answers_are_none(self):
        self.assertIsNone(claude_ask(FakeClient("아님"))(post(1), post(2)))
        self.assertIsNone(claude_ask(FakeClient(json.dumps({"same": "yes"})))(post(1), post(2)))
        self.assertIsNone(claude_ask(FakeClient("{}", stop="refusal"))(post(1), post(2)))
        self.assertIsNone(claude_ask(FakeClient(error=RuntimeError("끊김")))(post(1), post(2)))


if __name__ == "__main__":
    unittest.main()
