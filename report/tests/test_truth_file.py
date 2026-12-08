"""트루스소셜 수집 파일 넣기 시험. 엑셀 없이 dict 줄로만 해요. 글은 지어낸 자리표시예요."""
import datetime as dt
import unittest
from pathlib import Path

from report.collect.truth_file import build, to_row


def raw(**over):
    r = {
        "author_handle": "realDonaldTrump",
        "content_text": "test post placeholder",
        "created_at_utc": dt.datetime(2026, 3, 2, 15, 0),
        "is_retruth": False,
        "post_type": "original",
        "truth_id": "100000000000000001",
        "truth_url": "https://truthsocial.com/@realDonaldTrump/100000000000000001",
    }
    r.update(over)
    return r


class ToRowTest(unittest.TestCase):
    def test_good_row(self):
        row, why = to_row(raw())
        self.assertEqual(why, "original")
        self.assertEqual(row, {
            "source": "truth",
            "source_ref": "100000000000000001",
            "speaker": "@realDonaldTrump",
            "actor": "us_gov",
            "published_at": "2026-03-02T15:00:00Z",
            "original_text": "test post placeholder",
            "url": "https://truthsocial.com/@realDonaldTrump/100000000000000001",
            "role": "base",
            "collected_at": None,
            "time_precision": "time",
        })

    def test_id_comes_from_url_first(self):
        # 엑셀이 큰 숫자의 끝자리를 바꿔도 주소의 번호를 써요
        row, _ = to_row(raw(truth_id=100000000000000000))
        self.assertEqual(row["source_ref"], "100000000000000001")

    def test_id_falls_back_to_truth_id(self):
        row, _ = to_row(raw(truth_url=None))
        self.assertEqual((row["source_ref"], row["url"]), ("100000000000000001", None))

    def test_http_url_not_kept(self):
        row, _ = to_row(raw(truth_url="http://truthsocial.com/@realDonaldTrump/100000000000000001"))
        self.assertIsNone(row["url"])

    def test_skips(self):
        cases = {
            "모르는 계정": raw(author_handle="someone_else"),
            "재게시": raw(is_retruth=True),
            "글자 없음": raw(content_text="https://example.com/a  "),
            "번호 없음": raw(truth_id=None, truth_url=None),
            "시각 없음": raw(created_at_utc=None),
        }
        for why, r in cases.items():
            with self.subTest(why=why):
                self.assertEqual(to_row(r), (None, why))
        self.assertEqual(to_row(raw(post_type="retruth")), (None, "재게시"))
        self.assertEqual(to_row(raw(is_retruth="True")), (None, "재게시"))
        self.assertEqual(to_row(raw(content_text=None)), (None, "글자 없음"))

    def test_quote_is_kept(self):
        row, why = to_row(raw(post_type="quote"))
        self.assertIsNotNone(row)
        self.assertEqual(why, "quote")

    def test_time_as_text(self):
        row, _ = to_row(raw(created_at_utc="2026-03-02 15:00:00"))
        self.assertEqual(row["published_at"], "2026-03-02T15:00:00Z")

    def test_role_boundary_is_october_first_kst(self):
        # 한국시간 10월 1일 0시 = UTC 9월 30일 15시
        before, _ = to_row(raw(created_at_utc=dt.datetime(2026, 9, 30, 14, 59, 59)))
        after, _ = to_row(raw(created_at_utc=dt.datetime(2026, 9, 30, 15, 0, 0)))
        self.assertEqual((before["role"], after["role"]), ("base", "replay"))


class BuildTest(unittest.TestCase):
    def test_build_counts_sorts_and_drops_duplicates(self):
        files = {
            Path("a.xlsx"): [
                raw(truth_id="3", truth_url="https://truthsocial.com/@realDonaldTrump/3",
                    created_at_utc=dt.datetime(2026, 10, 2, 1, 0)),
                raw(truth_id="1", truth_url="https://truthsocial.com/@realDonaldTrump/1"),
                raw(is_retruth=True),
            ],
            Path("b.xlsx"): [
                raw(truth_id="1", truth_url="https://truthsocial.com/@realDonaldTrump/1"),  # 겹침
                raw(author_handle="someone_else"),
            ],
        }
        rows, tally = build(files, read=lambda p: files[p])
        self.assertEqual([r["source_ref"] for r in rows], ["1", "3"])
        self.assertEqual([r["role"] for r in rows], ["base", "replay"])
        self.assertEqual(tally[("@realDonaldTrump", "base", "original")], 1)
        self.assertEqual(tally[("@realDonaldTrump", "replay", "original")], 1)
        self.assertEqual(tally[("@realDonaldTrump", "뺌", "겹침")], 1)
        self.assertEqual(tally[("realDonaldTrump", "뺌", "재게시")], 1)
        self.assertEqual(tally[("someone_else", "뺌", "모르는 계정")], 1)

    def test_all_rows_have_same_columns(self):
        files = {Path("a.xlsx"): [raw(), raw(truth_id="2", truth_url=None)]}
        rows, _ = build(files, read=lambda p: files[p])
        self.assertEqual(len({tuple(r.keys()) for r in rows}), 1)


if __name__ == "__main__":
    unittest.main()
