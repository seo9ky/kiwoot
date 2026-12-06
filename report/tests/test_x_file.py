"""X 수집 파일 넣기 시험. 지어낸 시험 계정과 자리표시 글만 써요(실존 인물의 발언을 지어내지 않아요)."""
import datetime as dt
import unittest

from report.collect.x_file import has_words, to_row
from report.collect.x_live import Account

ACC = {"test_kr": Account("test_kr", "kr_gov")}


def raw(**over):
    r = {
        "username": "test_kr",
        "post_type": "원글",
        "full_text": "자리표시 글",
        "original_url": "https://x.com/test_kr/status/2105302278400008566",
        "created_at_UTC": dt.datetime(2026, 9, 30, 14, 59, 59),  # 한국 9/30 23:59:59
    }
    r.update(over)
    return r


class XFileTest(unittest.TestCase):
    def test_row_shape_and_id_from_url(self):
        row, why = to_row(raw(), ACC)
        self.assertEqual(why, "원글")
        self.assertEqual(row["source_ref"], "2105302278400008566")
        self.assertEqual((row["speaker"], row["actor"], row["source"]), ("@test_kr", "kr_gov", "x"))
        self.assertEqual(row["published_at"], "2026-09-30T14:59:59Z")
        self.assertEqual(row["original_text"], "자리표시 글")
        self.assertIsNone(row["collected_at"])

    def test_split_by_kst_month(self):
        self.assertEqual(to_row(raw(), ACC)[0]["role"], "base")
        later = raw(created_at_UTC=dt.datetime(2026, 9, 30, 15, 0, 0))  # 한국 10/1 00:00
        self.assertEqual(to_row(later, ACC)[0]["role"], "replay")

    def test_skips(self):
        self.assertEqual(to_row(raw(post_type="재게시"), ACC), (None, "재게시"))
        self.assertEqual(to_row(raw(post_type="답글"), ACC), (None, "답글"))
        self.assertEqual(to_row(raw(post_type="인용글"), ACC)[1], "인용글")
        self.assertEqual(to_row(raw(full_text="https://t.co/abc  "), ACC), (None, "글자 없음"))
        self.assertEqual(to_row(raw(username="someone"), ACC), (None, "모르는 계정"))

    def test_html_marks_restored(self):
        row, _ = to_row(raw(full_text="&lt;자리표시&gt; A &amp; B"), ACC)
        self.assertEqual(row["original_text"], "<자리표시> A & B")

    def test_has_words(self):
        self.assertFalse(has_words("https://t.co/x https://t.co/y"))
        self.assertTrue(has_words("자리표시 https://t.co/x"))


if __name__ == "__main__":
    unittest.main()
