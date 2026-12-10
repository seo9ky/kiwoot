"""키움 받기 시험. 키움을 부르지 않고 가짜 응답으로만 해요. 가격은 지어낸 숫자예요."""
import datetime as dt
import json
import unittest

from report.kiwoom.client import MIN_INTERVAL, Kiwoom, KiwoomError, Reply, keys_only, number, over_limit
import dataclasses

from report.kiwoom.daily import INDEX_CODES, INDEX_SPEC, STOCK_SPEC, fetch_daily, parse_row
from report.kiwoom.load_daily import needs_full_reload, pick


def days(n, end=dt.date(2026, 11, 30)):
    out, d = [], end
    while len(out) < n:
        if d.weekday() < 5:
            out.append(d)
        d -= dt.timedelta(days=1)
    return out  # 최근 날부터


class FakeKiwoom:
    """토큰 발급과 ka10081을 흉내. 한 쪽에 page줄, 최근 날부터 과거로."""

    def __init__(self, n=25, page=10, fail_429=0, api="ka10081", list_key="stk_dt_pole_chart_qry"):
        self.dates, self.page, self.fail_429, self.seen = days(n), page, fail_429, []
        self.api, self.list_key = api, list_key

    def __call__(self, url, headers, data):
        body = json.loads(data)
        self.seen.append((url, dict(headers), body))
        if url.endswith("/oauth2/token"):
            assert body == {"grant_type": "client_credentials", "appkey": "APP", "secretkey": "SECRET"}
            return Reply(200, {"token": "TKN", "token_type": "bearer", "expires_dt": "20261207000000", "return_code": 0}, {})
        if self.fail_429:
            self.fail_429 -= 1
            return Reply(429, {}, {})
        assert headers["authorization"] == "Bearer TKN" and headers["api-id"] == self.api
        if self.api == "ka10081":
            assert body["upd_stkpc_tp"] == "1"
        start = int(headers.get("next-key", "0"))
        chunk = self.dates[start:start + self.page]
        rows = [{"dt": d.strftime("%Y%m%d"), "cur_prc": f"{1000 + i}", "open_pric": "+990", "high_pric": "1010",
                 "low_pric": "-980", "trde_qty": "12345"} for i, d in enumerate(chunk, start)]
        more = start + self.page < len(self.dates)
        hdr = {"cont-yn": "Y", "next-key": str(start + self.page)} if more else {"cont-yn": "N"}
        return Reply(200, {self.list_key: rows, "return_code": 0}, hdr)


def client(fake):
    return Kiwoom("APP", "SECRET", transport=fake, sleep=lambda s: None)


class KiwoomTest(unittest.TestCase):
    def test_number(self):
        self.assertEqual(number("+1,234"), 1234.0)
        self.assertEqual(number("-980"), 980.0)
        self.assertIsNone(number(""))
        self.assertIsNone(number(None))

    def test_parse_row(self):
        r = parse_row({"dt": "20261130", "cur_prc": "1000", "open_pric": "+990", "trde_qty": "5"})
        self.assertEqual((r["trade_date"], r["close"], r["open"], r["volume"]), (dt.date(2026, 11, 30), 1000.0, 990.0, 5))
        self.assertIsNone(parse_row({"dt": "", "cur_prc": "1"}))

    def test_paging_until_since(self):
        fake = FakeKiwoom(n=25, page=10)
        dates = fake.dates
        rows = fetch_daily(client(fake), STOCK_SPEC, "005930", since=dates[14], until=dates[0])
        self.assertEqual([r["trade_date"] for r in rows], sorted(dates[:15]))
        calls = [s for s in fake.seen if not s[0].endswith("/oauth2/token")]
        self.assertEqual(len(calls), 2)  # 15일이 넘어간 둘째 쪽에서 멈춤
        self.assertEqual(calls[0][2]["base_dt"], dates[0].strftime("%Y%m%d"))
        self.assertNotIn("next-key", calls[0][1])
        self.assertEqual(calls[1][1]["next-key"], "10")
        self.assertEqual(len([s for s in fake.seen if s[0].endswith("/oauth2/token")]), 1)  # 토큰은 한 번

    def test_retry_on_429(self):
        fake = FakeKiwoom(n=5, page=10, fail_429=2)
        rows = fetch_daily(client(fake), STOCK_SPEC, "005930", since=fake.dates[-1], until=fake.dates[0])
        self.assertEqual(len(rows), 5)

    def test_retry_on_limit_message(self):
        # 키움은 한도 초과도 HTTP 200에 글로 보낼 수 있어요(코드 값은 지어낸 것)
        fake = FakeKiwoom(n=5, page=10)
        left = [3]

        def limited(url, headers, data):
            if not url.endswith("/oauth2/token") and left[0]:
                left[0] -= 1
                return Reply(200, {"return_code": 5, "return_msg": "허용된 요청 개수를 초과하였습니다"}, {})
            return fake(url, headers, data)

        rows = fetch_daily(client(limited), STOCK_SPEC, "005930", since=fake.dates[-1], until=fake.dates[0])
        self.assertEqual(len(rows), 5)

    def test_limit_keeps_failing(self):
        def limited(url, headers, data):
            if url.endswith("/oauth2/token"):
                return Reply(200, {"token": "TKN", "return_code": 0}, {})
            return Reply(200, {"return_code": 5, "return_msg": "요청 한도를 초과했어요"}, {})

        with self.assertRaises(KiwoomError):
            client(limited).call("ka10081", "/api/dostk/chart", {"stk_cd": "005930"})

    def test_over_limit(self):
        self.assertTrue(over_limit(Reply(429, {}, {})))
        self.assertTrue(over_limit(Reply(200, {"return_code": 5, "return_msg": "허용된 요청 개수를 초과하였습니다"}, {})))
        self.assertFalse(over_limit(Reply(200, {"return_code": 0, "return_msg": "정상적으로 처리되었습니다"}, {})))
        self.assertFalse(over_limit(Reply(200, {"return_code": 2, "return_msg": "종목코드가 없습니다"}, {})))

    def test_default_interval_under_three_per_second(self):
        self.assertGreaterEqual(MIN_INTERVAL, 1 / 3)
        waits = []
        clock = [0.0]
        k = Kiwoom("APP", "SECRET", transport=FakeKiwoom(n=5), sleep=waits.append, clock=lambda: clock[0])
        k.token()
        k.call("ka10081", "/api/dostk/chart", {"stk_cd": "005930", "upd_stkpc_tp": "1"})
        self.assertEqual(waits, [MIN_INTERVAL])

    def test_retry_on_timeout(self):
        fake = FakeKiwoom(n=5, page=10)
        failures = [2]

        def flaky(url, headers, data):
            if not url.endswith("/oauth2/token") and failures[0]:
                failures[0] -= 1
                raise TimeoutError("The read operation timed out")
            return fake(url, headers, data)

        rows = fetch_daily(client(flaky), STOCK_SPEC, "005930", since=fake.dates[-1], until=fake.dates[0])
        self.assertEqual(len(rows), 5)

    def test_timeout_keeps_failing(self):
        def dead(url, headers, data):
            raise TimeoutError("The read operation timed out")

        with self.assertRaises(KiwoomError):
            client(dead).token()

    def test_unconfirmed_spec_refused(self):
        unconfirmed = dataclasses.replace(INDEX_SPEC, confirmed=False)
        with self.assertRaises(KiwoomError):
            fetch_daily(client(FakeKiwoom()), unconfirmed, "001", dt.date(2026, 1, 1), dt.date(2026, 2, 1))

    def test_index_daily(self):
        fake = FakeKiwoom(n=12, page=10, api="ka20006", list_key="inds_dt_pole_qry")
        rows = fetch_daily(client(fake), INDEX_SPEC, INDEX_CODES["KOSPI"], since=fake.dates[-1], until=fake.dates[0])
        self.assertEqual(len(rows), 12)
        calls = [s for s in fake.seen if not s[0].endswith("/oauth2/token")]
        self.assertEqual(calls[0][2], {"inds_cd": "001", "base_dt": fake.dates[0].strftime("%Y%m%d")})

    def test_token_error_hides_keys(self):
        def bad(url, headers, data):
            return Reply(401, {"return_code": 3, "return_msg": "인증 실패"}, {})
        with self.assertRaises(KiwoomError) as e:
            client(bad).token()
        self.assertNotIn("SECRET", str(e.exception))
        self.assertNotIn("APP", str(e.exception))

    def test_keys_only(self):
        shape = keys_only({"a": [{"dt": "20261130", "cur_prc": "1"}], "return_code": 0})
        self.assertEqual(shape, {"a": ["1개", {"dt": "str", "cur_prc": "str"}], "return_code": "int"})


class LoadTest(unittest.TestCase):
    def test_reload_when_adjusted_close_changes(self):
        d = dt.date(2026, 11, 27)
        self.assertFalse(needs_full_reload({d: 1000.0}, [{"trade_date": d, "close": 1004.0}]))
        self.assertTrue(needs_full_reload({d: 1000.0}, [{"trade_date": d, "close": 500.0}]))  # 2:1 분할

    def test_pick_domestic(self):
        stocks = [
            {"id": "K1", "market": "국내", "kiwoom_code": "000001", "sector_id": "N01"},
            {"id": "K2", "market": "국내", "kiwoom_code": "000002", "sector_id": "N02"},
            {"id": "U1", "market": "해외", "kiwoom_code": "AAA", "sector_id": "N01"},
        ]
        self.assertEqual([s["id"] for s in pick(stocks, None, None)], ["K1", "K2"])
        self.assertEqual([s["id"] for s in pick(stocks, ["N01"], None)], ["K1"])
        self.assertEqual([s["id"] for s in pick(stocks, None, ["000002"])], ["K2"])



class FakeUsPages:
    """usa06012 가짜: 하루 한 줄씩, 한 쪽에 5줄. forward면 strt_dt부터 앞으로, 아니면 과거로(지어낸 가격)."""

    def __init__(self, days, forward=False):
        self.days, self.forward, self.bodies = sorted(days), forward, []

    def pages(self, api_id, path, body, max_pages=200):
        self.bodies.append(dict(body))
        start = dt.datetime.strptime(body["strt_dt"], "%Y%m%d").date()
        if self.forward:
            seq = [d for d in self.days if d >= start]
        else:
            seq = [d for d in reversed(self.days) if d <= start]
        for i in range(0, len(seq), 5):
            yield {"return_code": 0, "result_list": [
                {"dt": d.strftime("%Y%m%d"), "cur_prc": "+101.2500", "open_pric": "100.0000", "high_pric": "102.0000",
                 "low_pric": "99.5000", "acc_trde_qty": "12345"} for d in seq[i:i + 5]]}


class UsDailyTest(unittest.TestCase):
    DAYS = [dt.date(2026, 11, 1) + dt.timedelta(days=i) for i in range(30)]
    LATER = dt.datetime(2026, 12, 20, tzinfo=dt.timezone.utc)

    def test_last_complete_day(self):
        from report.kiwoom.daily import us_last_complete_day
        kst = dt.timezone(dt.timedelta(hours=9))
        # 한국 12/10(목) 13:40 = 뉴욕 12/9(수) 23:40 → 12/9 장은 끝남
        self.assertEqual(us_last_complete_day(dt.datetime(2026, 12, 10, 13, 40, tzinfo=kst)), dt.date(2026, 12, 9))
        # 한국 12/10 23:40 = 뉴욕 12/10 09:40(장중) → 아직 12/9
        self.assertEqual(us_last_complete_day(dt.datetime(2026, 12, 10, 23, 40, tzinfo=kst)), dt.date(2026, 12, 9))
        # 한국 12/14(월) 03:00 = 뉴욕 12/13(일) → 금요일 12/11
        self.assertEqual(us_last_complete_day(dt.datetime(2026, 12, 14, 3, 0, tzinfo=kst)), dt.date(2026, 12, 11))

    def test_drops_unfinished_day(self):
        from report.kiwoom.daily import fetch_us_daily
        fake = FakeUsPages(self.DAYS)
        now = dt.datetime(2026, 11, 21, 4, 40, tzinfo=dt.timezone.utc)  # 뉴욕 11/20 23:40 → 11/20까지
        rows = fetch_us_daily(fake, "ND", "TSTA", self.DAYS[10], self.DAYS[25], now=now)
        self.assertEqual(rows[-1]["trade_date"], dt.date(2026, 11, 20))

    def test_backward_like_domestic(self):
        from report.kiwoom.daily import fetch_us_daily
        fake = FakeUsPages(self.DAYS)
        rows = fetch_us_daily(fake, "ND", "TSTA", self.DAYS[10], self.DAYS[20], now=self.LATER)
        self.assertEqual([r["trade_date"] for r in rows], self.DAYS[10:21])
        self.assertEqual(rows[0]["close"], 101.25)
        self.assertEqual(rows[0]["volume"], 12345)
        self.assertEqual(fake.bodies[0], {"stex_tp": "ND", "stk_cd": "TSTA", "strt_dt": "20261121",
                                          "upd_stkpc_tp": "1", "exrt_appl_tp": "0"})
        self.assertEqual(len(fake.bodies), 1)

    def test_forward_start_date(self):
        from report.kiwoom.daily import fetch_us_daily
        fake = FakeUsPages(self.DAYS, forward=True)
        rows = fetch_us_daily(fake, "NY", "TSTB", self.DAYS[10], self.DAYS[20], now=self.LATER)
        self.assertEqual([r["trade_date"] for r in rows], self.DAYS[10:21])
        self.assertEqual([b["strt_dt"] for b in fake.bodies], ["20261121", "20261111"])  # 앞으로 가면 since로 다시

    def test_pick_us_and_exchange(self):
        from report.kiwoom.daily import US_EXCHANGE
        stocks = [{"market": "국내", "sector_id": "N01", "kiwoom_code": "000001"},
                  {"market": "해외", "sector_id": "N01", "kiwoom_code": "TSTA", "kiwoom_market": "NASDAQ"}]
        self.assertEqual([s["kiwoom_code"] for s in pick(stocks, None, None, "해외")], ["TSTA"])
        self.assertEqual([s["kiwoom_code"] for s in pick(stocks, None, None)], ["000001"])
        self.assertEqual(US_EXCHANGE["NASDAQ"], "ND")


if __name__ == "__main__":
    unittest.main()
