"""새 수집기 다섯 개(정책브리핑 · GovInfo · 트루스소셜 · DART · SEC 8-K) 시험.
돌리기(저장소 맨 위에서): python3 -m unittest discover -s report/tests -t .

API와 DB는 부르지 않아요. 가짜 응답으로만 시험해요. 글은 모두 '자리표시' 글이고,
번호 · 회사 · 계정 · 키는 지어낸 시험용 값이에요(실존 인물의 발언을 지어내지 않아요).
"""
import datetime as dt
import json
import unittest
from urllib.parse import parse_qs, urlparse

from report.collect import dart, govinfo, policy_kr, press_kr, sec_8k, truth_social, whitehouse
from report.collect.feeds import Got, html_text


class FakeSink:
    def __init__(self, latest=None, codes=None):
        self._latest, self._codes, self.rows = latest, codes or {}, {}
        self.latest_extra = None

    def latest(self, table, source, col, extra=None):
        self.latest_extra = extra
        return self._latest

    def stock_codes(self, market):
        return self._codes.get(market, {})

    def insert(self, table, rows):
        self.rows.setdefault(table, []).extend(rows)
        return len(rows)


class Router:
    """주소 앞부분 → 응답. 부른 주소를 모아 둬요."""

    def __init__(self, routes):
        self.routes, self.calls = routes, []

    def __call__(self, url, headers):
        self.calls.append((url, headers))
        for prefix, reply in self.routes:
            if url.startswith(prefix):
                return reply(url) if callable(reply) else reply
        raise AssertionError(f"모르는 주소 {url}")


def js(obj, headers=None):
    return Got(200, headers or {}, json.dumps(obj).encode())


quiet = lambda *_: None


class GetOkTest(unittest.TestCase):
    def test_retry_after_timeout(self):
        from unittest import mock
        from report.collect.feeds import get_ok
        calls = []

        def flaky(url, headers):
            calls.append(url)
            if len(calls) == 1:
                raise TimeoutError("The read operation timed out")
            return Got(200, {}, b"ok")

        with mock.patch("report.collect.feeds.time.sleep"):
            self.assertEqual(get_ok(flaky, "https://example.com/feed").body, b"ok")
        self.assertEqual(len(calls), 2)

    def test_timeout_keeps_failing(self):
        from unittest import mock
        from report.collect.feeds import get_ok

        def dead(url, headers):
            raise TimeoutError("The read operation timed out")

        with mock.patch("report.collect.feeds.time.sleep"), self.assertRaises(TimeoutError):
            get_ok(dead, "https://example.com/feed")


class HtmlTextTest(unittest.TestCase):
    def test_tags_and_breaks(self):
        self.assertEqual(html_text("<p>자리표시 &amp; 글</p><p>둘째<br>줄</p><script>x</script>"), "자리표시 & 글\n둘째\n줄")


class PolicyKrTest(unittest.TestCase):
    XML = """<?xml version="1.0" encoding="UTF-8"?><response><header><resultCode>0</resultCode><resultMsg>OK</resultMsg></header>
    <body><NewsItem><NewsItemId>9001</NewsItemId><ContentsStatus>I</ContentsStatus><ModifyId>1</ModifyId>
    <ApproveDate>12/07/2026 09:30:00</ApproveDate><MinisterCode>시험부</MinisterCode><GroupingCode>brief</GroupingCode>
    <Title>자리표시 제목</Title><SubTitle1>자리표시 부제</SubTitle1><SubTitle2></SubTitle2><SubTitle3></SubTitle3>
    <ContentsType>H</ContentsType><DataContents>&lt;p&gt;자리표시 본문&lt;/p&gt;</DataContents>
    <OriginalUrl>https://www.korea.kr/briefing/pressReleaseView.do?newsId=9001</OriginalUrl></NewsItem>
    <NewsItem><NewsItemId>9002</NewsItemId><ApproveDate>12/07/2026 10:00:00</ApproveDate><GroupingCode>policy</GroupingCode>
    <Title>자리표시 정책뉴스</Title><ContentsType>T</ContentsType><DataContents>본문</DataContents></NewsItem>
    <totalCount>2</totalCount></body></response>"""

    def test_collect_days_and_shape(self):
        route = Router([(policy_kr.API_URL, Got(200, {}, self.XML.encode()))])
        sink = FakeSink()
        n = policy_kr.collect(route, sink, dt.date(2026, 12, 6), quiet, key="KEY", today=dt.date(2026, 12, 7))
        self.assertEqual(len(route.calls), 2)  # 하루씩
        q = parse_qs(urlparse(route.calls[0][0]).query)
        self.assertEqual((q["startDate"], q["endDate"]), (["20261206"], ["20261206"]))
        row = sink.rows["statements"][0]
        self.assertEqual(n, 4)
        self.assertEqual(row["source"], "policy_kr")
        self.assertEqual(row["actor"], "kr_gov")
        self.assertEqual(row["speaker"], "시험부")
        self.assertEqual(row["published_at"], "2026-12-07T00:30:00Z")  # 한국시간 09:30
        self.assertEqual(row["role"], "replay")
        self.assertEqual(row["original_text"], "자리표시 제목\n자리표시 부제\n\n자리표시 본문")

    def test_grouping_filter(self):
        route = Router([(policy_kr.API_URL, Got(200, {}, self.XML.encode()))])
        sink = FakeSink()
        policy_kr.collect(route, sink, dt.date(2026, 12, 7), quiet, grouping="brief", key="KEY", today=dt.date(2026, 12, 7))
        self.assertEqual([r["source_ref"] for r in sink.rows["statements"]], ["9001"])

    def test_gateway_error_has_no_key(self):
        bad = b"<OpenAPI_ServiceResponse><cmmMsgHeader><returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg><returnReasonCode>30</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>"
        with self.assertRaises(RuntimeError) as e:
            policy_kr.parse_items(bad)
        self.assertIn("30", str(e.exception))


    def test_latest_skips_press_rows(self):
        route = Router([(policy_kr.API_URL, Got(200, {}, self.XML.encode()))])
        sink = FakeSink()
        policy_kr.collect(route, sink, None, quiet, key="KEY", today=dt.date(2026, 12, 7))
        self.assertEqual(sink.latest_extra, {"source_ref": "not.like.press-*"})


def press_item(news_id, title, lead, date, dept):
    return f"""<li><a href="/briefing/pressReleaseView.do?newsId={news_id}&amp;pageIndex=1&amp;repCodeType=A">
      <span class="text"><strong>{title}</strong>
      <span class="lead">{lead}</span>
      <span class="source"><span>{date}</span><span>{dept}</span></span></span></a></li>"""


def press_page(items):
    # 목록 밖 링크(인기 뉴스)도 섞어 둬요. 날짜 · 부처 칸이 없어서 빠져야 해요.
    side = '<a href="/briefing/pressReleaseView.do?newsId=1"><strong>자리표시 인기 글</strong></a>'
    return Got(200, {}, ("<html><body><ul>" + "".join(items) + "</ul>" + side + "</body></html>").encode())


# 문서 보기 틀이 없는 본문 화면(본문을 못 받는 경우): 수집기는 목록의 앞부분을 써요.
NO_VIEWER = (press_kr.VIEW_URL, Got(200, {}, b"<html><body></body></html>"))
DOC = "/docViewer/result/2026.12/10/abc123"


def doc_view():
    return Got(200, {}, (
        '<div class="docConversion"><iframe src="/docViewer/iframe_skin/doc.html?fn=abc123&amp;rs=' + DOC + '"></iframe></div>'
    ).encode())


def doc_page(paras):
    return Got(200, {}, ("<div>" + "".join(paras) + "</div>").encode())


def para(*spans):
    return "<p style=\"x\">" + "".join(f"<span>{s}</span>" for s in spans) + "</p>"


class PressKrBodyTest(unittest.TestCase):
    NOW = dt.datetime(2026, 12, 10, 3, 0, tzinfo=dt.timezone.utc)
    DEPT = [("A", "A99999", "시험부")]
    LEAD = "자리표시 제목 자리표시 부제 - 자리표시 첫 문장은 여기서 끊..."

    def routes(self, extra=()):
        head = "<table><tr><td>" + para("보도자료") + "</td><td>" + para("보도시점") + "</td></tr></table>"
        page1 = doc_page([head, para("자리표시 ", "제목"), para("자리표시 부제 -"),
                          para("자리표시 첫 문장은 여기서 끊기지 않고&#160;이어져요."), para("둘째 문단은 쪽 끝에서")])
        page2 = doc_page([para("다음 쪽으로 이어져요."), para("마지막 문단이에요."),
                          "<table><tr><td>" + para("담당 부서") + "</td><td>" + para("자리표시 담당자") + "</td></tr></table>"])
        page3 = doc_page([para("붙임 1"), para("자리표시 붙임 글")])
        return [
            (press_kr.LIST_URL, press_page([press_item(9101, "자리표시 제목", self.LEAD, "2026.12.10", "시험부")])),
            *extra,
            (press_kr.VIEW_URL, doc_view()),
            (press_kr.BASE + DOC + "/abc123.xml", Got(200, {}, b"<index><filespage_cnt>3</filespage_cnt></index>")),
            (press_kr.BASE + DOC + "/abc123.files/1.html", page1),
            (press_kr.BASE + DOC + "/abc123.files/2.html", page2),
            (press_kr.BASE + DOC + "/abc123.files/3.html", page3),
        ]

    FULL = ("자리표시 제목\n\n자리표시 부제 -\n자리표시 첫 문장은 여기서 끊기지 않고 이어져요.\n"
            "둘째 문단은 쪽 끝에서 다음 쪽으로 이어져요.\n마지막 문단이에요.")

    def test_full_body_replaces_cut_lead(self):
        route = Router(self.routes())
        sink = FakeSink()
        press_kr.collect(route, sink, None, quiet, now=self.NOW, depts=self.DEPT)
        text = sink.rows["statements"][0]["original_text"]
        self.assertEqual(text, self.FULL)  # 머리 표 · 겹친 제목 · 담당자 표 · 붙임은 빠지고, 끊긴 쪽은 이어져요
        self.assertFalse(press_kr.is_cut(text))
        # 담당자 표가 나온 쪽 뒤(붙임)는 받지 않아요.
        self.assertFalse(any(u.endswith("/3.html") for u, _ in route.calls))

    def test_known_rows_skip_body(self):
        class Known(FakeSink):
            def known_refs(self, table, source, refs):
                return set(refs)
        route = Router(self.routes())
        press_kr.collect(route, Known(), None, quiet, now=self.NOW, depts=self.DEPT)
        self.assertFalse(any(u.startswith(press_kr.VIEW_URL) for u, _ in route.calls))

    def test_body_error_falls_back_to_lead(self):
        route = Router(self.routes(extra=[(press_kr.VIEW_URL, Got(404, {}, b""))]))
        sink = FakeSink()
        press_kr.collect(route, sink, None, quiet, now=self.NOW, depts=self.DEPT)
        self.assertEqual(sink.rows["statements"][0]["original_text"], "자리표시 제목\n\n" + self.LEAD)

    def test_end_marks_and_header(self):
        # 담당자 표 · 붙임 문서의 머리는 끝 표시예요. 본문 안의 '붙임 : …' 안내 줄은 끝 표시가 아니에요.
        for mark in ("담당 부서", "담당부서", "담당", "책임자", "참고", "붙임 1", "[별첨 2]", "담당 부서 자리표시과"):
            self.assertTrue(press_kr.is_end(mark), mark)
        for line in ("붙임 : 자리표시 개요. 끝.", "담당 공무원이 설명했다.", "참고로 자리표시 문장이에요."):
            self.assertFalse(press_kr.is_end(line), line)
        # 앞부분 · 제목과 맞는 문단이 없으면 머리 표의 칸만 걷어 내요.
        paras = ["보도자료", "보도시점", "2026. 12. 10.(목) 09:00", "< 12.10.(목) 석간 >", "배포", "2026.12.09.(수)",
                 "자리표시 본문 첫 문단", "둘째 문단", "담당부서", "자리표시 담당자"]
        self.assertEqual(press_kr.trim_body(paras, "", ""), ["자리표시 본문 첫 문단", "둘째 문단"])
        # 제목으로도 시작 자리를 찾아요.
        self.assertEqual(press_kr.trim_body(["보도자료", "자리표시 제목", "본문"], "다른 앞부분...", "자리표시 제목"),
                         ["자리표시 제목", "본문"])

    def test_phone_left_means_no_body(self):
        # 담당자 표를 못 알아봐 전화번호만 있는 문단이 남으면 본문을 쓰지 않아요(목록의 앞부분으로).
        page = doc_page([para("자리표시 제목"), para("자리표시 본문이에요."), para("자리표시 이름"), para("(000-000-0000)")])
        route = Router([
            (press_kr.VIEW_URL, doc_view()),
            (press_kr.BASE + DOC + "/abc123.xml", Got(200, {}, b"<index><filespage_cnt>1</filespage_cnt></index>")),
            (press_kr.BASE + DOC + "/abc123.files/1.html", page),
        ])
        self.assertIsNone(press_kr.fetch_body(route, "9101", "자리표시 제목 자리표시...", "자리표시 제목"))

    def test_refill_reads_root_env(self):
        # --refill도 다른 수집 명령처럼 맨 위 .env를 먼저 읽어야 해요(12/10: 빠져서 키를 못 찾았어요).
        import inspect
        src = inspect.getsource(press_kr.main)
        self.assertLess(src.index("load_root_env()"), src.index("Sink.from_env()"))

    def test_refill_only_cut_rows(self):
        class Store:
            def __init__(self):
                self.updates = []
                self.data = [
                    {"source_ref": "press-9101", "original_text": "자리표시 제목\n\n" + PressKrBodyTest.LEAD,
                     "korean_text": "자리표시 제목\n\n" + PressKrBodyTest.LEAD},
                    {"source_ref": "press-9102", "original_text": "끝까지 들어온 글이에요.", "korean_text": None},
                ]

            def rows(self, table, query):
                return self.data

            def update_text(self, table, source, ref, values):
                self.updates.append((ref, values))
                return 1

        route, store = Router(self.routes()), Store()
        self.assertEqual(press_kr.refill(route, store, quiet, dry=True), 1)
        self.assertEqual(store.updates, [])  # 보기만 하면 고치지 않아요
        self.assertEqual(press_kr.refill(route, store, quiet), 1)
        self.assertEqual(store.updates, [("press-9101", {"original_text": self.FULL, "korean_text": self.FULL})])


class PressKrTest(unittest.TestCase):
    NOW = dt.datetime(2026, 12, 10, 3, 0, tzinfo=dt.timezone.utc)  # 한국시간 12:00
    DEPT = [("A", "A99999", "시험부")]

    def test_parse_list(self):
        body = press_page([
            press_item(9101, "자리표시 &amp; 제목", "자리표시 앞부분&nbsp;한 줄<br>둘째 줄", "2026-12-10", "시험부"),
            press_item(9101, "자리표시 &amp; 제목", "겹친 글", "2026-12-10", "시험부"),
        ]).body
        items = press_kr.parse_list(body)
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0], {"news_id": "9101", "title": "자리표시 & 제목",
                                    "lead": "자리표시 앞부분 한 줄\n둘째 줄", "date": "2026-12-10", "dept": "시험부"})

    def test_collect_today_shape_and_query(self):
        route = Router([(press_kr.LIST_URL, press_page([
            press_item(9101, "자리표시 제목", "자리표시 앞부분", "2026.12.10", "시험부"),
            press_item(9100, "자리표시 어제 글", "", "2026.12.09", "시험부"),
        ])), NO_VIEWER])
        sink = FakeSink()
        n = press_kr.collect(route, sink, None, quiet, now=self.NOW, depts=self.DEPT)
        self.assertEqual(n, 2)
        self.assertEqual(sink.latest_extra, {"source_ref": "like.press-*"})
        q = parse_qs(urlparse(route.calls[0][0]).query)
        self.assertEqual((q["repCodeType"], q["repCode"], q["startDate"], q["endDate"], q["pageIndex"]),
                         (["A"], ["A99999"], ["2026-12-10"], ["2026-12-10"], ["1"]))
        today, past = sink.rows["statements"]
        self.assertEqual(today["source"], "policy_kr")
        self.assertEqual(today["source_ref"], "press-9101")
        self.assertEqual(today["speaker"], "시험부")
        self.assertEqual(today["actor"], "kr_gov")
        self.assertEqual(today["published_at"], "2026-12-10T03:00:00Z")  # 오늘 글은 가져온 시각
        self.assertEqual(today["original_text"], "자리표시 제목\n\n자리표시 앞부분")
        self.assertEqual(today["url"], "https://www.korea.kr/briefing/pressReleaseView.do?newsId=9101")
        self.assertEqual(today["role"], "replay")
        self.assertEqual(past["published_at"], "2026-12-09T00:00:00Z")  # 지난날 글은 그날 09:00 한국시간
        self.assertEqual(past["original_text"], "자리표시 어제 글")

    def test_pages_until_short(self):
        full = [press_item(9200 + i, f"자리표시 {i}", "", "2026-12-10", "시험부") for i in range(press_kr.PAGE_SIZE)]
        last = [press_item(9300, "자리표시 끝", "", "2026-12-10", "시험부")]

        def reply(url):
            return press_page(full if parse_qs(urlparse(url).query)["pageIndex"] == ["1"] else last)

        route = Router([(press_kr.LIST_URL, reply), NO_VIEWER])
        sink = FakeSink(latest=dt.datetime(2026, 12, 9, 1, 0, tzinfo=dt.timezone.utc))
        press_kr.collect(route, sink, None, quiet, now=self.NOW, depts=self.DEPT)
        self.assertEqual(len([u for u, _ in route.calls if u.startswith(press_kr.LIST_URL)]), 2)
        self.assertEqual(parse_qs(urlparse(route.calls[0][0]).query)["startDate"], ["2026-12-09"])
        self.assertEqual(len(sink.rows["statements"]), press_kr.PAGE_SIZE + 1)

    def test_error_status_stops(self):
        route = Router([(press_kr.LIST_URL, Got(404, {}, b""))])
        with self.assertRaises(RuntimeError):
            press_kr.collect(route, FakeSink(), None, quiet, now=self.NOW, depts=self.DEPT)

    @staticmethod
    def view_with(published):
        # 본문 화면 머리의 구조화 정보(12/12 화면 모양). 문서 보기 틀은 없어 본문은 목록의 앞부분을 써요.
        return Got(200, {}, ('<script type="application/ld+json">{"@type": "NewsArticle",\n'
                             f'  "datePublished": "{published}", \n  "author": {{"name": "시험부"}}}}</script>').encode())

    def test_published_from_view(self):
        # 12/11 18:16에 올라온 글을 다음 날 가져와도 그날 09:00이 아니라 실제 시각이 게시 시각이에요(12/12).
        now = dt.datetime(2026, 12, 12, 6, 37, tzinfo=dt.timezone.utc)  # 한국시간 12/12 15:37
        views = {"9401": "2026-12-11T18:16:23+09:00", "9402": "2026-12-12T15:20:05+09:00"}
        route = Router([
            (press_kr.LIST_URL, press_page([press_item(9401, "자리표시 어제 저녁 글", "", "2026.12.11", "시험부"),
                                            press_item(9402, "자리표시 오늘 글", "", "2026.12.12", "시험부")])),
            (press_kr.VIEW_URL, lambda url: self.view_with(views[parse_qs(urlparse(url).query)["newsId"][0]])),
        ])
        sink = FakeSink(latest=dt.datetime(2026, 12, 11, 7, 0, tzinfo=dt.timezone.utc))
        press_kr.collect(route, sink, None, quiet, now=now, depts=self.DEPT)
        past, today = sink.rows["statements"]
        self.assertEqual(past["published_at"], "2026-12-11T09:16:23Z")
        self.assertEqual(today["published_at"], "2026-12-12T06:20:05Z")  # 가져온 시각이 아니라 실제 시각
        self.assertEqual(today["collected_at"], "2026-12-12T06:37:00Z")

    def test_bad_published_falls_back(self):
        # 목록의 날짜와 다른 날 · 지금보다 뒤 · 읽을 수 없는 값은 믿지 않고 전 규칙(오늘 글은 가져온 시각, 지난날 글은 09:00)으로 둬요.
        for value in ("2026-12-08T18:00:00+09:00", "2026-12-10T13:30:00+09:00", "자리표시"):
            route = Router([
                (press_kr.LIST_URL, press_page([press_item(9501, "자리표시 오늘 글", "", "2026.12.10", "시험부"),
                                                press_item(9500, "자리표시 어제 글", "", "2026.12.09", "시험부")])),
                (press_kr.VIEW_URL, self.view_with(value)),
            ])
            sink = FakeSink()
            press_kr.collect(route, sink, None, quiet, now=self.NOW, depts=self.DEPT)
            today, past = sink.rows["statements"]
            self.assertEqual(today["published_at"], "2026-12-10T03:00:00Z", value)
            self.assertEqual(past["published_at"], "2026-12-09T00:00:00Z", value)

    def test_view_published_without_zone_is_kst(self):
        day = dt.date(2026, 12, 9)
        got = press_kr.view_published('"datePublished":"2026-12-09T10:05:00"', day, self.NOW)
        self.assertEqual(got, dt.datetime(2026, 12, 9, 1, 5, tzinfo=dt.timezone.utc))
        self.assertIsNone(press_kr.view_published(None, day, self.NOW))


def wh_item(post_id, title, when, cats, body="<p>자리표시 본문</p>"):
    cat = "".join(f"<category><![CDATA[{c}]]></category>" for c in cats)
    return (f"<item><title>{title}</title><link>https://www.whitehouse.gov/test/{post_id}/</link>"
            f"<pubDate>{when}</pubDate>{cat}<guid isPermaLink=\"false\">https://www.whitehouse.gov/?p={post_id}</guid>"
            f"<description><![CDATA[짧은 글]]></description>"
            f"<content:encoded><![CDATA[<nav>메뉴</nav>{body}<form><input/>검색</form>]]></content:encoded></item>")


def wh_feed(items):
    return Got(200, {}, ('<?xml version="1.0"?><rss xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel>'
                         + "".join(items) + "</channel></rss>").encode())


class WhiteHouseTest(unittest.TestCase):
    NOW = dt.datetime(2026, 12, 10, 5, 0, tzinfo=dt.timezone.utc)

    def test_shape_and_skip(self):
        route = Router([(whitehouse.FEED_URL, wh_feed([
            wh_item(901, "Placeholder Order &amp; Notice", "Wed, 09 Dec 2026 21:07:53 +0000", ["Presidential Actions", "Executive Orders"]),
            wh_item(900, "Placeholder Nomination", "Wed, 09 Dec 2026 20:00:00 +0000", ["Nominations & Appointments"]),
        ]))])
        sink = FakeSink()
        n = whitehouse.collect(route, sink, None, quiet, now=self.NOW)
        self.assertEqual(n, 1)
        self.assertEqual(sink.latest_extra, {"source_ref": "like.wh-*"})
        row = sink.rows["statements"][0]
        self.assertEqual(row["source"], "policy_us")
        self.assertEqual(row["source_ref"], "wh-901")
        self.assertEqual(row["actor"], "us_gov")
        self.assertEqual(row["published_at"], "2026-12-09T21:07:53Z")
        self.assertEqual(row["original_text"], "Placeholder Order & Notice\n\n자리표시 본문")  # 메뉴 · 입력칸은 빠져요
        self.assertEqual(row["url"], "https://www.whitehouse.gov/test/901/")
        self.assertEqual(row["role"], "replay")

    def test_pages_until_since(self):
        def reply(url):
            if "paged=2" in url:
                return wh_feed([wh_item(800, "Old", "Mon, 07 Dec 2026 10:00:00 +0000", ["Releases"])])
            return wh_feed([wh_item(902, "New", "Wed, 09 Dec 2026 10:00:00 +0000", ["Fact Sheets"])])

        route = Router([(whitehouse.FEED_URL, reply)])
        sink = FakeSink()
        whitehouse.collect(route, sink, dt.date(2026, 12, 8), quiet, now=self.NOW)
        self.assertEqual([u for u, _ in route.calls], [whitehouse.FEED_URL, whitehouse.FEED_URL + "?paged=2"])
        self.assertEqual([r["source_ref"] for r in sink.rows["statements"]], ["wh-902"])


class GovInfoTest(unittest.TestCase):
    def routes(self):
        listing = {"count": 3, "nextPage": None, "packages": [
            {"packageId": "DCPD-TEST01", "docClass": "PRESDOC"},
            {"packageId": "DCPD-TEST02", "docClass": "PRESDOC"},
            {"packageId": "DCPD-TEST03", "docClass": "PRESDOC"},
        ]}
        def summary(url):
            pid = url.split("/packages/")[1].split("/")[0]
            kind = "DIGEST" if pid.endswith("03") else "PRESDOC"
            return js({"packageId": pid, "title": f"자리표시 {pid}", "dateIssued": "2026-12-04", "documentType": kind,
                       "detailsLink": f"https://www.govinfo.gov/app/details/{pid}",
                       "download": {"txtLink": f"https://api.govinfo.gov/packages/{pid}/htm"}})
        return Router([
            ("https://api.govinfo.gov/published/2026-12-01?collection=CPD", js(listing)),
            ("https://api.govinfo.gov/packages/DCPD-TEST01/summary", summary),
            ("https://api.govinfo.gov/packages/DCPD-TEST02/summary", summary),
            ("https://api.govinfo.gov/packages/DCPD-TEST03/summary", summary),
            ("https://api.govinfo.gov/packages/", Got(200, {}, b"<html><pre>placeholder body</pre></html>")),
        ])

    def test_collect(self):
        route = self.routes()
        sink = FakeSink()
        govinfo.collect(route, sink, dt.date(2026, 12, 1), quiet, key="KEY", today=dt.date(2026, 12, 7))
        rows = sink.rows["statements"]
        self.assertEqual([r["source_ref"] for r in rows], ["DCPD-TEST01", "DCPD-TEST02"])  # 목차(DIGEST)는 빼요
        self.assertEqual(rows[0]["published_at"], "2026-12-04T05:00:00Z")  # 미국 동부 0시
        self.assertEqual(rows[0]["original_text"], "자리표시 DCPD-TEST01\n\nplaceholder body")
        self.assertTrue(all("api_key=KEY" in u for u, _ in route.calls))  # 내려받기 주소에도 키를 붙여요

    def test_next_page_gets_key(self):
        self.assertEqual(govinfo.with_key("https://api.govinfo.gov/x?offsetMark=AB", "K"),
                         "https://api.govinfo.gov/x?offsetMark=AB&api_key=K")


class TruthSocialTest(unittest.TestCase):
    ACC = (truth_social.Account("test_us", "us_gov"),)

    def page(self, posts, nxt=None):
        body = {"data": posts}
        if nxt:
            body["next_max_id"] = nxt
        return js(body, {"x-credits-remaining": "97"})

    def post(self, i, hours_ago, **kw):
        t = dt.datetime(2026, 12, 7, 12, tzinfo=dt.timezone.utc) - dt.timedelta(hours=hours_ago)
        p = {"id": str(100000 + i), "created_at": t.strftime("%Y-%m-%dT%H:%M:%S.000Z"),
             "content": f"<p>자리표시 글 {i}</p>", "url": None, "reblog": None, "in_reply_to_id": None}
        p.update(kw)
        return p

    def test_filters_and_stops(self):
        last = dt.datetime(2026, 12, 7, 0, tzinfo=dt.timezone.utc)
        pages = [
            self.page([self.post(5, 1), self.post(4, 2, reblog={"id": "1"}), self.post(3, 3, in_reply_to_id="9")], nxt="100003"),
            self.page([self.post(2, 4, content="<p>https://example.com/x</p>"), self.post(1, 20)], nxt="100001"),
        ]
        route = Router([(truth_social.API, lambda url: pages.pop(0))])
        sink = FakeSink(latest=last)
        truth_social.collect(route, sink, None, quiet, key="KEY", accounts=self.ACC)
        rows = sink.rows["statements"]
        self.assertEqual([r["source_ref"] for r in rows], ["100005"])  # 리트루스 · 답글 · 주소만 · 지난 글 빼요
        self.assertEqual(rows[0]["source"], "truth")
        self.assertEqual(rows[0]["url"], "https://truthsocial.com/@test_us/100005")
        self.assertEqual(len(route.calls), 2)  # 둘째 쪽의 가장 오래된 글이 마지막 글보다 앞이라 멈춰요
        self.assertEqual(route.calls[0][1]["Authorization"], "Bearer KEY")
        self.assertEqual(parse_qs(urlparse(route.calls[1][0]).query)["after"], ["100003"])


class DartTest(unittest.TestCase):
    def test_collect_ours_only(self):
        def reply(url):
            page = parse_qs(urlparse(url).query)["page_no"][0]
            items = {"1": [{"rcept_no": "20261207000001", "corp_name": "시험회사", "stock_code": "000001",
                            "report_nm": "자리표시  보고서", "rcept_dt": "20261207"},
                           {"rcept_no": "20261207000002", "corp_name": "다른회사", "stock_code": "999999",
                            "report_nm": "자리표시", "rcept_dt": "20261207"}],
                     "2": [{"rcept_no": "20261207000003", "corp_name": "비상장", "stock_code": " ",
                            "report_nm": "자리표시", "rcept_dt": "20261207"}]}[page]
            return js({"status": "000", "message": "정상", "total_page": 2, "list": items})
        route = Router([(dart.API_URL, reply)])
        sink = FakeSink(codes={"국내": {"000001": "K9999"}})
        dart.collect(route, sink, dt.date(2026, 12, 7), quiet, key="KEY", today=dt.date(2026, 12, 7), pause=0)
        rows = sink.rows["disclosures"]
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["stock_id"], "K9999")
        self.assertEqual(rows[0]["title"], "자리표시 보고서")
        self.assertEqual(rows[0]["filed_at"], "2026-12-06T15:00:00Z")
        self.assertEqual(rows[0]["url"], "https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20261207000001")

    def test_no_data_and_error(self):
        route = Router([(dart.API_URL, js({"status": "013", "message": "조회된 데이타가 없습니다."}))])
        sink = FakeSink(codes={"국내": {}})
        self.assertEqual(dart.collect(route, sink, dt.date(2026, 12, 7), quiet, key="K", today=dt.date(2026, 12, 7), pause=0), 0)
        route = Router([(dart.API_URL, js({"status": "020", "message": "요청 제한"}))])
        with self.assertRaises(RuntimeError):
            dart.collect(route, sink, dt.date(2026, 12, 7), quiet, key="K", today=dt.date(2026, 12, 7), pause=0)


class SecTest(unittest.TestCase):
    def test_collect_8k(self):
        tickers = {"0": {"cik_str": 1234, "ticker": "TSTA", "title": "Test A"},
                   "1": {"cik_str": 5678, "ticker": "TST-B", "title": "Test B"}}
        sub = {"name": "TEST A CORP", "filings": {"recent": {
            "accessionNumber": ["0000001234-26-000010", "0000001234-26-000009", "0000001234-26-000001"],
            "filingDate": ["2026-12-04", "2026-12-03", "2026-11-01"],
            "form": ["8-K", "10-Q", "8-K"],
            "items": ["2.02,9.01", "", "7.01"],
            "primaryDocument": ["tsta-8k.htm", "q.htm", "old.htm"],
        }}}
        route = Router([
            (sec_8k.TICKERS_URL, js(tickers)),
            ("https://data.sec.gov/submissions/CIK0000001234.json", js(sub)),
            ("https://data.sec.gov/submissions/CIK0000005678.json", js({"name": "TEST B", "filings": {"recent": {}}})),
        ])
        sink = FakeSink(codes={"해외": {"TSTA": "U9001", "TST.B": "U9002", "NOPE": "U9003"}})
        sec_8k.collect(route, sink, dt.date(2026, 12, 1), quiet, agent="Test agent", today=dt.date(2026, 12, 7), pause=0)
        rows = sink.rows["disclosures"]
        self.assertEqual(len(rows), 1)
        r = rows[0]
        self.assertEqual((r["stock_id"], r["title"], r["items"]), ("U9001", "8-K Item 2.02, 9.01", ["2.02", "9.01"]))
        self.assertEqual(r["url"], "https://www.sec.gov/Archives/edgar/data/1234/000000123426000010/tsta-8k.htm")
        self.assertEqual(r["filed_at"], "2026-12-04T05:00:00Z")
        self.assertTrue(all(h["User-Agent"] == "Test agent" for _, h in route.calls))
        self.assertEqual(len(route.calls), 3)  # 티커표 1 + 회사 2(BRK.B 모양 티커도 맞춰요)


if __name__ == "__main__":
    unittest.main()
