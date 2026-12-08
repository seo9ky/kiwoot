#!/usr/bin/env python3
"""둥지 리포트 · 공시 파일 넣기: 팀원이 DART · SEC에서 모아 둔 엑셀 목록을 disclosures에 넣어요.

쓰는 법 (저장소 맨 위에서)
    uv run python -m report.disclosure.files --dry-run               건수만 보기(키 필요 없음)
    uv run python -m report.disclosure.files                         넣기(맨 위 .env의 Supabase 값 필요)
    uv run python -m report.disclosure.files 파일1.xlsx 파일2.xlsx    파일을 직접 고르기

기본 파일: report/data/raw/disclosure/*.xlsx (저장소에 올리지 않는 자리)
파일 종류는 머리 칸으로 알아봐요: rcept_no가 있으면 DART 목록, accessionNumber가 있으면 SEC 목록.

지키는 것
    - 실시간 받기(dart.py, sec.py)와 같은 함수(to_row)로 같은 모양의 줄을 만들어요.
    - 섹터 DB(stocks.csv)에 있는 종목의 공시만, 기획서 범위의 유형만 넣어요.
    - AI 해석 칸(summary)은 건드리지 않아요. 다시 넣어도 이미 받은 해석은 남아요.
    - 화면에는 건수만 찍어요(회사 이름·제목은 찍지 않아요).
"""
from __future__ import annotations

import argparse
import sys
from collections import Counter
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Sequence, Tuple

from report.common import ROOT, Rest, load_root_env
from report.disclosure import dart, sec

DEFAULT_DIR = ROOT / "report" / "data" / "raw" / "disclosure"
DART_MARK, SEC_MARK = "rcept_no", "accessionNumber"


def read_rows(path: Path) -> Tuple[List[str], Iterable[Dict[str, object]]]:
    """엑셀 첫 시트 → (머리 칸, 줄들). 줄은 하나씩 읽어요(SEC 목록은 4만 줄이 넘어요)."""
    import openpyxl  # 설치: 저장소 맨 위에서 uv sync

    book = openpyxl.load_workbook(path, read_only=True, data_only=True)
    rows = book.worksheets[0].iter_rows(values_only=True)
    header = [str(h) for h in next(rows)]

    def each():
        try:
            for r in rows:
                if any(v is not None for v in r):
                    yield dict(zip(header, r))
        finally:
            book.close()

    return header, each()


def kind_of_file(header: Sequence[str]) -> Optional[str]:
    """머리 칸으로 파일 종류를 알아봐요: 'dart' · 'sec' · None."""
    if DART_MARK in header:
        return "dart"
    if SEC_MARK in header:
        return "sec"
    return None


def sec_stock(raw: Dict[str, object], by_ticker: Dict[str, dict]) -> Optional[dict]:
    """SEC 줄의 ticker, 없으면 all_tickers 가운데 섹터 DB에 있는 종목."""
    names = [raw.get("ticker")] + str(raw.get("all_tickers") or "").split(",")
    for name in names:
        stock = by_ticker.get(sec.norm_ticker(name))
        if stock is not None:
            return stock
    return None


def build(files: Sequence[Tuple[str, Iterable[Dict[str, object]]]], stocks: Sequence[dict]) -> Tuple[List[dict], Counter]:
    """파일들의 줄 → (disclosures에 넣을 줄, 건수 집계).

    Args:
        files: (종류 'dart'·'sec', 줄들)의 목록
        stocks: 섹터 DB 줄(read_stocks)

    Returns:
        (넣을 줄: 공시 시각 순서, 집계: (출처, '넣음'·'뺌', 유형 또는 까닭) → 건수).
        같은 공시 번호는 한 번만 넣어요.
    """
    by_code, by_ticker = dart.domestic_by_code(stocks), sec.overseas_by_ticker(stocks)
    rows: Dict[Tuple[str, str], dict] = {}
    tally: Counter = Counter()
    for source, raws in files:
        for raw in raws:
            if source == "dart":
                row, why = dart.to_row(raw, by_code)
            else:
                stock = sec_stock(raw, by_ticker)
                row, why = sec.to_row(raw, stock, raw.get("cik")) if stock else (None, "우리 종목 아님")
            if row is None:
                tally[(source, "뺌", why)] += 1
            elif (source, row["source_ref"]) in rows:
                tally[(source, "뺌", "겹침")] += 1
            else:
                rows[(source, row["source_ref"])] = row
                tally[(source, "넣음", why)] += 1
    return sorted(rows.values(), key=lambda r: (r["disclosed_at"], r["source"], r["source_ref"])), tally


def report_lines(rows: Sequence[dict], tally: Counter) -> List[str]:
    """건수만 적은 줄들(출처마다 넣을 수, 붙은 종목 수, 유형별 · 뺀 까닭별)."""
    lines = []
    for source in ("dart", "sec"):
        mine = [r for r in rows if r["source"] == source]
        if not mine and not any(k[0] == source for k in tally):
            continue
        lines.append(f"{source}: 넣을 공시 {len(mine)}건 · 붙은 종목 {len({r['stock_id'] for r in mine})}개"
                     f" · 정정 {sum(1 for r in mine if r['is_correction'])}건")
        if mine:
            lines.append(f"  기간: {mine[0]['disclosed_at']} ~ {mine[-1]['disclosed_at']} (UTC)")
        for (src, what, why), n in sorted(tally.items()):
            if src == source:
                lines.append(f"  {what} · {why} {n}")
    return lines


def main(argv: Optional[List[str]] = None) -> int:
    from report.kiwoom.load_daily import read_stocks

    p = argparse.ArgumentParser(description="공시 파일 넣기")
    p.add_argument("files", nargs="*", type=Path)
    p.add_argument("--dry-run", action="store_true", help="넣지 않고 건수만")
    args = p.parse_args(argv)

    paths = args.files or sorted(DEFAULT_DIR.glob("*.xlsx"))
    if not paths:
        sys.exit(f"파일이 없어요. {DEFAULT_DIR.relative_to(ROOT)}/ 에 DART · SEC 목록 엑셀을 두어요.")
    files = []
    for path in paths:
        header, raws = read_rows(path)
        source = kind_of_file(header)
        if source is None:
            sys.exit(f"{path.name}: DART 목록({DART_MARK})도 SEC 목록({SEC_MARK})도 아니에요.")
        files.append((source, raws))
    rows, tally = build(files, read_stocks())

    print(f"파일 {len(paths)}개 → 넣을 공시 {len(rows)}건")
    for line in report_lines(rows, tally):
        print("  " + line)
    if args.dry_run:
        print("DB에 쓰지 않았어요(--dry-run)")
        return 0
    load_root_env()
    Rest.from_env().upsert("disclosures", rows, on_conflict="source,source_ref")
    print(f"DB에 넣었어요: {len(rows)}건(이미 있던 줄은 같은 값으로 덮어써요. AI 해석 칸은 그대로예요)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
