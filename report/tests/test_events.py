"""발언 묶기(이벤트) 시험. 글은 지어낸 자리표시예요."""
import datetime as dt
import unittest

from report.events import Item, event_ids, group_events, same_event

UTC = dt.timezone.utc
LONG = "시험용 자리표시 글입니다. 같은 내용을 두 곳에 올린 경우를 흉내 냅니다. " * 3


def item(i, hours, text=LONG, actor="us_gov", title="", topic=None, sectors=()):
    return Item(i, actor, dt.datetime(2026, 3, 2, tzinfo=UTC) + dt.timedelta(hours=hours), text, title, topic, sectors)


class SameEventTest(unittest.TestCase):
    def test_nearly_same_text(self):
        self.assertEqual(same_event(item(1, 0), item(2, 1, LONG + " 끝")), "text")

    def test_other_actor_never(self):
        self.assertIsNone(same_event(item(1, 0), item(2, 1, actor="kr_gov")))

    def test_same_policy_by_labels_and_title(self):
        a = item(1, 0, "가나다 첫 글", title="시험 품목 관세 부과 계획", topic="trade", sectors=(("N01", "burden"),))
        b = item(2, 5, "전혀 다른 긴 자료 글", title="시험 품목 관세 부과 계획 발표", topic="trade", sectors=(("N01", "burden"),))
        self.assertEqual(same_event(a, b), "labels")

    def test_labels_need_same_sectors_direction_and_title(self):
        a = item(1, 0, "가나다 첫 글", title="시험 품목 관세 부과 계획", topic="trade", sectors=(("N01", "burden"),))
        self.assertIsNone(same_event(a, item(2, 5, "다른 글", title="시험 품목 관세 부과 계획", topic="trade", sectors=(("N01", "support"),))))
        self.assertIsNone(same_event(a, item(3, 5, "다른 글", title="농산물 지원 대책", topic="trade", sectors=(("N01", "burden"),))))
        self.assertIsNone(same_event(a, item(4, 5, "다른 글", title="시험 품목 관세 부과 계획", topic="trade", sectors=())))

    def test_unclassified_never_by_labels(self):
        a = item(1, 0, "가나다 첫 글", title="같은 제목")
        self.assertIsNone(same_event(a, item(2, 1, "라마바 둘째 글", title="같은 제목")))


class GroupTest(unittest.TestCase):
    def test_chain_goes_to_first_and_window_is_72h(self):
        items = [item(1, 0), item(2, 10), item(3, 80), item(4, 200), item(5, 1, "완전히 다른 내용의 자리표시 글")]
        leader, why = group_events(items)
        self.assertEqual(leader, {1: 1, 2: 1, 3: 1, 4: 4, 5: 5})  # 3은 2와 70시간, 4는 120시간 떨어짐
        self.assertEqual(why["text"], 2)

    def test_db_values_only_for_groups(self):
        self.assertEqual(event_ids({1: 1, 2: 1, 3: 3}), {1: 1, 2: 1, 3: None})

    def test_order_of_input_does_not_matter(self):
        a, b = item(1, 0), item(2, 10)
        self.assertEqual(group_events([b, a])[0], group_events([a, b])[0])


if __name__ == "__main__":
    unittest.main()
