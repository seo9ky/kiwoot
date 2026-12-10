# ---
# api_id: ka10081
# api_name: 주식일봉차트조회요청
# api_url: /api/dostk/chart
# menu_path: 국내주식 > 차트 > 주식일봉차트조회요청(ka10081)
# official_example: examples/국내주식/차트/get_domestic_stock_daily_chart.py
# ---
# api_id: ka20006
# api_name: 업종일봉조회요청
# api_url: /api/dostk/chart
# menu_path: 국내주식 > 차트 > 업종일봉조회요청(ka20006)
# official_example: examples/국내주식/차트/get_domestic_sector_daily_chart.py
# checked: 2026-12-06, 키움 공식 저장소 Kiwoom-REST-API 9234fda(2026-12-03 판)의 예제·스펙과 대조(요청 칸, 목록 이름, 단위)
# ---
# api_id: usa06012
# api_name: 미국주식 일 차트
# api_url: /api/us/chart
# menu_path: 미국주식 > 차트 > 미국주식 일 차트(usa06012)
# official_example: examples/미국주식/차트/get_overseas_stock_daily_chart.py
# checked: 2026-12-10, 키움 공식 저장소 Kiwoom-REST-API 9234fda의 예제·스펙과 대조(요청 칸 stex_tp·stk_cd·strt_dt·upd_stkpc_tp·
#          exrt_appl_tp, 목록 result_list, 줄마다 dt·cur_prc·open_pric·high_pric·low_pric·acc_trde_qty, 가격 단위 USD)
# ---
"""키움 일봉 받기: 국내 종목(ka10081) · 지수(업종 일봉) · 미국 종목(usa06012) → 날짜순 줄 목록.

요청 형식 (12/6)
    - 종목 일봉 ka10081: POST /api/dostk/chart, 몸통 stk_cd·base_dt·upd_stkpc_tp('1'=수정주가),
      목록 stk_dt_pole_chart_qry, 줄마다 dt·cur_prc·open_pric·high_pric·low_pric·trde_qty
      (키움 공식 예제·스펙과 같음. cur_prc 단위는 원)
    - 수정주가는 base_dt를 가장 최근 날로 두고 과거로 연속조회해요(분할 전 구간도 수정주가로 나오게).
    - 지수(업종) 일봉 ka20006: POST /api/dostk/chart, 몸통 inds_cd·base_dt, 목록 inds_dt_pole_qry,
      줄마다 dt·cur_prc·open_pric·high_pric·low_pric·trde_qty (12/6 석이가 probe로 001의 응답 모양을 확인).
      지수 코드 001=종합(KOSPI), 101=종합(KOSDAQ)은 공식 스펙의 업종코드 표와 같아요.
      지수 값은 공식 스펙대로 소수점을 뗀 100배 값이에요. 수익률(비율)에는 영향이 없어요.
    - 미국 종목 일봉 usa06012(12/10): POST /api/us/chart, 몸통 stex_tp(NA AMEX · ND NASDAQ · NY NYSE)·stk_cd·strt_dt·
      upd_stkpc_tp('1'=수정주가)·exrt_appl_tp('0'=환율 미적용, 달러 그대로). 목록 result_list, 거래량은 acc_trde_qty.
      날짜는 미국 날짜이고(12/10 확인), 장이 끝나기 전에도 그날 줄이 와서 정규장이 끝난 날까지만 써요.
      strt_dt(시작일자)가 국내 base_dt처럼 그날부터 과거로 가는지, 그날부터 앞으로 가는지는 스펙에 적혀 있지 않아요(추정 전).
      그래서 until을 넣고 연속조회를 따라가며 [since, until] 안의 날만 모아요. 어느 쪽이든 맞게 모이고,
      과거로 가는 경우만 since 앞에서 일찍 멈춰요. 처음엔 --us --code NVDA --dry-run으로 건수와 기간을 봐요.
    - 미국 지수: 키움에는 미국 지수 목록(usa10102)만 있고 지수 일봉 TR이 없어요(12/10 공식 스펙 확인).
      그래서 S&P 500을 따르는 ETF(SPY)의 일봉을 같은 usa06012로 받아 미국 종목의 시장 지수로 써요(가안).
목록 이름이 다르면 '날짜 칸이 있는 목록'을 찾아 써요.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo
from typing import Dict, List, Optional

from report.kiwoom.client import Kiwoom, KiwoomError, number


@dataclass(frozen=True)
class ChartSpec:
    api_id: str
    path: str
    code_field: str
    list_key: str
    extra: Dict[str, str]
    confirmed: bool  # 요청 형식을 확인했는지


STOCK_SPEC = ChartSpec("ka10081", "/api/dostk/chart", "stk_cd", "stk_dt_pole_chart_qry", {"upd_stkpc_tp": "1"}, True)
INDEX_SPEC = ChartSpec("ka20006", "/api/dostk/chart", "inds_cd", "inds_dt_pole_qry", {}, True)  # 12/6 probe로 확인
INDEX_CODES = {"KOSPI": "001", "KOSDAQ": "101"}  # 공식 스펙 ka20006 inds_cd: 001 종합(KOSPI), 101 종합(KOSDAQ)

US_API_ID, US_PATH, US_LIST_KEY = "usa06012", "/api/us/chart", "result_list"
US_EXCHANGE = {"AMEX": "NA", "NASDAQ": "ND", "NYSE": "NY"}  # 섹터 DB의 kiwoom_market → 공식 스펙 stex_tp
# 미국 종목의 시장 지수(가안, 12/10): 지수 일봉 TR이 없어 S&P 500 ETF를 씀. index_daily에는 이 이름으로 넣어요.
US_INDEX_NAME = "SPY"
US_INDEX_TRIES = ("NA", "NY", "ND")
# 미국 일봉 날짜는 미국 날짜예요(12/10 석이가 NVDA로 확인: 7/4 · 11/27 휴장일이 비고 7/3 · 11/28이 있음).
# 그런데 장이 열리기 전에도 그날 줄을 줘요(12/10 한국 오후, 뉴욕 12/9 밤에 12/10 줄이 옴). 끝나지 않은 날은 버려요.
US_TZ = ZoneInfo("America/New_York")
US_DONE = time(16, 0)  # 정규장 마감(뉴욕시간)


def us_last_complete_day(now: datetime) -> date:
    """정규장이 끝난 가장 최근 미국 날짜(주말이면 금요일. 휴장일은 키움이 줄을 주지 않아 따로 거르지 않아요)."""
    local = now.astimezone(US_TZ)
    day = local.date() if local.time() >= US_DONE else local.date() - timedelta(days=1)
    while day.weekday() >= 5:
        day -= timedelta(days=1)
    return day  # SPY는 NYSE Arca 상장. 키움이 어느 거래소 구분으로 주는지 몰라(추정) 차례로 물어요


def _rows_of(page: dict, list_key: str) -> List[dict]:
    rows = page.get(list_key)
    if isinstance(rows, list):
        return rows
    for value in page.values():  # 목록 이름이 다를 때: 'dt' 칸이 있는 목록
        if isinstance(value, list) and value and isinstance(value[0], dict) and "dt" in value[0]:
            return value
    return []


def parse_row(raw: dict) -> Optional[dict]:
    """일봉 한 줄을 DB 모양으로 바꿔요.

    Args:
        raw: 응답 목록의 한 줄(dt·cur_prc·open_pric·high_pric·low_pric·trde_qty)

    Returns:
        trade_date·open·high·low·close·volume을 담은 dict. 날짜가 YYYYMMDD가 아니거나 종가가 없으면 None.
    """
    day = str(raw.get("dt") or "").strip()
    close = number(raw.get("cur_prc"))
    if len(day) != 8 or not day.isdigit() or not close:
        return None
    return {
        "trade_date": datetime.strptime(day, "%Y%m%d").date(),
        "open": number(raw.get("open_pric")),
        "high": number(raw.get("high_pric")),
        "low": number(raw.get("low_pric")),
        "close": close,
        "volume": _volume(raw),
    }


def _volume(raw: dict) -> Optional[int]:
    # 국내 일봉은 trde_qty, 미국 일봉은 acc_trde_qty(누적거래량)예요(공식 스펙)
    for key in ("trde_qty", "acc_trde_qty"):
        if raw.get(key) not in (None, ""):
            return int(number(raw.get(key)) or 0)
    return None


def fetch_daily(kiwoom: Kiwoom, spec: ChartSpec, code: str, since: date, until: date, max_pages: int = 200) -> List[dict]:
    """일봉을 until부터 과거로 since까지 받아요.

    Args:
        kiwoom: 키움 연결
        spec: STOCK_SPEC 또는 INDEX_SPEC
        code: 종목코드(예: '005930') 또는 지수 코드(INDEX_CODES)
        since, until: 받을 기간(둘 다 넣음)
        max_pages: 연속조회 최대 쪽 수

    Returns:
        날짜 오름차순, 날짜마다 한 줄인 목록(parse_row 모양).

    Raises:
        KiwoomError: spec.confirmed가 False일 때(요청 형식을 확인하기 전), 키움 호출이 실패할 때.
    """
    if not spec.confirmed:
        raise KiwoomError(f"{spec.api_id} 요청 형식을 아직 확인하지 않았어요. probe.py로 확인한 뒤 daily.py를 고쳐요.")
    body = {spec.code_field: code, "base_dt": until.strftime("%Y%m%d"), **spec.extra}
    out: Dict[date, dict] = {}
    for page in kiwoom.pages(spec.api_id, spec.path, body, max_pages=max_pages):
        rows = [r for r in (parse_row(x) for x in _rows_of(page, spec.list_key)) if r]
        if not rows:
            break
        for r in rows:
            if since <= r["trade_date"] <= until:
                out[r["trade_date"]] = r
        if min(r["trade_date"] for r in rows) < since:
            break
    return [out[d] for d in sorted(out)]


def fetch_us_daily(kiwoom: Kiwoom, exchange: str, code: str, since: date, until: date, max_pages: int = 200,
                   now: Optional[datetime] = None) -> List[dict]:
    """미국 종목(또는 ETF) 일봉을 받아요(usa06012, 수정주가, 달러).

    Args:
        kiwoom: 키움 연결
        exchange: 공식 스펙의 stex_tp(NA · ND · NY). US_EXCHANGE로 섹터 DB의 거래소 이름을 바꿔 넣어요
        code: 종목코드(티커, 예: 'NVDA')
        since, until: 받을 기간(둘 다 넣음, 미국 날짜)
        max_pages: 연속조회 최대 쪽 수
        now: 지금(시험용). 정규장이 끝나지 않은 날의 줄은 버려요

    Returns:
        날짜 오름차순, 날짜마다 한 줄인 목록(parse_row 모양). until은 정규장이 끝난 마지막 미국 날짜로 줄여요.

    Raises:
        KiwoomError: 키움 호출이 실패할 때(거래소 구분이 틀리면 키움이 오류를 줄 수 있어요).
    """
    until = min(until, us_last_complete_day(now or datetime.now(US_TZ)))
    if until < since:
        return []
    # 1. until을 넣어 국내처럼 과거로 가는지 봐요
    out, forward = _collect_us(kiwoom, exchange, code, until, since, until, max_pages)
    # 2. 응답이 until부터 앞으로만 간다면(시작일자 = 그날부터 앞으로) since를 넣어 다시 받아요
    if forward:
        out, _ = _collect_us(kiwoom, exchange, code, since, since, until, max_pages)
    return [out[d] for d in sorted(out)]


def _collect_us(kiwoom: Kiwoom, exchange: str, code: str, start: date, since: date, until: date,
                max_pages: int) -> "tuple[Dict[date, dict], bool]":
    """strt_dt=start로 연속조회를 따라가며 [since, until] 안의 날을 모아요.
    두 번째 값은 '응답이 start부터 앞으로 가는 모양'인지(첫 쪽이 모두 start 뒤이고 start가 since보다 뒤)."""
    body = {"stex_tp": exchange, "stk_cd": code, "strt_dt": start.strftime("%Y%m%d"),
            "upd_stkpc_tp": "1", "exrt_appl_tp": "0"}
    out: Dict[date, dict] = {}
    first = True
    for page in kiwoom.pages(US_API_ID, US_PATH, body, max_pages=max_pages):
        rows = [r for r in (parse_row(x) for x in _rows_of(page, US_LIST_KEY)) if r]
        if not rows:
            break
        lo, hi = min(r["trade_date"] for r in rows), max(r["trade_date"] for r in rows)
        if first and start > since and lo >= start and hi > start:
            return {}, True
        first = False
        for r in rows:
            if since <= r["trade_date"] <= until:
                out[r["trade_date"]] = r
        if lo < since or hi > until:  # 기간을 벗어난 쪽에 닿으면 멈춰요
            break
    return out, False


def fetch_us_index(kiwoom: Kiwoom, since: date, until: date, now: Optional[datetime] = None) -> List[dict]:
    """미국 시장 지수 대신 쓰는 SPY 일봉(가안). 거래소 구분을 차례로 물어 처음 나온 것을 써요."""
    last_error: Optional[Exception] = None
    for exchange in US_INDEX_TRIES:
        try:
            rows = fetch_us_daily(kiwoom, exchange, US_INDEX_NAME, since, until, now=now)
        except KiwoomError as e:
            last_error = e
            continue
        if rows:
            return rows
    if last_error:
        raise last_error
    return []
