#!/usr/bin/env python3
"""키움 시가총액을 받아 stocks.market_cap에 넣어요(석이 컴퓨터. 키·IP 등록 필요).

둥지 화면의 종목 줄은 시가총액순이 기본이에요(루트 CLAUDE.md 4절). 화면은 값을 보여 주지 않고 정렬에만 써요.

요청 형식 (12/6 석이가 005930으로 확인: mac 칸에 값이 나옴)
    - 주식기본정보 ka10001: POST /api/dostk/stkinfo, 몸통 stk_cd. 응답의 mac(시가총액)을 써요.
      (공개된 안내 글 기준. 공식 화면은 읽지 못했어요.) 단위는 억원으로 추정해요. 정렬에만 쓰니 단위가 달라도 순서는 같아요.
    - 처음엔 --code 005930 --dry-run 으로 값과 응답 칸 이름을 봐요. mac 칸이 없으면 칸 이름만 찍고 멈춰요.
    - 미국 종목은 요청 형식을 확인하기 전이라 건너뛰어요.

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
from typing import List, Optional

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from report.common import Rest, load_root_env  # noqa: E402
from report.kiwoom.client import Kiwoom, KiwoomError, keys_only, number  # noqa: E402
from report.kiwoom.load_daily import pick, read_stocks  # noqa: E402

API_ID, PATH, FIELD = "ka10001", "/api/dostk/stkinfo", "mac"
KST = dt.timezone(dt.timedelta(hours=9))


class ShapeError(KiwoomError):
    """응답에 시가총액 칸이 없어요(요청 형식이 다를 때). 다른 종목도 같을 테니 멈춰요."""


def market_cap(kiwoom: Kiwoom, code: str) -> Optional[float]:
    page, _ = kiwoom.call(API_ID, PATH, {"stk_cd": code})
    if FIELD not in page:
        raise ShapeError(f"{API_ID} 응답에 '{FIELD}' 칸이 없어요. 응답 모양: {keys_only(page)}")
    value = number(page.get(FIELD))
    return value if value else None


def main(argv: Optional[List[str]] = None) -> int:
    p = argparse.ArgumentParser(description="키움 시가총액 받기 → stocks.market_cap")
    p.add_argument("--sector", help="섹터 ID(쉼표로 여럿)")
    p.add_argument("--code", help="종목코드(쉼표로 여럿)")
    p.add_argument("--dry-run", action="store_true", help="DB에 쓰지 않고 값만 찍기")
    a = p.parse_args(argv)

    load_root_env()
    kiwoom = Kiwoom.from_env()
    rest = None if a.dry_run else Rest.from_env()
    today = dt.datetime.now(KST).date().isoformat()
    stocks = pick(read_stocks(), a.sector.split(",") if a.sector else None, a.code.split(",") if a.code else None)
    print(f"종목 {len(stocks)}개의 시가총액을 받아요.")
    done, empty, failed = 0, 0, 0
    for i, s in enumerate(stocks, 1):
        try:
            value = market_cap(kiwoom, s["kiwoom_code"])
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
            print(f"[{i}/{len(stocks)}] {s['id']} {s['kiwoom_code']} {s['name']}: {value:,.0f}")
    print(f"끝. 넣음 {done}개 · 값 없음 {empty}개 · 실패 {failed}개, 키움 요청 {kiwoom.calls}번")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
