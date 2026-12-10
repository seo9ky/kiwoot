#!/usr/bin/env python3
# ---
# api_id: ka10001
# api_name: 주식기본정보요청
# api_url: /api/dostk/stkinfo
# menu_path: 국내주식 > 종목정보 > 주식기본정보요청(ka10001)
# official_example: examples/국내주식/종목정보/get_domestic_stock_info.py
# checked: 2026-12-10, 요청 형식은 market_cap.py(12/6 대조 · 석이 확인)와 같아요. 응답의 cur_prc · flu_rt 칸은 추정(아래)
# ---
"""키움 현재가 · 등락률을 몇 초마다 받아 live_quotes에 넣어요(석이 컴퓨터. 키·IP 등록 필요, 12/10 석이 요청).

키움은 석이가 IP를 등록한 컴퓨터에서만 불러요. 화면(Vercel · 휴대폰)은 키움을 부를 수 없어서,
이 명령이 중계해요: 키움 → 이 명령 → Supabase live_quotes(DB 변경 40번) → 화면이 live_quotes()로 읽음.

받는 종목
    nest/lib/demo-community.ts에 stockId가 적힌 국내 종목(03 '지금 이 순간' · 04 '실시간 인기 채팅방')이에요.
    종목코드는 섹터 DB 파일(report/data/reference/stocks.csv)에서 찾아요. 미국 종목은 요청 형식을 확인하기 전이라 빼요.

요청 형식
    - 주식기본정보 ka10001: POST /api/dostk/stkinfo, 몸통 stk_cd(market_cap.py와 같음).
    - 응답의 cur_prc(현재가)와 flu_rt(등락률, %)를 써요. 칸 이름은 키움 공식 스펙 기준 추정이라,
      처음엔 --once --dry-run으로 값과 칸 이름을 봐요. cur_prc 칸이 없으면 칸 이름만 찍고 멈춰요.
    - 키움은 현재가에 등락 부호(+/-)를 붙여 보내요. 현재가는 부호를 떼고, 등락률은 부호를 살려요.
    - 시세 TR 한도(12/9부터 초당 3번)는 client.py가 0.4초 간격으로 지켜요. 종목 17개면 한 바퀴에 7초쯤이에요.
    - 키움을 부르는 다른 명령(update · load_daily 등)과 같이 돌리지 않아요(한도를 나눠 써요).

돌리기(석이)
    uv run python -m report.kiwoom.quotes --once --dry-run
    uv run python -m report.kiwoom.quotes --once
    uv run python -m report.kiwoom.quotes --every 10
키: 맨 위 .env의 KIWOOM_APP_KEY·KIWOOM_SECRET_KEY(·KIWOOM_MOCK), SUPABASE_URL(또는 NEXT_PUBLIC_SUPABASE_URL)·SUPABASE_SECRET_KEY.
DB 변경 40번(live_quotes)이 먼저 적용돼 있어야 해요. 장이 닫혀 있으면 값이 바뀌지 않아요.
"""
from __future__ import annotations

import argparse
import datetime as dt
import re
import sys
import time
from pathlib import Path
from typing import Dict, List, Optional, Sequence

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from report.common import Rest, load_root_env  # noqa: E402
from report.kiwoom.client import Kiwoom, KiwoomError, keys_only, number  # noqa: E402
from report.kiwoom.load_daily import read_stocks  # noqa: E402

API_ID, PATH = "ka10001", "/api/dostk/stkinfo"
PRICE, RATE = "cur_prc", "flu_rt"
ROOT = Path(__file__).resolve().parents[2]
DEMO_FILE = ROOT / "nest" / "lib" / "demo-community.ts"
TABLE = "live_quotes"


class ShapeError(KiwoomError):
    """응답에 현재가 칸이 없어요(요청 형식이 다를 때). 다른 종목도 같을 테니 멈춰요."""


def signed(value: object) -> Optional[float]:
    """키움 숫자 문자열 → 부호를 살린 수. 예: '-1.25' → -1.25, '+0.40' → 0.4. 빈 값은 None."""
    size = number(value)
    if size is None:
        return None
    return -size if str(value).strip().startswith("-") else size


def quote(kiwoom: Kiwoom, code: str) -> Optional[dict]:
    """종목 하나의 현재가 · 등락률을 받아요.

    Args:
        kiwoom: 키움 연결
        code: 종목코드. 예: '005930'

    Returns:
        {'price': 현재가(원), 'change_pct': 등락률(%) 또는 None}. 현재가가 비었거나 0이면 None.

    Raises:
        ShapeError: 응답에 cur_prc 칸이 없을 때. 부르는 쪽이 전체를 멈춰요.
    """
    page, _ = kiwoom.call(API_ID, PATH, {"stk_cd": code})
    if PRICE not in page:
        raise ShapeError(f"{API_ID} 응답에 '{PRICE}' 칸이 없어요. 응답 모양: {keys_only(page)}")
    price = number(page.get(PRICE))
    if not price:
        return None
    return {"price": price, "change_pct": signed(page.get(RATE))}


def demo_stock_ids(path: Path = DEMO_FILE) -> List[str]:
    """화면에 시세를 보여 줄 국내 종목 id(nest/lib/demo-community.ts의 stockId, 나온 순서 · 겹치지 않게)."""
    text = path.read_text(encoding="utf-8")
    seen: List[str] = []
    for sid in re.findall(r'stockId:\s*"(K\d{4})"', text):
        if sid not in seen:
            seen.append(sid)
    return seen


def targets(ids: Sequence[str], stocks: Sequence[dict]) -> List[dict]:
    """종목 id → 섹터 DB 파일의 줄(id · 이름 · 종목코드). 파일에 없는 id는 빼요. 같은 종목이 여러 섹터에 있어도 한 번."""
    by_id: Dict[str, dict] = {}
    for s in stocks:
        if s["market"] == "국내" and s["id"] not in by_id:
            by_id[s["id"]] = s
    return [by_id[i] for i in ids if i in by_id]


def run_once(kiwoom: Kiwoom, rest: Optional[Rest], rows: Sequence[dict], verbose: bool) -> int:
    """한 바퀴: 종목마다 받아 한 번에 넣어요. 실패한 종목 수를 돌려줘요."""
    out, failed = [], 0
    now = dt.datetime.now(dt.timezone.utc).isoformat()
    for s in rows:
        try:
            q = quote(kiwoom, s["kiwoom_code"])
        except ShapeError:
            raise
        except (KiwoomError, RuntimeError, OSError) as e:  # 한 종목이 실패해도 다음 종목으로
            failed += 1
            print(f"  {s['id']} 실패: {e}")
            continue
        if q is None:
            failed += 1
            print(f"  {s['id']} {s['name']}: 값 없음")
            continue
        out.append({"stock_id": s["id"], **q, "quoted_at": now})
        if verbose:
            pct = "-" if q["change_pct"] is None else f"{q['change_pct']:+.2f}%"
            print(f"  {s['id']} {s['kiwoom_code']} {s['name']}: {q['price']:,.0f}원 {pct}")
    if rest and out:
        rest.upsert(TABLE, out, on_conflict="stock_id")
    return failed


def main(argv: Optional[List[str]] = None) -> int:
    p = argparse.ArgumentParser(description="키움 현재가 중계 → live_quotes")
    p.add_argument("--once", action="store_true", help="한 바퀴만")
    p.add_argument("--every", type=float, default=10.0, help="바퀴 사이 쉬는 초(기본 10)")
    p.add_argument("--dry-run", action="store_true", help="DB에 쓰지 않고 값만 찍기")
    a = p.parse_args(argv)

    load_root_env()
    kiwoom = Kiwoom.from_env()
    rest = None if a.dry_run else Rest.from_env()
    rows = targets(demo_stock_ids(), read_stocks())
    print(f"종목 {len(rows)}개의 현재가를 받아요{'(DB에 안 씀)' if a.dry_run else ''}.")
    rounds = 0
    try:
        while True:
            rounds += 1
            started = time.monotonic()
            try:
                failed = run_once(kiwoom, rest, rows, verbose=a.dry_run or rounds == 1)
            except ShapeError as e:
                print(e)
                return 1
            except (RuntimeError, OSError) as e:  # DB 넣기 실패: 다음 바퀴에 다시
                failed = len(rows)
                print(f"DB에 넣지 못했어요: {e}")
            took = time.monotonic() - started
            stamp = dt.datetime.now().strftime("%H:%M:%S")
            print(f"[{stamp}] {rounds}바퀴 · {len(rows) - failed}/{len(rows)}종목 · {took:.1f}초 · 키움 요청 누적 {kiwoom.calls}번")
            if a.once:
                return 1 if failed else 0
            time.sleep(max(1.0, a.every))
    except KeyboardInterrupt:
        print("멈췄어요.")
        return 0


if __name__ == "__main__":
    raise SystemExit(main())
