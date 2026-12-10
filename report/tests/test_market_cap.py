"""시가총액 받기 시험. 키움을 부르지 않고 가짜 응답으로만 해요. 값은 지어낸 숫자예요."""
import json
import unittest

from report.kiwoom.client import Kiwoom, Reply
from report.kiwoom.market_cap import ShapeError, market_cap


def client(answer):
    def send(url, headers, data):
        if url.endswith("/oauth2/token"):
            return Reply(200, {"token": "TKN", "return_code": 0}, {})
        assert url.endswith("/api/dostk/stkinfo") and headers["api-id"] == "ka10001"
        assert json.loads(data) == {"stk_cd": "000001"}
        return Reply(200, answer, {})
    return Kiwoom("APP", "SECRET", transport=send, sleep=lambda s: None)


class MarketCapTest(unittest.TestCase):
    def test_value(self):
        self.assertEqual(market_cap(client({"mac": "12,345", "return_code": 0}), "000001"), 12345.0)

    def test_empty_is_none(self):
        self.assertIsNone(market_cap(client({"mac": "", "return_code": 0}), "000001"))
        self.assertIsNone(market_cap(client({"mac": "0", "return_code": 0}), "000001"))

    def test_missing_field_stops(self):
        with self.assertRaises(ShapeError) as e:
            market_cap(client({"stk_cd": "000001", "cap": "1", "return_code": 0}), "000001")
        self.assertIn("'cap': 'str'", str(e.exception))



def us_client(answer):
    def send(url, headers, data):
        if url.endswith("/oauth2/token"):
            return Reply(200, {"token": "TKN", "return_code": 0}, {})
        assert url.endswith("/api/us/mrkcond") and headers["api-id"] == "usa20100"
        assert json.loads(data) == {"stex_tp": "ND", "stk_cd": "TSTA"}
        return Reply(200, answer, {})
    return Kiwoom("APP", "SECRET", transport=send, sleep=lambda s: None)


class UsMarketCapTest(unittest.TestCase):
    def test_to_eok_won(self):
        from report.kiwoom.market_cap import us_market_cap
        # 2,000,000천USD(= 20억 달러) × 1,400원 = 2조 8천억 원 = 28,000억원
        value, rate = us_market_cap(us_client({"mac": "2,000,000", "base_exrt": "1,400.00", "return_code": 0}), "ND", "TSTA")
        self.assertAlmostEqual(value, 28000.0)
        self.assertEqual(rate, 1400.0)

    def test_empty_and_shape(self):
        from report.kiwoom.market_cap import us_market_cap
        self.assertIsNone(us_market_cap(us_client({"mac": "", "base_exrt": "1,400.00", "return_code": 0}), "ND", "TSTA"))
        self.assertIsNone(us_market_cap(us_client({"mac": "10", "base_exrt": "", "return_code": 0}), "ND", "TSTA"))
        with self.assertRaises(ShapeError):
            us_market_cap(us_client({"mac": "10", "return_code": 0}), "ND", "TSTA")


if __name__ == "__main__":
    unittest.main()
