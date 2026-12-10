"""둥지 리포트 · 과거 반응 판정 (최종 기획서 04 '반응 판정')

발언 하나와 종목 하나를 받아 up · down · none · insufficient · excluded 가운데 하나로 판정해요.
언어 모델은 쓰지 않아요. 숫자는 모두 이 코드가 계산해요(report/CLAUDE.md).

판정 순서 (기획서 04)
    1. 추정 구간: 기준일 20거래일 전부터 과거로, 쓸 수 있는 날 120거래일. 같은 섹터 발언의 판정 날짜(발언일과
       다음 거래일)와 수익률을 낼 수 없는 날은 빼고, 뺀 만큼 더 과거로 늘려 120일을 채워요(12/10 석이가 바꿈.
       처음에는 '그 앞 120거래일'에서 빼기만 해서, 발언이 많은 섹터는 남은 날이 80일 아래로 떨어져 '근거 부족'이
       됐어요. 12/10 반응 판정 32,724건 가운데 4,324건). 늘리는 범위는 240거래일까지(가안)
    2. 시장모형: 추정 구간의 종목 일별 수익률과 지수 일별 수익률로 α·β 추정(최소제곱)
    3. 초과수익률: 실제 수익률 − (α + β × 지수 수익률)
    4. 평소 변동성 σ: 추정 구간 일별 초과수익률의 표준편차. 240거래일까지 늘려도 쓸 수 있는 날이 80일 미만이면 '근거 부족'
    5. 판정: 기준일 + 다음 거래일의 2일 누적 초과수익률이 +√2 × σ(≈ 1.41σ)보다 크면 상승,
       −√2 × σ보다 작으면 하락, 그 사이는 무반응
       (12/9 석이가 바꿈. 처음 기준은 ±1.96 × √2 × σ(≈ 2.77σ, 95%)였어요. 상승·하락은 '그 종목이
       평소 이틀 동안 움직이는 폭(이틀 초과수익률의 1표준편차)을 넘은 날'이라는 뜻이에요)
    빼는 것(excluded): 거래정지(기준일·다음 거래일에 가격이 없거나 거래량 0), 상장 140거래일 미만

코드로 정한 해석 (팀원2가 기획서와 맞는지 확인해요. 바꾸면 이 글·코드·시험을 같이 고쳐요)
    - '20거래일 전부터 과거로 120일' = 기준일의 20거래일 전 날을 마지막 날로, 그 날부터 과거로 쓸 수 있는 날을
      120일 모아요. 뺄 날이 없으면 기준일을 0번째라 할 때 −139번째부터 −20번째까지라 처음 규칙과 같아요.
      하루 수익률에 전날 종가가 필요하니 −140번째 종가까지 있어야 해서, '상장 140거래일'과 맞아요.
    - 뺀 날이 많으면 더 과거로 가되, 마지막 날에서 240거래일 앞(−259번째)까지만 봐요(가안, 1년 남짓.
      너무 오래된 움직임이 섞이지 않게). 그 안에서 120일을 못 채우면 모은 날로 재고, 80일 미만이면 '근거 부족'.
    - 상장 140거래일 미만 = 기준일 앞에 이 종목의 종가가 있는 거래일이 140일보다 적음
    - σ는 시장모형 잔차의 표준편차로, 자유도 L−2로 나눠요(MacKinlay 1997). L은 남은 날 수.
    - 기준일(장중 발언은 당일, 장 마감 뒤는 다음 거래일)은 base_date_for()가 정해요.
      미국 종목의 기준일은 아직 안 정했어요. 부르는 쪽이 시장의 마감 시각과 시간대를 넘겨요.

수익률은 단순 수익률(오늘 종가 / 전 거래일 종가 − 1)이에요. 가격은 수정주가를 넣어요.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from datetime import date, datetime, time
from typing import Dict, Iterable, List, Mapping, Optional, Sequence, Set
from zoneinfo import ZoneInfo

THRESHOLD_Z = 1.0  # 12/9 석이: 1.96(95%)에서 1(1표준편차)로. 되돌리려면 1.96


@dataclass(frozen=True)
class Params:
    gap_days: int = 20          # 기준일과 추정 구간 사이(기준일 20거래일 전이 추정 구간의 마지막 날)
    window_days: int = 120      # 추정 구간 길이
    min_est_days: int = 80      # 이보다 적게 남으면 '근거 부족'
    max_span_days: int = 240    # 뺀 날을 채우러 과거로 갈 수 있는 범위(마지막 날 포함, 가안)
    min_listed_days: int = 140  # 이보다 짧게 상장됐으면 '제외'

    @property
    def threshold_multiple(self) -> float:
        return THRESHOLD_Z * math.sqrt(2)  # ≈ 1.41


@dataclass(frozen=True)
class Reaction:
    base_date: date
    verdict: str                     # up · down · none · insufficient · excluded
    car2: Optional[float] = None     # 2일 누적 초과수익률(계산에만. 화면에 내지 않아요)
    sigma: Optional[float] = None
    est_days: Optional[int] = None   # 추정 구간에 남은 거래일
    alpha: Optional[float] = None
    beta: Optional[float] = None
    why: str = ""                    # 근거 부족·제외의 까닭(기록용)


def base_date_for(published_at: datetime, calendar: Sequence[date], close_time: time, time_zone: str) -> date:
    """발언 시각 → 기준일. 그 시장의 장 마감 전이면 그날(거래일일 때), 아니면 다음 거래일.

    calendar는 그 시장의 거래일(오름차순). published_at은 시간대가 붙은 시각이어야 해요.
    """
    if published_at.tzinfo is None:
        raise ValueError("published_at에 시간대가 없어요")
    local = published_at.astimezone(ZoneInfo(time_zone))
    day = local.date()
    if day in set(calendar) and local.time() < close_time:
        return day
    for d in calendar:
        if d > day:
            return d
    raise ValueError("달력에 다음 거래일이 없어요")


def _returns(close: Mapping[date, float], calendar: Sequence[date]) -> Dict[date, float]:
    """거래일마다 단순 수익률. 그날이나 전 거래일 종가가 없으면 그날은 비워요."""
    out: Dict[date, float] = {}
    for prev, today in zip(calendar, calendar[1:]):
        a, b = close.get(prev), close.get(today)
        if a is not None and b is not None and a > 0:
            out[today] = b / a - 1.0
    return out


def judge(
    stock_close: Mapping[date, float],
    index_close: Mapping[date, float],
    calendar: Sequence[date],
    base_date: date,
    skip_dates: Iterable[date] = (),
    stock_volume: Optional[Mapping[date, int]] = None,
    params: Params = Params(),
) -> Reaction:
    """종목 하나의 과거 반응 판정.

    calendar: 그 종목 시장의 거래일(오름차순). 지수의 거래일로 만들어요.
    skip_dates: 같은 섹터 발언들의 판정 날짜(발언일과 다음 거래일). 추정 구간에서 빼요.
    """
    calendar = list(calendar)
    try:
        i = calendar.index(base_date)
    except ValueError:
        raise ValueError(f"기준일 {base_date}이 달력에 없어요") from None
    if i + 1 >= len(calendar):
        return Reaction(base_date, "insufficient", why="다음 거래일 자료가 아직 없음")
    event_days = (calendar[i], calendar[i + 1])

    # 제외: 상장 140거래일 미만
    listed = sum(1 for d in calendar[:i] if d in stock_close)
    if listed < params.min_listed_days:
        return Reaction(base_date, "excluded", why=f"기준일 앞 거래일 {listed}일(상장 {params.min_listed_days}거래일 미만)")

    # 제외: 거래정지(판정 이틀에 가격이 없거나 거래량 0)
    for d in event_days:
        if d not in stock_close or (stock_volume is not None and stock_volume.get(d, 0) == 0):
            return Reaction(base_date, "excluded", why=f"{d} 거래정지")

    rs = _returns(stock_close, calendar)
    rm = _returns(index_close, calendar)

    end = i - params.gap_days                    # 추정 구간 마지막 날(포함)
    if end - params.window_days + 1 < 1:
        return Reaction(base_date, "insufficient", why="달력이 추정 구간보다 짧음")
    # 마지막 날부터 과거로 가며 쓸 수 있는 날을 window_days개 모아요. 같은 섹터 발언의 판정 날짜와
    # 수익률을 낼 수 없는 날은 건너뛰고, 건너뛴 만큼 더 과거로 가요(12/10). max_span_days 앞에서 멈춰요.
    skip = set(skip_dates)
    lowest = max(1, end - params.max_span_days + 1)
    window = []
    for k in range(end, lowest - 1, -1):
        d = calendar[k]
        if d not in skip and d in rs and d in rm:
            window.append(d)
            if len(window) == params.window_days:
                break
    window.reverse()
    n = len(window)
    if n < params.min_est_days:
        return Reaction(base_date, "insufficient", est_days=n, why=f"추정 구간에 남은 날 {n}일")

    xs = [rm[d] for d in window]
    ys = [rs[d] for d in window]
    mx, my = sum(xs) / n, sum(ys) / n
    sxx = sum((x - mx) ** 2 for x in xs)
    if sxx == 0:
        return Reaction(base_date, "insufficient", est_days=n, why="지수 수익률이 변하지 않음")
    beta = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sxx
    alpha = my - beta * mx
    sse = sum((y - alpha - beta * x) ** 2 for x, y in zip(xs, ys))
    sigma = math.sqrt(sse / (n - 2))

    car2 = 0.0
    for d in event_days:
        if d not in rs or d not in rm:
            return Reaction(base_date, "insufficient", est_days=n, why=f"{d} 수익률을 계산할 수 없음")
        car2 += rs[d] - (alpha + beta * rm[d])

    limit = params.threshold_multiple * sigma
    if car2 > limit:
        verdict = "up"
    elif car2 < -limit:
        verdict = "down"
    else:
        verdict = "none"
    return Reaction(base_date, verdict, car2=car2, sigma=sigma, est_days=n, alpha=alpha, beta=beta)


def judgement_dates(base_dates: Iterable[date], calendar: Sequence[date]) -> Set[date]:
    """같은 섹터 발언들의 기준일 → 판정 날짜(기준일과 다음 거래일) 모음. judge()의 skip_dates로 넘겨요."""
    calendar = list(calendar)
    index = {d: k for k, d in enumerate(calendar)}
    out: Set[date] = set()
    for d in base_dates:
        k = index.get(d)
        if k is None:
            continue
        out.add(d)
        if k + 1 < len(calendar):
            out.add(calendar[k + 1])
    return out


# ── 신호 세기 (종목 하나) ─────────────────────────────────────────

MIN_CASES = 5  # 판정이 나온 사례가 이보다 적으면 그 종목 줄은 '근거 부족'(report/CLAUDE.md)


@dataclass(frozen=True)
class Signal:
    cases: int
    up_count: int
    down_count: int
    none_count: int
    enough: bool                 # False면 화면은 사례 수만 보여 줘요(가안)
    dropped: Dict[str, int] = field(default_factory=dict)  # 근거 부족·제외로 빠진 기준일 수


def count_signal(reactions: Iterable[Reaction], min_cases: int = MIN_CASES) -> Signal:
    """유사 발언들의 판정을 모아 '○건 중 상승 ○ · 하락 ○ · 무반응 ○'.

    같은 기준일은 한 건으로 세요(같은 이틀의 움직임을 여러 번 세지 않게. 12/6 확정).
    같은 종목·같은 기준일이면 판정도 같아야 해요. 다르면 계산이 잘못된 것이라 멈춰요.
    """
    by_day: Dict[date, str] = {}
    for r in reactions:
        seen = by_day.get(r.base_date)
        if seen is not None and seen != r.verdict:
            raise ValueError(f"같은 기준일 {r.base_date}의 판정이 서로 달라요: {seen} / {r.verdict}")
        by_day[r.base_date] = r.verdict
    counts = {"up": 0, "down": 0, "none": 0, "insufficient": 0, "excluded": 0}
    for verdict in by_day.values():
        counts[verdict] += 1
    cases = counts["up"] + counts["down"] + counts["none"]
    return Signal(
        cases=cases,
        up_count=counts["up"],
        down_count=counts["down"],
        none_count=counts["none"],
        enough=cases >= min_cases,
        dropped={"insufficient": counts["insufficient"], "excluded": counts["excluded"]},
    )


def trading_calendar(index_close: Mapping[date, float]) -> List[date]:
    """지수 일봉의 날짜로 거래일 달력을 만들어요(index_daily 테이블 설명과 같은 방식)."""
    return sorted(index_close)
