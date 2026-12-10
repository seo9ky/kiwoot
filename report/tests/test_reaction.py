"""과거 반응 판정 시험. 돌리기(저장소 맨 위에서): python3 -m unittest discover -s report/tests -t .

가격은 모두 지어낸 숫자열이에요(실제 시세 아님). 손으로 답을 낼 수 있게 이렇게 만들었어요.
    지수 하루 수익률: +1%, −1%를 번갈아
    종목 하루 수익률: α + β × 지수 수익률 + e,  α = 0.1%, β = 1.5
    e(잔차): +1%, +1%, −1%, −1%를 되풀이
그러면 120일 추정 구간에서 e의 평균은 0이고 지수 수익률과 곱한 합도 0이라,
최소제곱이 α·β를 그대로 돌려주고, σ = √(120 × 0.01² / 118) 이에요(자유도 L−2).
판정 기준선 = √2 × σ ≈ 0.0142615 예요(12/9부터. 그 전은 1.96 × √2 × σ).
"""
import math
import unittest
from datetime import date, datetime, time, timedelta, timezone

from report import reaction
from report.reaction import Params, Reaction, base_date_for, count_signal, judge, judgement_dates

ALPHA, BETA, S = 0.001, 1.5, 0.01
N_DAYS = 200
EVENT = 160  # 기준일의 자리(0부터). 추정 구간은 21~140번째


def weekdays(start: date, n: int):
    out, d = [], start
    while len(out) < n:
        if d.weekday() < 5:
            out.append(d)
        d += timedelta(days=1)
    return out


CAL = weekdays(date(2025, 1, 6), N_DAYS)


def market_return(k: int) -> float:
    return 0.01 if k % 2 else -0.01


def residual(k: int) -> float:
    return S if k % 4 in (0, 1) else -S


def build(event_extra=(0.0, 0.0), first=0):
    """지어낸 종가. event_extra는 기준일·다음 날 종목 수익률에 더할 값."""
    idx, stock = {CAL[0]: 1000.0}, {}
    for k in range(1, N_DAYS):
        idx[CAL[k]] = idx[CAL[k - 1]] * (1 + market_return(k))
    price = 100.0
    stock[CAL[0]] = price
    for k in range(1, N_DAYS):
        r = ALPHA + BETA * market_return(k) + residual(k)
        if k == EVENT:
            r = ALPHA + BETA * market_return(k) + event_extra[0]
        if k == EVENT + 1:
            r = ALPHA + BETA * market_return(k) + event_extra[1]
        price *= 1 + r
        stock[CAL[k]] = price
    stock = {d: p for d, p in stock.items() if CAL.index(d) >= first}
    return stock, idx


SIGMA = math.sqrt(120 * S**2 / 118)
LIMIT = math.sqrt(2) * SIGMA


class JudgeTest(unittest.TestCase):
    def test_hand_values(self):
        self.assertAlmostEqual(LIMIT, 0.0142615, places=6)
        stock, idx = build((0.015, 0.015))
        r = judge(stock, idx, CAL, CAL[EVENT])
        self.assertEqual(r.est_days, 120)
        self.assertAlmostEqual(r.alpha, ALPHA, places=10)
        self.assertAlmostEqual(r.beta, BETA, places=10)
        self.assertAlmostEqual(r.sigma, SIGMA, places=10)
        self.assertAlmostEqual(r.car2, 0.03, places=10)
        self.assertEqual(r.verdict, "up")  # 0.03 > 0.01426

    def test_none_and_down(self):
        stock, idx = build((0.007, 0.007))  # 0.014 < 0.01426
        self.assertEqual(judge(stock, idx, CAL, CAL[EVENT]).verdict, "none")
        stock, idx = build((0.0075, 0.0075))  # 0.015 > 0.01426
        self.assertEqual(judge(stock, idx, CAL, CAL[EVENT]).verdict, "up")
        stock, idx = build((-0.015, -0.015))
        self.assertEqual(judge(stock, idx, CAL, CAL[EVENT]).verdict, "down")
        stock, idx = build((-0.007, -0.007))
        self.assertEqual(judge(stock, idx, CAL, CAL[EVENT]).verdict, "none")

    def test_window_excludes_gap_and_event(self):
        # 추정 구간 밖(기준일 앞 19일, 기준일 뒤)의 가격을 흔들어도 α·β·σ는 같아요
        stock, idx = build((0.015, 0.015))
        for k in list(range(EVENT - 19, EVENT)) + list(range(EVENT + 2, N_DAYS)):
            stock[CAL[k]] *= 1.5 if k % 3 else 0.7
        stock_base, _ = build((0.015, 0.015))
        a = judge(stock, idx, CAL, CAL[EVENT])
        b = judge(stock_base, idx, CAL, CAL[EVENT])
        # 기준일 전날 종가가 바뀌어 car2는 달라질 수 있으니 α·β·σ만 견줘요
        self.assertAlmostEqual(a.sigma, b.sigma, places=12)
        self.assertAlmostEqual(a.beta, b.beta, places=12)

    def test_skip_same_sector_dates(self):
        stock, idx = build((0.015, 0.015))
        # 12/10 규칙: 뺀 날만큼 더 과거로 가서 120일을 채워요. 달력은 0번째부터라 수익률은 1~20번째가 더 있어요
        skip20 = {CAL[k] for k in range(21, 41)}
        r = judge(stock, idx, CAL, CAL[EVENT], skip_dates=skip20)
        self.assertEqual((r.verdict != "insufficient", r.est_days), (True, 120))  # 41~140번째 100일 + 1~20번째 20일
        skip60 = {CAL[k] for k in range(21, 81)}
        self.assertEqual(judge(stock, idx, CAL, CAL[EVENT], skip_dates=skip60).est_days, 80)  # 81~140 60일 + 1~20 20일
        skip61 = {CAL[k] for k in range(21, 82)}
        r = judge(stock, idx, CAL, CAL[EVENT], skip_dates=skip61)
        self.assertEqual((r.verdict, r.est_days), ("insufficient", 79))

    def test_extend_stops_at_span(self):
        # 늘리는 범위를 120거래일로 막으면 처음 규칙(그 앞 120거래일에서 빼기만)과 같아요
        stock, idx = build((0.015, 0.015))
        skip20 = {CAL[k] for k in range(21, 41)}
        old = Params(max_span_days=120)
        self.assertEqual(judge(stock, idx, CAL, CAL[EVENT], skip_dates=skip20, params=old).est_days, 100)

    def test_no_skip_same_as_before(self):
        # 뺄 날이 없으면 −139번째부터 −20번째까지 120일 그대로예요
        stock, idx = build((0.015, 0.015))
        a = judge(stock, idx, CAL, CAL[EVENT])
        b = judge(stock, idx, CAL, CAL[EVENT], params=Params(max_span_days=120))
        self.assertEqual((a.est_days, a.sigma, a.verdict), (b.est_days, b.sigma, b.verdict))

    def test_listing_too_short(self):
        stock, idx = build((0.015, 0.015), first=21)  # 기준일 앞 139일
        self.assertEqual(judge(stock, idx, CAL, CAL[EVENT]).verdict, "excluded")
        stock, idx = build((0.015, 0.015), first=20)  # 기준일 앞 140일
        self.assertEqual(judge(stock, idx, CAL, CAL[EVENT]).verdict, "up")

    def test_trading_halt(self):
        stock, idx = build((0.015, 0.015))
        del stock[CAL[EVENT + 1]]
        self.assertEqual(judge(stock, idx, CAL, CAL[EVENT]).verdict, "excluded")
        stock, idx = build((0.015, 0.015))
        volume = {d: 1000 for d in CAL}
        volume[CAL[EVENT]] = 0
        self.assertEqual(judge(stock, idx, CAL, CAL[EVENT], stock_volume=volume).verdict, "excluded")

    def test_no_next_day_yet(self):
        stock, idx = build()
        r = judge(stock, idx, CAL[: EVENT + 1], CAL[EVENT])
        self.assertEqual(r.verdict, "insufficient")

    def test_base_date_not_in_calendar(self):
        stock, idx = build()
        with self.assertRaises(ValueError):
            judge(stock, idx, CAL, date(2025, 1, 4))  # 토요일


class BaseDateTest(unittest.TestCase):
    KR_CLOSE = time(15, 30)
    US_CLOSE = time(16, 0)

    def test_kr(self):
        kst = timezone(timedelta(hours=9))
        cal = weekdays(date(2026, 3, 2), 10)  # 3/2(월)부터
        during = datetime(2026, 3, 3, 14, 0, tzinfo=kst)
        after = datetime(2026, 3, 3, 16, 0, tzinfo=kst)
        weekend = datetime(2026, 3, 7, 10, 0, tzinfo=kst)  # 토요일
        self.assertEqual(base_date_for(during, cal, self.KR_CLOSE, "Asia/Seoul"), date(2026, 3, 3))
        self.assertEqual(base_date_for(after, cal, self.KR_CLOSE, "Asia/Seoul"), date(2026, 3, 4))
        self.assertEqual(base_date_for(weekend, cal, self.KR_CLOSE, "Asia/Seoul"), date(2026, 3, 9))

    def test_us_from_kst(self):
        kst = timezone(timedelta(hours=9))
        cal = weekdays(date(2026, 3, 2), 10)
        # 한국 3/3(화) 22:00 = 뉴욕 3/3 08:00(장 마감 전) → 3/3
        self.assertEqual(
            base_date_for(datetime(2026, 3, 3, 22, 0, tzinfo=kst), cal, self.US_CLOSE, "America/New_York"),
            date(2026, 3, 3),
        )
        # 한국 3/4(수) 07:00 = 뉴욕 3/3 17:00(장 마감 뒤) → 3/4
        self.assertEqual(
            base_date_for(datetime(2026, 3, 4, 7, 0, tzinfo=kst), cal, self.US_CLOSE, "America/New_York"),
            date(2026, 3, 4),
        )

    def test_needs_time_zone(self):
        with self.assertRaises(ValueError):
            base_date_for(datetime(2026, 3, 3, 10, 0), CAL, self.KR_CLOSE, "Asia/Seoul")


class CountTest(unittest.TestCase):
    def test_judgement_dates(self):
        out = judgement_dates([CAL[10], CAL[50], date(2025, 1, 4)], CAL)
        self.assertEqual(out, {CAL[10], CAL[11], CAL[50], CAL[51]})

    def test_same_base_date_counted_once(self):
        rs = [
            Reaction(CAL[1], "up"), Reaction(CAL[1], "up"),  # 같은 기준일의 두 발언 → 1건
            Reaction(CAL[2], "down"), Reaction(CAL[3], "none"),
            Reaction(CAL[4], "up"), Reaction(CAL[5], "insufficient"), Reaction(CAL[6], "excluded"),
        ]
        s = count_signal(rs)
        self.assertEqual((s.cases, s.up_count, s.down_count, s.none_count), (4, 2, 1, 1))
        self.assertFalse(s.enough)  # 4건 < 5건
        self.assertEqual(s.dropped, {"insufficient": 1, "excluded": 1})
        s = count_signal(rs + [Reaction(CAL[7], "none")])
        self.assertEqual((s.cases, s.enough), (5, True))

    def test_conflicting_verdicts_stop(self):
        with self.assertRaises(ValueError):
            count_signal([Reaction(CAL[1], "up"), Reaction(CAL[1], "down")])

    def test_threshold_multiple(self):
        self.assertAlmostEqual(reaction.Params().threshold_multiple, 1.41421, places=5)


if __name__ == "__main__":
    unittest.main()
