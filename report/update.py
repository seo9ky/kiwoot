#!/usr/bin/env python3
"""하루 한 번 업데이트: 장 마감 뒤 새 일봉 → 반응 다시 계산 → 열린 둥지 다시 채우기 (석이 컴퓨터. 키·IP 등록 필요).

report/CLAUDE.md '키움 주가 받기'의 (3) "장 마감 뒤 하루 한 번 새 날짜와, 이틀 창이 끝난 발언의 반응을 채워요"예요.

하는 일 (차례대로)
    1. 지수 일봉(코스피·코스닥): DB의 마지막 날 10일 앞부터 받아 덮어써요.
    2. 국내 · 미국 종목 일봉(미국은 12/10부터, 지수 대신 SPY): 종목마다 DB의 마지막 날부터 이어 받아요(load_daily.load_stock과 같음. 수정주가가 바뀐 종목은 처음부터).
    3. 과거 반응(reactions): 전체를 다시 계산해요. 이틀 창이 끝나지 않아 '근거 부족'이던 발언이 이때 판정돼요.
       바뀐 줄 수를 '전 → 후' 판정별로 찍어요.
    4. 지금 열린 둥지(닫히지 않았고 닫힐 시각 전)를 다시 채워요. 웹에 바로 보여요.
    5. 아직 분류하지 않은 발언 수를 알려 줘요. 분류(Claude API, 비용 있음)는 따로 돌려요.

언제까지 받나
    오후 4시(한국시간) 전에 돌리면 어제까지만 받아요. 장중에 받으면 끝나지 않은 오늘 값이 종가로 들어가기 때문이에요.

돌리기(석이, 평일 오후 4시 뒤)
    uv run python -m report.update --dry-run
    uv run python -m report.update
    uv run python -m report.update --skip-prices
--dry-run은 키움을 부르지 않고 DB에 쓰지 않아요. 마지막 날짜, 열린 둥지, 분류 안 된 발언 수만 찍어요.
--skip-prices는 1·2를 건너뛰어요(일봉은 이미 받았고 반응과 둥지만 다시 할 때).
키: 맨 위 .env의 KIWOOM_APP_KEY·KIWOOM_SECRET_KEY(·KIWOOM_MOCK), SUPABASE_URL(또는 NEXT_PUBLIC_SUPABASE_URL)·SUPABASE_SECRET_KEY.
화면에는 번호·날짜·건수만 찍어요. 발언 원문은 찍지 않아요.
"""
from __future__ import annotations

import argparse
import datetime as dt
import sys
from collections import Counter
from pathlib import Path
from typing import Dict, Iterable, List, Mapping, Optional, Tuple

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from report.build import Engine, prepare, run_nest, run_reactions, select_all, stocks_by_sector  # noqa: E402
from report.common import Rest, load_root_env  # noqa: E402

KST = dt.timezone(dt.timedelta(hours=9))
CUTOFF = dt.time(16, 0)   # 이 시각(한국시간) 전이면 어제까지만 받아요
INDEX_OVERLAP_DAYS = 10   # 지수는 마지막 날 이만큼 앞부터 다시 받아요(가벼워서 덮어써요)


def last_complete_day(now: dt.datetime) -> dt.date:
    """일봉을 받아도 되는 마지막 날.

    Args:
        now: 지금 시각(시간대가 있는 값)

    Returns:
        한국시간 오후 4시 뒤면 오늘, 전이면 어제. 주말이면 그날을 돌려주지만 키움에 그날 자료가 없어 금요일까지만 들어와요.
    """
    local = now.astimezone(KST)
    return local.date() if local.time() >= CUTOFF else local.date() - dt.timedelta(days=1)


def open_nest_ids(nests: Iterable[dict], now: dt.datetime) -> List[int]:
    """지금 열린 둥지 번호(닫히지 않았고 닫힐 시각이 지나지 않은 것), 작은 번호부터.

    Args:
        nests: nests 줄(id·closed_at·closes_at)
        now: 지금 시각(시간대가 있는 값)
    """
    out = []
    for n in nests:
        if n.get("closed_at"):
            continue
        closes = n.get("closes_at")
        if closes and dt.datetime.fromisoformat(str(closes).replace("Z", "+00:00")) <= now:
            continue
        out.append(int(n["id"]))
    return sorted(out)


def verdict_changes(before: Mapping[Tuple[int, str], str], after: Iterable[dict]) -> Counter:
    """반응 판정이 바뀐 줄을 '전→후'로 세요. 새로 생긴 줄은 '없음→후'예요.

    Args:
        before: 다시 계산하기 전 {(발언 번호, 종목 ID): 판정}
        after: 다시 계산한 줄(statement_id·stock_id·verdict)

    Returns:
        Counter({'insufficient→up': 3, …}). 바뀌지 않은 줄은 세지 않아요.
    """
    out: Counter = Counter()
    for r in after:
        old = before.get((int(r["statement_id"]), r["stock_id"]))
        if old != r["verdict"]:
            out[f"{old or '없음'}→{r['verdict']}"] += 1
    return out


def last_date(rest: Rest, table: str, filters: Dict[str, str]) -> Optional[str]:
    rows = rest.select(table, dict(filters, select="trade_date", order="trade_date.desc", limit="1"))
    return rows[0]["trade_date"] if rows else None


def update_prices(rest: Rest, until: dt.date) -> int:
    """1·2단계: 지수(코스피 · 코스닥 · 미국 SPY)와 국내 · 미국 종목 일봉. 실패한 종목 수를 돌려줘요."""
    from report.kiwoom.client import Kiwoom, KiwoomError
    from report.kiwoom.daily import INDEX_CODES, INDEX_SPEC, US_INDEX_NAME, fetch_daily
    from report.kiwoom.load_daily import DEFAULT_SINCE, load_stock, load_us_index, pick, read_stocks

    kiwoom = Kiwoom.from_env()
    # 1. 지수: 가벼워서 마지막 날 앞 며칠을 다시 받아 덮어써요
    for name, code in INDEX_CODES.items():
        last = last_date(rest, "index_daily", {"index_code": f"eq.{name}"})
        since = max(DEFAULT_SINCE, dt.date.fromisoformat(last) - dt.timedelta(days=INDEX_OVERLAP_DAYS)) if last else DEFAULT_SINCE
        rows = fetch_daily(kiwoom, INDEX_SPEC, code, since, until)
        if rows:
            rest.upsert("index_daily", [{"index_code": name, "trade_date": r["trade_date"].isoformat(), "close": r["close"]}
                                        for r in rows], "index_code,trade_date")
        print(f"  지수 {name}: {since}~{until} {len(rows)}일")
    # 1-2. 미국 지수 대신 SPY(가안). 실패해도 국내는 이어서 받아요
    last = last_date(rest, "index_daily", {"index_code": f"eq.{US_INDEX_NAME}"})
    since = max(DEFAULT_SINCE, dt.date.fromisoformat(last) - dt.timedelta(days=INDEX_OVERLAP_DAYS)) if last else DEFAULT_SINCE
    try:
        print(f"  미국 지수 대신 {US_INDEX_NAME}: {since}~{until} {load_us_index(kiwoom, rest, since, until)}일")
    except (KiwoomError, RuntimeError, OSError) as e:
        print(f"  미국 지수 대신 {US_INDEX_NAME} 실패: {e}")
    # 2. 종목(국내 다음 미국): 종목마다 DB의 마지막 날부터 이어 받아요. 한 종목이 실패해도 다음 종목으로
    all_stocks = read_stocks()
    stocks = pick(all_stocks, None, None) + pick(all_stocks, None, None, "해외")
    failed = 0
    for i, stock in enumerate(stocks, 1):
        try:
            line = load_stock(kiwoom, rest, stock, DEFAULT_SINCE, until)
            if "다시" in line:  # 수정주가가 바뀐 종목만 따로 찍어요
                print(f"  [{i}/{len(stocks)}] {line}")
        except (KiwoomError, RuntimeError, OSError) as e:
            failed += 1
            print(f"  [{i}/{len(stocks)}] {stock['id']} 실패: {e}")
        if i % 100 == 0:
            print(f"  종목 {i}/{len(stocks)}")
    print(f"  종목 {len(stocks)}개 끝. 실패 {failed}개, 키움 요청 {kiwoom.calls}번")
    return failed


def main(argv: Optional[List[str]] = None) -> int:
    p = argparse.ArgumentParser(description="하루 한 번 업데이트(장 마감 뒤)")
    p.add_argument("--dry-run", action="store_true", help="키움을 부르지 않고 DB에 쓰지 않아요. 할 일만 보기")
    p.add_argument("--skip-prices", action="store_true", help="일봉 받기를 건너뛰고 반응·둥지만")
    p.add_argument("--until", type=dt.date.fromisoformat, help="일봉을 받을 마지막 날(기본: 오후 4시 전이면 어제)")
    a = p.parse_args(argv)

    now = dt.datetime.now(dt.timezone.utc)
    until = a.until or last_complete_day(now)
    load_root_env()
    rest = Rest.from_env()

    nests = rest.select("nests", {"select": "id,closed_at,closes_at", "closed_at": "is.null"})
    opened = open_nest_ids(nests, now)
    waiting = rest.select("statements", {"select": "id", "topic": "is.null", "actor": "not.is.null"})
    print(f"받을 마지막 날 {until} · DB 마지막 날: 지수 {last_date(rest, 'index_daily', {'index_code': 'eq.KOSPI'})}, "
          f"종목 {last_date(rest, 'prices_daily', {})} · 열린 둥지 {opened or '없음'} · 분류 안 된 발언 {len(waiting)}건")
    if a.dry_run:
        print("--dry-run이라 여기서 멈춰요.")
        return 0

    failed = 0
    if a.skip_prices:
        print("1·2. 일봉 받기는 건너뛰어요(--skip-prices)")
    else:
        print("1·2. 지수·종목 일봉")
        failed = update_prices(rest, until)

    # 3. 반응: 전체를 다시 계산해요. 같은 섹터에 새 발언이 생기면 추정 구간에서 빼는 날도 바뀌어서예요
    print("3. 과거 반응 다시 계산")
    before = {(int(r["statement_id"]), r["stock_id"]): r["verdict"]
              for r in select_all(rest, "reactions", {"select": "statement_id,stock_id,verdict"}, key="statement_id,stock_id")}
    statements, index, cal = prepare(rest)
    engine = Engine(rest, statements, cal, index)
    stocks = stocks_by_sector()
    tally = run_reactions(engine, stocks)
    after = select_all(rest, "reactions", {"select": "statement_id,stock_id,verdict"}, key="statement_id,stock_id")
    changes = verdict_changes(before, after)
    print("  판정 " + ", ".join(f"{k} {v}" for k, v in tally.most_common()))
    print("  바뀐 줄 " + (", ".join(f"{k} {v}" for k, v in changes.most_common()) if changes else "없음"))

    # 4. 열린 둥지
    print(f"4. 열린 둥지 다시 채우기: {opened or '없음'}")
    for nest_id in opened:
        try:
            for line in run_nest(engine, nest_id, stocks):
                print("  " + line)
        except SystemExit as e:  # 섹터 없는 시연용 둥지 등은 건너뛰어요
            print(f"  둥지 {nest_id} 건너뜀: {e}")

    # 5. 분류는 비용이 들어 따로 돌려요
    if waiting:
        print(f"5. 분류 안 된 발언 {len(waiting)}건: uv run python -m report.classify")
    print("끝." + (f" 일봉 실패 {failed}개(다시 돌리면 빈 날짜만 이어 받아요)" if failed else ""))
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
