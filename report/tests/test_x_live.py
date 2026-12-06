"""X 실시간 수집 시험. 돌리기(저장소 맨 위에서): python3 -m unittest discover -s report/tests -t .

X API와 DB는 부르지 않아요. 가짜 응답으로만 시험해요.
계정은 지어낸 시험용 계정이고, 글은 '자리표시' 글이에요(실존 인물의 발언을 지어내지 않아요).
"""
import datetime as dt
import json
import unittest
from urllib.parse import parse_qs, urlparse

from report.collect import x_live
from report.collect.x_live import Account, Response, Store, XClient, collect_once, is_own_words, role_for, to_statement

ACC = (Account("test_kr", "kr_gov"), Account("test_us", "us_gov"))
NOW = dt.datetime(2026, 12, 6, 3, 0, 0, tzinfo=dt.timezone.utc)


def post(i, minutes_ago=5, kinds=(), note=None):
    p = {
        "id": str(1000 + i),
        "text": f"자리표시 글 {i}",
        "created_at": (NOW - dt.timedelta(minutes=minutes_ago)).strftime("%Y-%m-%dT%H:%M:%S.000Z"),
    }
    if kinds:
        p["referenced_tweets"] = [{"type": k, "id": "1"} for k in kinds]
    if note:
        p["note_tweet"] = {"text": note}
    return p


class FakeX:
    """X API 흉내. 계정마다 게시물 목록, since_id·start_time·쪽 나눔을 따라 해요."""

    def __init__(self, posts_by_user, page=2, limited=False):
        self.posts_by_user, self.page, self.limited, self.calls = posts_by_user, page, limited, []

    def __call__(self, method, url, headers, data):
        self.calls.append(url)
        assert headers["Authorization"] == "Bearer TOKEN"
        if self.limited:
            return Response(429, {"title": "Too Many Requests"}, {"x-rate-limit-reset": "1765000000"})
        u = urlparse(url)
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        parts = u.path.split("/")
        uid = parts[-2]
        posts = [p for p in self.posts_by_user.get(uid, [])]
        if "since_id" in q:
            posts = [p for p in posts if int(p["id"]) > int(q["since_id"])]
        if "start_time" in q:
            posts = [p for p in posts if p["created_at"] >= q["start_time"].replace("Z", ".000Z")]
        posts.sort(key=lambda p: -int(p["id"]))  # X는 새 것부터
        start = int(q.get("pagination_token", "0"))
        chunk = posts[start:start + self.page]
        meta = {"next_token": str(start + self.page)} if start + self.page < len(posts) else {}
        return Response(200, {"data": chunk, "meta": meta}, {"x-rate-limit-remaining": "42"})


class FakeDB:
    def __init__(self, latest=None):
        self.latest, self.rows = latest or {}, []

    def __call__(self, method, url, headers, data):
        assert headers["apikey"] == "KEY"
        q = {k: v[0] for k, v in parse_qs(urlparse(url).query).items()}
        if method == "GET":
            handle = q["speaker"].removeprefix("eq.")
            ref = self.latest.get(handle)
            return Response(200, [{"source_ref": ref}] if ref else [], {})
        rows = json.loads(data)
        assert q["on_conflict"] == "source,source_ref"
        seen = {r["source_ref"] for r in self.rows}
        new = [r for r in rows if r["source_ref"] not in seen]
        self.rows.extend(new)
        return Response(201, new, {})


class XLiveTest(unittest.TestCase):
    def test_own_words(self):
        self.assertTrue(is_own_words(post(1)))
        self.assertTrue(is_own_words(post(1, kinds=["quoted"])))
        self.assertFalse(is_own_words(post(1, kinds=["retweeted"])))
        self.assertFalse(is_own_words(post(1, kinds=["replied_to"])))

    def test_statement_row_restores_html_marks(self):
        row = to_statement(post(8, note="&lt;자리표시&gt; &amp;"), ACC[0], "t")
        self.assertEqual(row["original_text"], "<자리표시> &")

    def test_statement_row_keeps_original(self):
        row = to_statement(post(7, note="자리표시 긴 글 전문"), ACC[0], "2026-12-06T03:00:00Z")
        self.assertEqual(row["original_text"], "자리표시 긴 글 전문")
        self.assertEqual((row["source"], row["source_ref"], row["actor"], row["speaker"]), ("x", "1007", "kr_gov", "@test_kr"))
        self.assertEqual(row["url"], "https://x.com/test_kr/status/1007")
        self.assertEqual(row["collected_at"], "2026-12-06T03:00:00Z")

    def test_first_run_uses_start_time_then_since_id(self):
        x_posts = {"u1": [post(1, 60 * 30), post(2, 10), post(3, 5), post(4, 3, kinds=["retweeted"])], "u2": [post(5, 2)]}
        fx, db = FakeX(x_posts), FakeDB()
        x = XClient("TOKEN", fx)
        store = Store("https://db.supabase.co", "KEY", db)
        logs = []
        ids = {"test_kr": "u1", "test_us": "u2"}
        n = collect_once(x, store, ids, since_hours=24, clock=lambda: NOW, log=logs.append, accounts=ACC)
        # 30시간 전 글은 빼고, 리트윗도 빼요 → u1: 2개, u2: 1개
        self.assertEqual(n, 3)
        self.assertEqual([r["source_ref"] for r in db.rows], ["1002", "1003", "1005"])
        self.assertIn("게시→수집 지연 최소 300초", logs[0])
        self.assertTrue(all("자리표시" not in line for line in logs))  # 원문은 찍지 않아요

        # 두 번째 바퀴: DB의 가장 새 번호 다음 것만
        db.latest = {"@test_kr": "1003", "@test_us": "1005"}
        x_posts["u1"].append(post(6, 1))
        fx.calls.clear()
        n = collect_once(x, store, ids, since_hours=24, clock=lambda: NOW, log=logs.append, accounts=ACC)
        self.assertEqual(n, 1)
        self.assertIn("since_id=1003", fx.calls[0])

    def test_url_only_posts_skipped(self):
        link = post(7, 3)
        link["text"] = "https://t.co/abc "
        x_posts = {"u1": [post(6, 4), link], "u2": []}
        db = FakeDB()
        n = collect_once(XClient("TOKEN", FakeX(x_posts)), Store("https://db.supabase.co", "KEY", db),
                         {"test_kr": "u1", "test_us": "u2"}, since_hours=24, clock=lambda: NOW,
                         log=lambda _: None, accounts=ACC)
        self.assertEqual((n, [r["source_ref"] for r in db.rows]), (1, ["1006"]))

    def test_role_split_same_as_file(self):
        # 한국시간 10/1 0시 = UTC 9/30 15시가 경계
        self.assertEqual(role_for("2026-09-30T14:59:59.000Z"), "base")
        self.assertEqual(role_for("2026-09-30T15:00:00.000Z"), "replay")
        self.assertEqual(role_for("2026-12-06T00:00:00Z"), "replay")

    def test_backfill_ignores_latest_and_skips_duplicates(self):
        x_posts = {"u1": [post(1, 60 * 72), post(2, 60 * 48), post(3, 5)], "u2": []}
        fx, db = FakeX(x_posts), FakeDB(latest={"@test_kr": "1003"})
        db.rows.append({"source_ref": "1003"})
        store = Store("https://db.supabase.co", "KEY", db)
        n = collect_once(XClient("TOKEN", fx), store, {"test_kr": "u1", "test_us": "u2"}, since_hours=24,
                         clock=lambda: NOW, log=lambda _: None, accounts=ACC,
                         backfill_from=NOW - dt.timedelta(days=4))
        self.assertNotIn("since_id", fx.calls[0])
        self.assertEqual(n, 2)  # 1001, 1002 새로. 1003은 이미 있어서 건너뜀
        self.assertEqual([r["source_ref"] for r in db.rows], ["1003", "1001", "1002"])

    def test_pagination_and_order(self):
        fx = FakeX({"u1": [post(i, 10 - i) for i in range(5)]}, page=2)
        got = XClient("TOKEN", fx).new_posts("u1", None, "2026-12-05T00:00:00Z")
        self.assertEqual([p["id"] for p in got], ["1000", "1001", "1002", "1003", "1004"])
        self.assertEqual(len(fx.calls), 3)

    def test_duplicates_ignored(self):
        db = FakeDB()
        store = Store("https://db.supabase.co", "KEY", db)
        rows = [to_statement(post(1), ACC[0], "t")]
        self.assertEqual(store.insert(rows), 1)
        self.assertEqual(store.insert(rows), 0)

    def test_rate_limited(self):
        x = XClient("TOKEN", FakeX({}, limited=True))
        with self.assertRaises(x_live.RateLimited) as e:
            x.new_posts("u1", None, None)
        self.assertEqual(e.exception.reset_at, 1765000000)

    def test_error_does_not_echo_token(self):
        def fail(method, url, headers, data):
            return Response(401, {"title": "Unauthorized", "detail": "Bearer TOKEN bad"}, {})
        with self.assertRaises(RuntimeError) as e:
            XClient("TOKEN", fail).user_id("test_kr")
        self.assertNotIn("TOKEN", str(e.exception))


if __name__ == "__main__":
    unittest.main()
