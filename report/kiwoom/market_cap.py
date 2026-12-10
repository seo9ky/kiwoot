#!/usr/bin/env python3
# ---
# api_id: ka10001
# api_name: 주식기본정보요청
# api_url: /api/dostk/stkinfo
# menu_path: 국내주식 > 종목정보 > 주식기본정보요청(ka10001)
# official_example: examples/국내주식/종목정보/get_domestic_stock_info.py
# checked: 2026-12-06, 키움 공식 저장소 Kiwoom-REST-API 9234fda(2026-12-03 판)의 예제·스펙과 대조(mac = 시가총액, 단위 억원)
# ---
# api_id: usa20100
# api_name: 미국주식 현재가 종목정보
# api_url: /api/us/mrkcond
# menu_path: 미국주식 > 시세 > 미국주식 현재가 종목정보(usa20100)
# official_example: examples/미국주식/시세/get_overseas_stock_quote.py
# checked: 2026-12-10, 키움 공식 저장소 Kiwoom-REST-API 9234fda의 스펙과 대조(몸통 stex_tp · stk_cd, 응답 mac = 시가총액
#          단위 천USD, base_exrt = 환율 소수점 둘째 자리)
# ---
"""키움 시가총액을 받아 stocks.market_cap에 넣어요(석이 컴퓨터. 키·IP 등록 필요).

둥지 화면의 종목 줄은 시가총액순이 기본이에요(루트 CLAUDE.md 4절). 화면은 값을 보여 주지 않고 정렬에만 써요.

요청 형식 (12/6 석이가 005930으로 확인: mac 칸에 값이 나옴)
    - 주식기본정보 ka10001: POST /api/dostk/stkinfo, 몸통 stk_cd. 응답의 mac(시가총액)을 써요.
      (키움 공식 예제·스펙과 같음.) 단위는 억원이에요(공식 스펙 '단위: 억원'). 화면은 정렬에만 써요.
    - 처음엔 --code 005930 --dry-run 으로 값과 응답 칸 이름을 봐요. mac 칸이 없으면 칸 이름만 찍고 멈춰요.
    - 미국 종목(--us, 12/10): usa20100(POST /api/us/mrkcond, 몸통 stex_tp · stk_cd)의 mac(천USD)을 같은 응답의
      base_exrt(환율)로 원화 억원에 바꿔 넣어요: 억원 = mac × 1,000 × base_exrt ÷ 100,000,000.
      국내와 같은 단위라 한 목록에서 시가총액순으로 섞어 정렬돼요. 환율은 키움이 준 값만 써요(우리가 정하지 않아요).
      처음엔 --us --code NVDA --dry-run으로 값과 환율을 봐요.

돌리기(석이)
    uv run python -m report.kiwoom.market_cap --code 005930 --dry-run
    uv run python -m report.kiwoom.market_cap --code 005930
    uv run python -m report.kiwoom.market_cap
키: 맨 위 .env의 KIWOOM_APP_KEY·KIWOOM_SECRET_KEY(·KIWOOM_MOCK), SUPABASE_URL(또는 NEXT_PUBLIC_SUPABASE_URL)·SUPABASE_SECRET_KEY.
DB 변경 17번(stocks의 두 칸 고치기 권한)이 먼저 적용돼 있어야 해요.
"""
from __future__ import annotations

import argparse
import datetime as dt
import sys
from pathlib import Path
from typing import List, Optional, Tuple

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from report.common import Rest, load_root_env  # noqa: E402
from report.kiwoom.client import Kiwoom, KiwoomError, keys_only, number  # noqa: E402
from report.kiwoom.daily import US_EXCHANGE  # noqa: E402
from report.kiwoom.load_daily import pick, read_stocks  # noqa: E402

API_ID, PATH, FIELD = "ka10001", "/api/dostk/stkinfo", "mac"
US_API_ID, US_PATH, US_RATE = "usa20100", "/api/us/mrkcond", "base_exrt"
THOUSAND_USD_TO_EOK = 1_000 / 100_000_000  # 천USD × 환율 → 억원
KST = dt.timezone(dt.timedelta(hours=9))


class ShapeError(KiwoomError):
    """응답에 시가총액 칸이 없어요(요청 형식이 다를 때). 다른 종목도 같을 테니 멈춰요."""


def market_cap(kiwoom: Kiwoom, code: str) -> Optional[float]:
    """종목 하나의 시가총액(억원)을 받아요.

    Args:
        kiwoom: 키움 연결
        code: 종목코드. 예: '005930'

    Returns:
        시가총액(억원). 값이 비었거나 0이면 None.

    Raises:
        ShapeError: 응답에 mac 칸이 없을 때(요청 형식이 다를 때). 부르는 쪽이 전체를 멈춰요.
    """
    page, _ = kiwoom.call(API_ID, PATH, {"stk_cd": code})
    if FIELD not in page:
        raise ShapeError(f"{API_ID} 응답에 '{FIELD}' 칸이 없어요. 응답 모양: {keys_only(page)}")
    value = number(page.get(FIELD))
    return value if value else None


def us_market_cap(kiwoom: Kiwoom, exchange: str, code: str) -> Optional[Tuple[float, float]]:
    """미국 종목 하나의 시가총액을 원화 억원으로 받아요(usa20100의 mac · base_exrt).

    Args:
        kiwoom: 키움 연결
        exchange: 공식 스펙의 stex_tp(NA · ND · NY)
        code: 티커. 예: 'NVDA'

    Returns:
        (시가총액 억원, 쓴 환율). 시가총액이나 환율이 비었거나 0이면 None.

    Raises:
        ShapeError: 응답에 mac이나 base_exrt 칸이 없을 때. 부르는 쪽이 전체를 멈춰요.
    """
    page, _ = kiwoom.call(US_API_ID, US_PATH, {"stex_tp": exchange, "stk_cd": code})
    if FIELD not in page or US_RATE not in page:
        raise ShapeError(f"{US_API_ID} 응답에 '{FIELD}' 또는 '{US_RATE}' 칸이 없어요. 응답 모양: {keys_only(page)}")
    cap, rate = number(page.get(FIELD)), number(page.get(US_RATE))
    if not cap or not rate:
        return None
    return cap * rate * THOUSAND_USD_TO_EOK, rate


def cap_of(kiwoom: Kiwoom, stock: dict) -> Tuple[Optional[float], str]:
    """종목 하나의 (억원, 찍을 덧말). 국내는 ka10001, 미국은 usa20100."""
    if stock["market"] == "해외":
        exchange = US_EXCHANGE.get(stock["kiwoom_market"])
        if not exchange:
            raise KiwoomError(f"거래소 '{stock['kiwoom_market']}'의 키움 구분을 몰라요(daily.US_EXCHANGE)")
        got = us_market_cap(kiwoom, exchange, stock["kiwoom_code"])
        return (got[0], f" (환율 {got[1]:,.2f})") if got else (None, "")
    return market_cap(kiwoom, stock["kiwoom_code"]), ""


def main(argv: Optional[List[str]] = None) -> int:
    p = argparse.ArgumentParser(description="키움 시가총액 받기 → stocks.market_cap")
    p.add_argument("--sector", help="섹터 ID(쉼표로 여럿)")
    p.add_argument("--code", help="종목코드(쉼표로 여럿)")
    p.add_argument("--dry-run", action="store_true", help="DB에 쓰지 않고 값만 찍기")
    p.add_argument("--us", action="store_true", help="국내 대신 미국 종목(원화 억원으로 바꿔 넣음)")
    a = p.parse_args(argv)

    load_root_env()
    kiwoom = Kiwoom.from_env()
    rest = None if a.dry_run else Rest.from_env()
    today = dt.datetime.now(KST).date().isoformat()
    stocks = pick(read_stocks(), a.sector.split(",") if a.sector else None, a.code.split(",") if a.code else None,
                  "해외" if a.us else "국내")
    print(f"종목 {len(stocks)}개의 시가총액을 받아요.")
    done, empty, failed = 0, 0, 0
    for i, s in enumerate(stocks, 1):
        try:
            value, note = cap_of(kiwoom, s)
        except ShapeError as e:
            print(f"[{i}/{len(stocks)}] {e}")
            return 1
        except (KiwoomError, RuntimeError, OSError) as e:  # 한 종목이 실패해도 다음 종목으로
            failed += 1
            print(f"[{i}/{len(stocks)}] {s['id']} 실패: {e}")
            continue
        if value is None:
            empty += 1
            print(f"[{i}/{len(stocks)}] {s['id']} {s['kiwoom_code']} {s['name']}: 값 없음")
            continue
        if rest:
            try:
                rest.update("stocks", {"id": f"eq.{s['id']}"}, {"market_cap": value, "market_cap_date": today})
            except (RuntimeError, OSError) as e:
                failed += 1
                print(f"[{i}/{len(stocks)}] {s['id']} DB 실패: {e}")
                continue
        done += 1
        if a.dry_run or i % 50 == 0 or i == len(stocks):
            print(f"[{i}/{len(stocks)}] {s['id']} {s['kiwoom_code']} {s['name']}: {value:,.0f}억원{note}")
    print(f"끝. 넣음 {done}개 · 값 없음 {empty}개 · 실패 {failed}개, 키움 요청 {kiwoom.calls}번")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
