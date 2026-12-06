#!/usr/bin/env python3
"""키움 일봉을 받아 prices_daily·index_daily에 쌓아요(석이 컴퓨터. 키·IP 등록 필요).

'과거는 미리 쌓고, 그 뒤로는 빈 날짜만' (12/6 석이가 고른 방식)
    처음 한 번:   uv run python report/kiwoom/load_daily.py                     국내 전 종목, 기본 2025-06-01부터
    섹터만:       uv run python report/kiwoom/load_daily.py --sector N01,N05    (발언이 뜬 섹터만 바로 받을 때)
    종목만:       uv run python report/kiwoom/load_daily.py --code 005930
    받기만:       ... --dry-run                                           (DB에 넣지 않고 건수만)
    지수도:       ... --index                                             (지수 요청 형식을 확인한 뒤)

빈 날짜만 받기
    DB의 마지막 날짜보다 14일 앞부터 다시 받아, 겹치는 날의 종가가 DB와 0.5% 넘게 다르면
    (분할·병합으로 수정주가가 바뀐 것) 그 종목은 처음부터 다시 받아 덮어써요.

2025-06-01부터인 까닭: 2026년 1월 발언의 추정 구간(기준일 140거래일 전)까지 닿게.
미국 종목은 요청 형식을 확인하기 전이라 건너뛰어요.
"""
from __future__ import annotations

import argparse
import csv
import datetime as dt
import sys
from pathlib import Path
from typing import Dict, List, Optional, Sequence

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from report.common import ROOT, Rest, load_root_env  # noqa: E402
from report.kiwoom.client import Kiwoom, KiwoomError  # noqa: E402
from report.kiwoom.daily import INDEX_CODES, INDEX_SPEC, STOCK_SPEC, fetch_daily  # noqa: E402

KST = dt.timezone(dt.timedelta(hours=9))
DEFAULT_SINCE = dt.date(2025, 6, 1)
OVERLAP_DAYS = 14
DRIFT = 0.005  # 겹친 날 종가가 이만큼 넘게 다르면 다시 받기


def read_stocks(path: Path = ROOT / "report" / "data" / "reference" / "stocks.csv") -> List[dict]:
    with path.open(encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def pick(stocks: Sequence[dict], sectors: Optional[Sequence[str]], codes: Optional[Sequence[str]]) -> List[dict]:
    out = [s for s in stocks if s["market"] == "국내"]  # 미국은 요청 형식 확인 전
    if sectors:
        out = [s for s in out if s["sector_id"] in set(sectors)]
    if codes:
        out = [s for s in out if s["kiwoom_code"] in set(codes)]
    return out


def needs_full_reload(db_close: Dict[dt.date, float], fresh: Sequence[dict], drift: float = DRIFT) -> bool:
    """겹친 날의 종가가 다르면 수정주가가 바뀐 것 → 처음부터 다시."""
    for row in fresh:
        old = db_close.get(row["trade_date"])
        if old and abs(row["close"] / old - 1) > drift:
            return True
    return False


def to_db(rows: Sequence[dict], key: str, value: str) -> List[dict]:
    return [{key: value, **{k: (v.isoformat() if isinstance(v, dt.date) else v) for k, v in r.items()}} for r in rows]


def load_stock(kiwoom: Kiwoom, rest: Optional[Rest], stock: dict, since: dt.date, until: dt.date) -> str:
    code, sid = stock["kiwoom_code"], stock["id"]
    start = since
    db_close: Dict[dt.date, float] = {}
    if rest:
        last = rest.select("prices_daily", {"select": "trade_date", "stock_id": f"eq.{sid}", "order": "trade_date.desc", "limit": "1"})
        if last:
            start = max(since, dt.date.fromisoformat(last[0]["trade_date"]) - dt.timedelta(days=OVERLAP_DAYS))
            recent = rest.select("prices_daily", {"select": "trade_date,close", "stock_id": f"eq.{sid}", "trade_date": f"gte.{start.isoformat()}"})
            db_close = {dt.date.fromisoformat(r["trade_date"]): float(r["close"]) for r in recent}
    rows = fetch_daily(kiwoom, STOCK_SPEC, code, start, until)
    note = ""
    if start > since and needs_full_reload(db_close, rows):
        rows = fetch_daily(kiwoom, STOCK_SPEC, code, since, until)
        note = " (수정주가가 바뀌어 처음부터 다시)"
    if rest and rows:
        rest.upsert("prices_daily", to_db(rows, "stock_id", sid), "stock_id,trade_date")
    span = f"{rows[0]['trade_date']}~{rows[-1]['trade_date']}" if rows else "없음"
    return f"{sid} {code} {stock['name']}: {len(rows)}일 {span}{note}"


def main(argv: Optional[List[str]] = None) -> int:
    p = argparse.ArgumentParser(description="키움 일봉 쌓기")
    p.add_argument("--sector", help="섹터 ID(쉼표로 여럿)")
    p.add_argument("--code", help="종목코드(쉼표로 여럿)")
    p.add_argument("--since", type=dt.date.fromisoformat, default=DEFAULT_SINCE)
    p.add_argument("--until", type=dt.date.fromisoformat, default=dt.datetime.now(KST).date())
    p.add_argument("--index", action="store_true", help="코스피·코스닥 지수도")
    p.add_argument("--dry-run", action="store_true")
    a = p.parse_args(argv)

    load_root_env()
    kiwoom = Kiwoom.from_env()
    rest = None if a.dry_run else Rest.from_env()

    if a.index:
        for name, code in INDEX_CODES.items():
            rows = fetch_daily(kiwoom, INDEX_SPEC, code, a.since, a.until)  # 형식 확인 전이면 여기서 멈춰요
            if rest and rows:
                rest.upsert("index_daily", [{"index_code": name, "trade_date": r["trade_date"].isoformat(), "close": r["close"]} for r in rows], "index_code,trade_date")
            print(f"지수 {name}: {len(rows)}일")

    stocks = pick(read_stocks(), a.sector.split(",") if a.sector else None, a.code.split(",") if a.code else None)
    print(f"종목 {len(stocks)}개를 받아요({a.since}~{a.until}).")
    failed = 0
    for i, stock in enumerate(stocks, 1):
        try:
            print(f"[{i}/{len(stocks)}] " + load_stock(kiwoom, rest, stock, a.since, a.until))
        except (KiwoomError, RuntimeError, OSError) as e:  # 한 종목이 실패해도 다음 종목으로
            failed += 1
            print(f"[{i}/{len(stocks)}] {stock['id']} 실패: {e}")
    print(f"끝. 실패 {failed}개, 키움 요청 {kiwoom.calls}번")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
