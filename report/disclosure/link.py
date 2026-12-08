#!/usr/bin/env python3
"""둥지 리포트 · 둥지에 공시 붙이기: 둥지 종목마다 발언 전 가장 최근 공시 하나를 nest_disclosures에 넣어요.

쓰는 법 (저장소 맨 위에서)
    uv run python -m report.disclosure.link --nest 3 --dry-run     건수만(DB에 안 써요)
    uv run python -m report.disclosure.link --nest 3               그 둥지의 줄을 지우고 다시 넣어요
    uv run python -m report.disclosure.link --open-nests           지금 열린 둥지 모두

규칙 (기획서 04 전처리 5 '공시 붙이기')
    - 날짜는 그 종목 시장의 날짜로 봐요: 국내 종목은 한국 날짜, 해외 종목은 미국 동부 날짜.
    - 공시 날짜가 발언 날짜와 같거나 앞인 공시 가운데 가장 최근 하나를 붙여요. 발언 날짜보다 뒤의 공시는 쓰지 않아요.
    - 공시 날짜 = 발언 날짜면 '동시 공시'(same_day), 앞이면 before. 같은 날 공시가 여럿이면 그중 가장 늦은 것.
    - 발언 날짜에서 LOOKBACK_DAYS일보다 더 앞선 공시는 붙이지 않아요(가안).
    - gap_days = 발언 날짜 − 공시 날짜. gap_minutes는 발언과 공시 둘 다 시각을 알고 공시가 발언보다 앞일 때만 채워요.
    - 계산은 모두 이 코드가 해요. 언어 모델은 쓰지 않아요. 공시가 좋은 소식인지 나쁜 소식인지는 정하지 않아요.
키: 맨 위 .env의 SUPABASE_URL(또는 NEXT_PUBLIC_SUPABASE_URL), SUPABASE_SECRET_KEY. 화면에는 번호와 건수만 찍어요.
"""
from __future__ import annotations

import argparse
import datetime as dt
from collections import Counter
from typing import Dict, List, Mapping, Optional, Sequence
from zoneinfo import ZoneInfo

from report.common import Rest, load_root_env

LOOKBACK_DAYS = 90  # 가안: 이보다 오래된 공시는 '최근 공시'로 붙이지 않아요
MARKET_TZ = {"국내": "Asia/Seoul", "해외": "America/New_York"}
ID_CHUNK = 100      # 한 번에 묻는 종목 수(주소가 너무 길어지지 않게)


def parse_time(value: object) -> dt.datetime:
    """DB의 시각 글 → 시간대가 붙은 시각."""
    t = value if isinstance(value, dt.datetime) else dt.datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    if t.tzinfo is None:
        raise ValueError("시각에 시간대가 없어요")
    return t


def pick(statement_at: dt.datetime, statement_precision: str, disclosures: Sequence[Mapping[str, object]],
         time_zone: str, lookback_days: int = LOOKBACK_DAYS) -> Optional[dict]:
    """한 종목의 공시들 가운데 발언에 붙일 하나를 골라요.

    Args:
        statement_at: 발언 시각(시간대가 붙은 값)
        statement_precision: 발언의 time_precision('time' · 'date')
        disclosures: 그 종목의 공시 줄(id, disclosed_at, time_precision)
        time_zone: 그 종목 시장의 시간대 이름
        lookback_days: 되돌아보는 한도(일)

    Returns:
        붙일 공시가 있으면 {'disclosure_id', 'relation', 'gap_days', 'gap_minutes'}, 없으면 None.
    """
    zone = ZoneInfo(time_zone)
    day = statement_at.astimezone(zone).date()
    best = None
    for d in disclosures:
        at = parse_time(d["disclosed_at"])
        d_day = at.astimezone(zone).date()
        gap = (day - d_day).days
        if gap < 0 or gap > lookback_days:
            continue
        key = (d_day, at, int(d["id"]))
        if best is None or key > best[0]:
            best = (key, d, at, gap)
    if best is None:
        return None
    _, d, at, gap = best
    minutes = None
    if statement_precision == "time" and d.get("time_precision") == "time" and at <= statement_at:
        minutes = int((statement_at - at).total_seconds() // 60)
    return {
        "disclosure_id": int(d["id"]),
        "relation": "same_day" if gap == 0 else "before",
        "gap_days": gap,
        "gap_minutes": minutes,
    }


def nest_rows(nest_id: int, statement_at: dt.datetime, statement_precision: str, stocks: Sequence[Mapping[str, object]],
              disclosures_by_stock: Mapping[str, Sequence[Mapping[str, object]]]) -> List[dict]:
    """둥지 하나의 nest_disclosures 줄(공시가 붙는 종목만).

    Args:
        nest_id: 둥지 번호
        statement_at: 그 둥지 발언의 시각
        statement_precision: 그 발언의 time_precision
        stocks: 둥지 종목의 섹터 DB 줄(id, market)
        disclosures_by_stock: 종목 id → 그 종목의 공시 줄들

    Returns:
        종목마다 많아야 한 줄. 종목 id 순서.
    """
    rows = []
    for stock in sorted(stocks, key=lambda s: str(s["id"])):
        chosen = pick(statement_at, statement_precision, disclosures_by_stock.get(str(stock["id"]), ()),
                      MARKET_TZ.get(str(stock.get("market")), MARKET_TZ["국내"]))
        if chosen:
            rows.append({"nest_id": nest_id, "stock_id": stock["id"], **chosen})
    return rows


# ── DB ───────────────────────────────────────────────────────────

def load_disclosures(rest: Rest, stock_ids: Sequence[str], statement_at: dt.datetime) -> Dict[str, List[dict]]:
    """둥지 종목들의 공시를 읽어요. 발언 앞 (LOOKBACK_DAYS + 2)일부터 발언 뒤 2일까지만(날짜 경계는 pick이 다시 봐요)."""
    start = (statement_at - dt.timedelta(days=LOOKBACK_DAYS + 2)).astimezone(dt.timezone.utc)
    end = (statement_at + dt.timedelta(days=2)).astimezone(dt.timezone.utc)
    out: Dict[str, List[dict]] = {}
    ids = sorted(set(stock_ids))
    for i in range(0, len(ids), ID_CHUNK):
        part = ids[i:i + ID_CHUNK]
        offset = 0
        while True:
            page = rest.select("disclosures", {
                "select": "id,stock_id,disclosed_at,time_precision",
                "stock_id": f"in.({','.join(part)})",
                "and": f"(disclosed_at.gte.{start:%Y-%m-%dT%H:%M:%SZ},disclosed_at.lte.{end:%Y-%m-%dT%H:%M:%SZ})",
                "order": "id", "limit": "1000", "offset": str(offset),
            })
            for d in page:
                out.setdefault(d["stock_id"], []).append(d)
            if len(page) < 1000:
                break
            offset += 1000
    return out


def run_nest(rest: Rest, nest_id: int, stock_by_id: Mapping[str, dict], dry_run: bool = False) -> List[str]:
    """둥지 하나에 공시를 붙여요(그 둥지의 지난 줄을 지우고 다시 넣어요).

    Args:
        rest: Supabase 읽기·넣기
        nest_id: 둥지 번호
        stock_by_id: 섹터 DB의 종목 id → 줄
        dry_run: True면 DB에 쓰지 않아요

    Returns:
        화면에 찍을 줄(번호와 건수만).

    Raises:
        SystemExit: 둥지나 그 발언이 없을 때.
    """
    nest = rest.select("nests", {"select": "id,statement_id", "id": f"eq.{nest_id}"})
    if not nest:
        raise SystemExit(f"둥지 {nest_id}가 없어요")
    st = rest.select("statements", {"select": "id,published_at,time_precision", "id": f"eq.{nest[0]['statement_id']}"})
    if not st:
        raise SystemExit(f"둥지 {nest_id}의 발언이 없어요")
    statement_at, precision = parse_time(st[0]["published_at"]), st[0].get("time_precision") or "time"
    signal_ids = [r["stock_id"] for r in rest.select("nest_signals", {
        "select": "stock_id", "nest_id": f"eq.{nest_id}", "order": "stock_id", "limit": "2000"})]
    stocks = [stock_by_id[i] for i in signal_ids if i in stock_by_id]
    rows = nest_rows(nest_id, statement_at, precision, stocks, load_disclosures(rest, signal_ids, statement_at))
    kinds = Counter(r["relation"] for r in rows)
    lines = [f"둥지 {nest_id}: 종목 {len(signal_ids)}개 중 공시가 붙는 종목 {len(rows)}개 "
             f"(발언 전 {kinds['before']} · 동시 공시 {kinds['same_day']})"]
    if dry_run:
        return lines
    rest.delete("nest_disclosures", {"nest_id": f"eq.{nest_id}"})
    if rows:
        rest.upsert("nest_disclosures", rows, on_conflict="nest_id,stock_id")
    return lines


def main(argv: Optional[List[str]] = None) -> int:
    from report.kiwoom.load_daily import read_stocks
    from report.update import open_nest_ids

    p = argparse.ArgumentParser(description="둥지에 공시 붙이기")
    mode = p.add_mutually_exclusive_group(required=True)
    mode.add_argument("--nest", type=int, metavar="둥지_ID", help="둥지 하나")
    mode.add_argument("--open-nests", action="store_true", help="지금 열린 둥지 모두")
    p.add_argument("--dry-run", action="store_true", help="DB에 쓰지 않고 건수만")
    args = p.parse_args(argv)

    load_root_env()
    rest = Rest.from_env()
    stock_by_id = {s["id"]: s for s in read_stocks()}
    if args.nest is not None:
        nest_ids = [args.nest]
    else:
        nests = rest.select("nests", {"select": "id,closed_at,closes_at", "order": "id", "limit": "1000"})
        nest_ids = open_nest_ids(nests, dt.datetime.now(dt.timezone.utc))
        print(f"열린 둥지 {len(nest_ids)}개")
    for nest_id in nest_ids:
        for line in run_nest(rest, nest_id, stock_by_id, args.dry_run):
            print(line)
    if args.dry_run:
        print("DB에 쓰지 않았어요(--dry-run)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
