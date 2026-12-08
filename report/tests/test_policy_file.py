"""정책 자료 수집 파일 넣기 시험. 엑셀 없이 dict 줄로만 해요. 글은 지어낸 자리표시예요."""
import datetime as dt
import unittest
from pathlib import Path

from report.collect.policy_file import MAX_CHARS, build, to_row


def kr(**over):
    r = {
        "NewsItemId": "900000001",
        "ModifyDate": "03/02/2026 11:00:00",
        "ApproveDate": "03/02/2026 10:00:00",
        "Title": "시험 제목",
        "SubTitle1": "시험 부제 하나 <br>시험 부제 둘",
        "DataContents": "시험 본문",
        "MinisterCode": "시험부처",
        "OriginalUrl": "https://www.korea.kr/news/policyNewsView.do?newsId=900000001",
    }
    r.update(over)
    return r


def us(**over):
    r = {
        "packageId": "DCPD-TEST00001",
        "dateIssued": dt.datetime(2026, 1, 15, 0, 0),
        "title": "Test title placeholder",
        "content": "test body placeholder",
        "downloadStatus": "success",
        "originalUrl": "https://www.govinfo.gov/app/details/DCPD-TEST00001",
        "president.id": "XXX",
        "content_part2": None,
        "content_part3": None,
    }
    r.update(over)
    return r


class KoreaTest(unittest.TestCase):
    def test_good_row(self):
        row, why = to_row(kr())
        self.assertEqual(why, "넣음")
        self.assertEqual(row, {
            "source": "policy_kr",
            "source_ref": "900000001",
            "speaker": "시험부처",
            "actor": "kr_gov",
            "published_at": "2026-03-02T01:00:00Z",  # 한국시간 10시 = UTC 1시
            "original_text": "시험 제목\n\n시험 부제 하나 시험 부제 둘\n\n시험 본문",
            "url": "https://www.korea.kr/news/policyNewsView.do?newsId=900000001",
            "role": "base",
            "collected_at": None,
            "time_precision": "time",
        })

    def test_kst_midnight_goes_to_previous_utc_day(self):
        row, _ = to_row(kr(ApproveDate="03/02/2026 00:30:00"))
        self.assertEqual(row["published_at"], "2026-03-01T15:30:00Z")

    def test_falls_back_to_modify_date(self):
        row, _ = to_row(kr(ApproveDate=None))
        self.assertEqual(row["published_at"], "2026-03-02T02:00:00Z")

    def test_no_subtitle(self):
        row, _ = to_row(kr(SubTitle1=None))
        self.assertEqual(row["original_text"], "시험 제목\n\n시험 본문")

    def test_skips(self):
        self.assertEqual(to_row(kr(NewsItemId=None)), (None, "번호 없음"))
        self.assertEqual(to_row(kr(ApproveDate=None, ModifyDate="알 수 없음")), (None, "시각 없음"))
        self.assertEqual(to_row(kr(Title=None, DataContents=" ")), (None, "글자 없음"))

    def test_role_boundary_is_october_first_kst(self):
        before, _ = to_row(kr(ApproveDate="09/30/2026 23:59:59"))
        after, _ = to_row(kr(ApproveDate="10/01/2026 00:00:00"))
        self.assertEqual((before["role"], after["role"]), ("base", "replay"))

    def test_http_url_not_kept_and_empty_speaker(self):
        row, _ = to_row(kr(OriginalUrl="http://www.korea.kr/x", MinisterCode=None))
        self.assertEqual((row["url"], row["speaker"]), (None, None))


class UsTest(unittest.TestCase):
    def test_good_row(self):
        row, why = to_row(us())
        self.assertEqual(why, "넣음")
        self.assertEqual(row, {
            "source": "policy_us",
            "source_ref": "DCPD-TEST00001",
            "speaker": "White House",
            "actor": "us_gov",
            "published_at": "2026-01-15T17:00:00Z",  # 겨울: 동부 정오 = UTC 17시
            "original_text": "Test title placeholder\n\ntest body placeholder",
            "url": "https://www.govinfo.gov/app/details/DCPD-TEST00001",
            "role": "base",
            "collected_at": None,
            "time_precision": "date",
        })

    def test_noon_follows_daylight_saving(self):
        # 2026년 미국 서머타임: 3월 8일 시작, 11월 1일 끝
        cases = {
            dt.date(2026, 3, 7): "2026-03-07T17:00:00Z",
            dt.date(2026, 3, 8): "2026-03-08T16:00:00Z",
            dt.date(2026, 10, 31): "2026-10-31T16:00:00Z",
            dt.date(2026, 11, 1): "2026-11-01T17:00:00Z",
        }
        for day, want in cases.items():
            with self.subTest(day=day):
                row, _ = to_row(us(dateIssued=day))
                self.assertEqual(row["published_at"], want)

    def test_date_as_text(self):
        row, _ = to_row(us(dateIssued="2026-07-04 00:00:00"))
        self.assertEqual(row["published_at"], "2026-07-04T16:00:00Z")

    def test_parts_joined_in_number_order(self):
        r = us(content="A")
        r.update({"content_part10": "D", "content_part2": "B", "content_part3": "C"})
        row, _ = to_row(r)
        self.assertEqual(row["original_text"], "Test title placeholder\n\nABCD")

    def test_skips(self):
        self.assertEqual(to_row(us(packageId=None)), (None, "번호 없음"))
        self.assertEqual(to_row(us(downloadStatus="failed")), (None, "본문 못 받음"))
        self.assertEqual(to_row(us(content=None)), (None, "본문 없음"))
        self.assertEqual(to_row(us(dateIssued=None)), (None, "날짜 없음"))

    def test_role_boundary(self):
        # 9월 30일 동부 정오 = 한국시간 10월 1일 1시 → replay
        early, _ = to_row(us(dateIssued=dt.date(2026, 9, 29)))
        late, _ = to_row(us(dateIssued=dt.date(2026, 9, 30)))
        self.assertEqual((early["role"], late["role"]), ("base", "replay"))

    def test_long_text_is_cut_and_counted(self):
        row, why = to_row(us(content="가" * (MAX_CHARS + 10)))
        self.assertEqual(why, "잘림")
        self.assertEqual(len(row["original_text"]), MAX_CHARS)

    def test_falls_back_to_details_link(self):
        row, _ = to_row(us(originalUrl=None, detailsLink="https://www.govinfo.gov/app/details/DCPD-TEST00001"))
        self.assertEqual(row["url"], "https://www.govinfo.gov/app/details/DCPD-TEST00001")


class BuildTest(unittest.TestCase):
    def test_unknown_file(self):
        self.assertEqual(to_row({"something": 1}), (None, "모르는 파일"))

    def test_build_mixes_both_kinds(self):
        files = {
            Path("kr.xlsx"): [kr(), kr(), kr(NewsItemId="900000002", ApproveDate="10/05/2026 09:00:00")],
            Path("us.xlsx"): [us(), us(packageId="DCPD-TEST00002", downloadStatus="failed")],
        }
        rows, tally = build(files, read=lambda p: files[p])
        self.assertEqual([(r["source"], r["source_ref"]) for r in rows], [
            ("policy_us", "DCPD-TEST00001"), ("policy_kr", "900000001"), ("policy_kr", "900000002")])
        self.assertEqual(tally[("policy_kr", "base", "넣음")], 1)
        self.assertEqual(tally[("policy_kr", "replay", "넣음")], 1)
        self.assertEqual(tally[("policy_kr", "뺌", "겹침")], 1)
        self.assertEqual(tally[("policy_us", "base", "넣음")], 1)
        self.assertEqual(tally[("policy_us", "뺌", "본문 못 받음")], 1)
        self.assertEqual(len({tuple(r.keys()) for r in rows}), 1)  # 넣는 줄의 칸 이름이 모두 같아요


if __name__ == "__main__":
    unittest.main()
