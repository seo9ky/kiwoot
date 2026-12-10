"""실시간 시세(0B) 시험. 키움 · DB · 채널을 부르지 않아요. 값과 종목은 지어낸 것이에요."""
import json
import unittest

from report.kiwoom.realtime import Broadcast, Latest, is_ping, plain_code, realtime_base, reg_packet, ticks

BY_CODE = {"000001": "K9001", "000002": "K9002"}


def real(*rows):
    return {"trnm": "REAL", "data": [{"type": t, "name": "주식체결", "item": i, "values": v} for t, i, v in rows]}


class PacketTest(unittest.TestCase):
    def test_reg_packet_shape(self):
        self.assertEqual(
            reg_packet(["000001", "000002"]),
            {"trnm": "REG", "grp_no": "1", "refresh": "1", "data": [{"item": ["000001", "000002"], "type": ["0B"]}]},
        )

    def test_ping(self):
        self.assertTrue(is_ping({"trnm": "PING"}))
        self.assertTrue(is_ping("PING"))
        self.assertFalse(is_ping({"trnm": "REAL"}))

    def test_plain_code(self):
        self.assertEqual(plain_code("000001_NX"), "000001")
        self.assertEqual(plain_code("000001"), "000001")


class TicksTest(unittest.TestCase):
    def test_price_unsigned_rate_signed(self):
        msg = real(("0B", "000001", {"10": "-20800", "11": "-50", "12": "-0.24"}),
                   ("0B", "000002", {"10": "+1500", "11": "+30", "12": "+2.04"}))
        self.assertEqual(ticks(msg, BY_CODE), [
            {"stock_id": "K9001", "price": 20800.0, "change_pct": -0.24},
            {"stock_id": "K9002", "price": 1500.0, "change_pct": 2.04},
        ])

    def test_skips_other_types_unknown_codes_and_empty_price(self):
        msg = real(("0D", "000001", {"10": "100"}), ("0B", "999999", {"10": "100"}), ("0B", "000002", {"10": ""}))
        self.assertEqual(ticks(msg, BY_CODE), [])
        self.assertEqual(ticks({"trnm": "REG", "return_code": 0}, BY_CODE), [])


class LatestTest(unittest.TestCase):
    def test_sends_only_changes(self):
        latest = Latest()
        latest.add([{"stock_id": "K9001", "price": 100.0, "change_pct": 1.0},
                    {"stock_id": "K9001", "price": 101.0, "change_pct": 2.0}])
        self.assertEqual(latest.changed("T1"), [{"stock_id": "K9001", "price": 101.0, "change_pct": 2.0, "quoted_at": "T1"}])
        self.assertEqual(latest.changed("T2"), [])
        latest.add([{"stock_id": "K9001", "price": 101.0, "change_pct": 2.0}])
        self.assertEqual(latest.changed("T3"), [])
        latest.add([{"stock_id": "K9001", "price": 100.0, "change_pct": 1.0}])
        self.assertEqual(len(latest.changed("T4")), 1)


class BroadcastTest(unittest.TestCase):
    def test_base(self):
        self.assertEqual(realtime_base("https://abc.supabase.co/rest/v1/"), "https://abc.supabase.co/realtime/v1")
        with self.assertRaises(ValueError):
            realtime_base("https://example.com")

    def test_public_quotes_message(self):
        sent = []
        cast = Broadcast("https://abc.supabase.co", "KEY", send=lambda m, u, h, d: sent.append((m, u, json.loads(d))) or (202, None))
        cast.quotes([{"stock_id": "K9001", "price": 1.0, "change_pct": 0.0, "quoted_at": "T"}])
        method, url, body = sent[0]
        self.assertEqual((method, url), ("POST", "https://abc.supabase.co/realtime/v1/api/broadcast"))
        msg = body["messages"][0]
        self.assertEqual((msg["topic"], msg["event"], msg["private"]), ("live-quotes", "quotes", False))
        self.assertEqual(msg["payload"]["rows"][0]["stock_id"], "K9001")

    def test_failure_raises(self):
        cast = Broadcast("https://abc.supabase.co", "KEY", send=lambda *a: (500, None))
        with self.assertRaises(RuntimeError):
            cast.quotes([])


if __name__ == "__main__":
    unittest.main()
