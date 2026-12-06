"""섹터 DB 파일에서 기준 데이터 SQL(reference_data.sql)을 만들어요.

읽는 것: report/data/reference/sectors.csv, stocks.csv (섹터 DB v12, 키움 응답으로 만든 것)
쓰는 것: supabase/seed/reference_data.sql

    python3 supabase/seed/build_reference_sql.py

만든 SQL은 석이가 Supabase SQL 편집기에서 migration 두 개를 적용한 뒤에 돌려요.
같은 SQL을 다시 돌려도 됩니다(있으면 고쳐 쓰기).
"""

from __future__ import annotations

import csv
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
REF = ROOT / "report" / "data" / "reference"
OUT = Path(__file__).with_name("reference_data.sql")

# 키움 시장 9개. 지수는 노션 15절: 코스피 계열은 KOSPI, 코스닥은 KOSDAQ, 나머지는 확인한 뒤 정해요(비워 둠).
MARKETS = [
    # kiwoom_market, country, index_code, time_zone, close_time
    ("코스피", "KR", "KOSPI", "Asia/Seoul", "15:30"),
    ("코스피(리츠)", "KR", "KOSPI", "Asia/Seoul", "15:30"),
    ("코스피(인프라펀드)", "KR", "KOSPI", "Asia/Seoul", "15:30"),
    ("코스피(부동산펀드)", "KR", "KOSPI", "Asia/Seoul", "15:30"),
    ("코스닥", "KR", "KOSDAQ", "Asia/Seoul", "15:30"),
    ("코넥스", "KR", None, "Asia/Seoul", "15:30"),
    ("NASDAQ", "US", None, "America/New_York", "16:00"),
    ("NYSE", "US", None, "America/New_York", "16:00"),
    ("AMEX", "US", None, "America/New_York", "16:00"),
]


def q(value: str | None) -> str:
    if value is None:
        return "null"
    return "'" + str(value).replace("'", "''") + "'"


def read(name: str) -> list[dict[str, str]]:
    with open(REF / name, encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def main() -> None:
    sectors = read("sectors.csv")
    stocks = read("stocks.csv")

    sector_ids = {s["id"] for s in sectors}
    market_names = {m[0] for m in MARKETS}
    problems = [s["id"] for s in stocks if s["sector_id"] not in sector_ids]
    problems += [s["id"] for s in stocks if s["kiwoom_market"] not in market_names]
    if problems:
        raise SystemExit(f"섹터나 시장을 못 찾은 종목이 있어요: {problems[:10]}")

    lines = [
        "-- 자동으로 만든 파일이에요. 고치지 말고 build_reference_sql.py를 다시 돌려요.",
        f"-- 섹터 {len(sectors)}개, 시장 {len(MARKETS)}개, 종목 {len(stocks)}개 (섹터 DB v12)",
        "begin;",
        "",
        "insert into public.sectors (id, group_name, name, description) values",
        ",\n".join(
            f"  ({q(s['id'])}, {q(s['group_name'])}, {q(s['name'])}, {q(s['description'])})" for s in sectors
        ),
        "on conflict (id) do update set group_name = excluded.group_name, name = excluded.name,"
        " description = excluded.description;",
        "",
        "insert into public.markets (kiwoom_market, country, index_code, time_zone, close_time) values",
        ",\n".join(f"  ({q(m)}, {q(c)}, {q(i)}, {q(t)}, {q(h)})" for m, c, i, t, h in MARKETS),
        "on conflict (kiwoom_market) do update set country = excluded.country, index_code = excluded.index_code,"
        " time_zone = excluded.time_zone, close_time = excluded.close_time;",
        "",
        "insert into public.stocks (id, market, name, kiwoom_code, kiwoom_market, sector_id) values",
        ",\n".join(
            f"  ({q(s['id'])}, {q(s['market'])}, {q(s['name'])}, {q(s['kiwoom_code'])},"
            f" {q(s['kiwoom_market'])}, {q(s['sector_id'])})"
            for s in stocks
        ),
        "on conflict (id) do update set market = excluded.market, name = excluded.name,"
        " kiwoom_code = excluded.kiwoom_code, kiwoom_market = excluded.kiwoom_market,"
        " sector_id = excluded.sector_id;",
        "",
        "commit;",
        "",
    ]
    OUT.write_text("\n".join(lines), encoding="utf-8")
    print(f"썼어요 → {OUT.relative_to(ROOT)} (섹터 {len(sectors)}, 시장 {len(MARKETS)}, 종목 {len(stocks)})")


if __name__ == "__main__":
    main()
