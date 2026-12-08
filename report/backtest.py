#!/usr/bin/env python3
"""백테스트 점검: 10·11월 발언(role='replay')에 대해, 화면이 보여 줬을 과거 건수와 그 발언 뒤 실제 판정을 견줘요.
기획서 06 Validation의 '일치율'(인물별·주제별)에 쓰는 숫자예요. 화면에는 쓰지 않고 DB에도 쓰지 않아요.

    uv run python -m report.backtest
    uv run python -m report.backtest --csv report/data/cache/backtest.csv

무엇을 세나
    - 대상: replay 발언마다, 근거가 있는 섹터(find_similar가 0~3단계에서 기준일 5개를 찾은 섹터)의 국내 종목 중
      과거 사례가 5건 이상인 종목. 과거 사례는 화면과 똑같이 근거용 발언(base)의 앞선 기준일로만 세요.
    - 과거 쪽: 상승이 더 많음(up_lean) · 하락이 더 많음(down_lean) · 같음(even). 과거에 상승·하락이 나온 비율도 봐요.
    - 실제 쪽: 그 발언의 기준일에 그 종목의 판정(up · down · none). 근거 부족·제외는 따로 세고 표에서 빼요.
    - 같은 종목·같은 기준일은 한 번만 세요(같은 날의 같은 움직임을 여러 발언이 겹쳐 세지 않게).
      겹치면 가장 좁은 단계(match_level이 작은 것)에서 찾은 발언의 과거 건수를 써요.
    - 날짜 단위(⑤): 같은 날·같은 섹터의 종목들은 함께 움직이기 쉬워 서로 독립된 사례가 아니에요.
      그래서 (기준일, 섹터)를 한 묶음으로 다시 세요. 묶음의 과거 쏠림은 종목들의 상승·하락 건수 합으로,
      실제 쪽은 그날 오른 종목이 더 많으면 상승, 내린 종목이 더 많으면 하락, 같으면 엇갈림, 움직인 종목이 없으면 무반응이에요.

지키는 것
    - 숫자는 모두 코드가 계산해요(reaction.judge, count_signal). 언어 모델은 쓰지 않아요.
    - 결과는 건수 표예요. '맞힌 확률'처럼 말하지 않아요. 화면 문구에 쓰지 않아요(루트 CLAUDE.md 4절).
    - 발언 원문은 찍지 않아요. CSV에는 번호·날짜·건수만 있어요(report/data/cache/는 저장소에 올리지 않아요).
키: 맨 위 .env의 SUPABASE_URL(또는 NEXT_PUBLIC_SUPABASE_URL), SUPABASE_SECRET_KEY. 실행은 석이.
"""
from __future__ import annotations

import argparse
import csv
import datetime as dt
from collections import Counter
from pathlib import Path
from typing import Callable, Dict, List, Mapping, Optional, Sequence, Tuple

from report.build import Calendar, Engine, Semantic, domestic_by_sector, load_index, load_semantic, load_statements, match_for
from report.common import ROOT, Rest, load_root_env
from report.reaction import Reaction, count_signal
from report.similar import MIN_CASES, Stmt

LEANS = ("up_lean", "down_lean", "even")
ACTUALS = ("up", "down", "none")
MOVE_BUCKETS = ("0%", "1~19%", "20% 이상")  # 과거 사례 중 상승·하락이 나온 비율


def lean_of(up: int, down: int) -> str:
    return "up_lean" if up > down else "down_lean" if down > up else "even"


def move_bucket(up: int, down: int, cases: int) -> str:
    share = (up + down) / cases if cases else 0.0
    return MOVE_BUCKETS[0] if share == 0 else MOVE_BUCKETS[1] if share < 0.2 else MOVE_BUCKETS[2]


def backtest_rows(
    statements: Sequence[Stmt],
    cal: Calendar,
    stocks_by_sector: Mapping[str, Sequence[dict]],
    reaction_of: Callable[[dict, dt.date, str], Reaction],
    role: str = "replay",
    semantic: Optional[Semantic] = None,
) -> Tuple[List[dict], Counter]:
    """견줄 줄(종목·기준일마다 한 줄)과, 실제 판정이 근거 부족·제외라 뺀 건수.
    semantic(의미로 찾은 결과)을 주면 찾아 본 기록이 있는 발언·섹터는 그 결과로 세요(match_level 4)."""
    bd = lambda s: cal.base_date(s.published_at)  # noqa: E731
    best: Dict[Tuple[str, dt.date], dict] = {}
    skipped: Counter = Counter()
    for t in statements:
        if t.role != role or not t.sectors:
            continue
        day = bd(t)
        for sid in sorted(t.sectors):
            m = match_for(t, sid, statements, bd, semantic)
            if m.level is None:
                continue
            past_days = sorted({bd(s) for s in m.statements})
            for stock in stocks_by_sector.get(sid, []):
                sig = count_signal(reaction_of(stock, d, sid) for d in past_days)
                if sig.cases < MIN_CASES:
                    continue
                actual = reaction_of(stock, day, sid).verdict
                if actual not in ACTUALS:
                    skipped[actual] += 1
                    continue
                row = {
                    "statement_id": t.id, "base_date": day, "actor": t.actor, "topic": t.topic,
                    "sector_id": sid, "direction": t.sectors[sid], "match_level": m.level, "stock_id": stock["id"],
                    "cases": sig.cases, "up_count": sig.up_count, "down_count": sig.down_count,
                    "none_count": sig.none_count, "actual": actual,
                }
                key = (stock["id"], day)
                if key not in best or m.level < best[key]["match_level"]:
                    best[key] = row
    rows = sorted(best.values(), key=lambda r: (r["base_date"], r["stock_id"]))
    return rows, skipped


def lean_table(rows: Sequence[dict]) -> Dict[str, Counter]:
    table = {lean: Counter() for lean in LEANS}
    for r in rows:
        table[lean_of(r["up_count"], r["down_count"])][r["actual"]] += 1
    return table


def move_table(rows: Sequence[dict]) -> Dict[str, Counter]:
    table = {b: Counter() for b in MOVE_BUCKETS}
    for r in rows:
        table[move_bucket(r["up_count"], r["down_count"], r["cases"])]["moved" if r["actual"] != "none" else "none"] += 1
    return table


def same_way(rows: Sequence[dict]) -> Tuple[int, int]:
    """실제로 상승·하락이 나온 줄 가운데, 과거 쏠림과 방향이 같은 줄 수 / 쏠림이 있던 줄 수."""
    moved = [r for r in rows if r["actual"] != "none" and lean_of(r["up_count"], r["down_count"]) != "even"]
    same = sum(1 for r in moved if lean_of(r["up_count"], r["down_count"]) == f"{r['actual']}_lean")
    return same, len(moved)


def day_groups(rows: Sequence[dict]) -> List[dict]:
    """(기준일, 섹터) 묶음마다 하나. 종목 수, 실제 상승·하락·무반응 종목 수, 과거 쏠림, 실제 쪽."""
    groups: Dict[Tuple[dt.date, str], List[dict]] = {}
    for r in rows:
        groups.setdefault((r["base_date"], r["sector_id"]), []).append(r)
    out = []
    for (day, sid), g in sorted(groups.items()):
        c = Counter(r["actual"] for r in g)
        actual = "none" if c["up"] + c["down"] == 0 else "up" if c["up"] > c["down"] else "down" if c["down"] > c["up"] else "mixed"
        out.append({
            "base_date": day, "sector_id": sid, "stocks": len(g), "up": c["up"], "down": c["down"], "none": c["none"],
            "lean": lean_of(sum(r["up_count"] for r in g), sum(r["down_count"] for r in g)), "actual": actual,
        })
    return out


def day_lines(rows: Sequence[dict]) -> List[str]:
    groups = day_groups(rows)
    moved_rows = sum(g["up"] + g["down"] for g in groups)
    moved = [g for g in groups if g["up"] + g["down"]]
    lines = [f"⑤ 날짜 단위(기준일·섹터 묶음): 묶음 {len(groups)}개 · 기준일 {len({g['base_date'] for g in groups})}개 · "
             f"섹터 {len({g['sector_id'] for g in groups})}개"]
    lines.append(f"   움직인 종목이 있던 묶음 {len(moved)}개가 움직인 줄 {moved_rows}개를 모두 만들었어요")
    top = sorted(moved, key=lambda g: -(g["up"] + g["down"]))[:3]
    if top and moved_rows:
        share = sum(g["up"] + g["down"] for g in top)
        parts = [f"{g['base_date']} {g['sector_id']} 상승{g['up']}·하락{g['down']}" for g in top]
        lines.append(f"   그중 가장 많이 움직인 묶음 {len(top)}개가 {share}줄 ({', '.join(parts)})")
    lines.append("   과거 쏠림 \\ 그날 실제   상승   하락   엇갈림   무반응")
    for lean, name in zip(LEANS, ("상승이 많았음", "하락이 많았음", "같았음")):
        c = Counter(g["actual"] for g in groups if g["lean"] == lean)
        lines.append(f"   {name:<12} {c['up']:>6} {c['down']:>6} {c['mixed']:>8} {c['none']:>8}")
    leaned = [g for g in groups if g["actual"] in ("up", "down") and g["lean"] != "even"]
    same = sum(1 for g in leaned if g["lean"] == f"{g['actual']}_lean")
    lines.append(f"   한쪽으로 움직인 묶음 중 과거 쏠림과 방향이 같은 묶음: {same} / {len(leaned)}")
    return lines


def report_lines(rows: Sequence[dict], skipped: Counter) -> List[str]:
    lines = [f"견준 줄 {len(rows)}개(종목·기준일마다 한 줄) · 발언 {len({r['statement_id'] for r in rows})}건 · "
             f"뺀 것(실제 판정이 근거 부족·제외) {sum(skipped.values())}개"]
    lines.append("")
    lines.append("① 과거 쏠림 × 실제 판정 (건수)")
    lines.append("   과거 \\ 실제      상승   하락   무반응")
    for lean, name in zip(LEANS, ("상승이 많았음", "하락이 많았음", "같았음")):
        c = lean_table(rows)[lean]
        lines.append(f"   {name:<10} {c['up']:>6} {c['down']:>6} {c['none']:>8}")
    same, total = same_way(rows)
    lines.append(f"   실제로 오르거나 내린 줄 중 과거 쏠림과 방향이 같은 줄: {same} / {total}")
    lines.append("")
    lines.append("② 과거에 움직인 비율 × 실제로 움직였나 (건수)")
    lines.append("   과거 상승·하락 비율   움직임   무반응")
    for b, c in move_table(rows).items():
        lines.append(f"   {b:<16} {c['moved']:>8} {c['none']:>8}")
    for field, title in (("actor", "③ 인물별"), ("topic", "④ 주제별")):
        lines.append("")
        lines.append(f"{title}: 줄 수 · 실제 상승/하락/무반응 · 방향이 같은 줄/쏠림 있던 움직임")
        groups: Dict[str, List[dict]] = {}
        for r in rows:
            groups.setdefault(r[field], []).append(r)
        for name in sorted(groups):
            g = groups[name]
            c = Counter(r["actual"] for r in g)
            s, t = same_way(g)
            lines.append(f"   {name}: {len(g)} · {c['up']}/{c['down']}/{c['none']} · {s}/{t}")
    lines.append("")
    lines.extend(day_lines(rows))
    lines.append("")
    lines.append("주의: 내부 점검용 건수예요. 화면·발표에서 '맞힌 확률'로 말하지 않아요.")
    return lines


def write_csv(path: Path, rows: Sequence[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fields = ["statement_id", "base_date", "actor", "topic", "sector_id", "direction", "match_level", "stock_id",
              "cases", "up_count", "down_count", "none_count", "actual"]
    with path.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        for r in rows:
            w.writerow({k: (v.isoformat() if isinstance(v, dt.date) else v) for k, v in r.items()})


def main(argv: Optional[List[str]] = None) -> int:
    p = argparse.ArgumentParser(description="백테스트 점검(DB에 쓰지 않아요)")
    p.add_argument("--csv", type=Path, help="줄마다의 건수를 CSV로(예: report/data/cache/backtest.csv)")
    a = p.parse_args(argv)

    load_root_env()
    rest = Rest.from_env()
    statements = load_statements(rest)
    index = {code: load_index(rest, code) for code in ("KOSPI", "KOSDAQ")}
    if not index["KOSPI"] or not index["KOSDAQ"]:
        raise SystemExit("지수 일봉이 없어요. 먼저 키움 지수 받기를 해요.")
    today = dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).date()
    cal = Calendar.build(index["KOSPI"], today + dt.timedelta(days=14))
    semantic = load_semantic(rest)
    engine = Engine(rest, statements, cal, index, semantic)
    print(f"의미로 찾아 본 발언·섹터 짝 {len(semantic)}개(없는 짝은 유형 라벨 방식)")
    rows, skipped = backtest_rows(statements, cal, domestic_by_sector(), engine.reaction, semantic=semantic)
    for line in report_lines(rows, skipped):
        print(line)
    if a.csv:
        path = a.csv if a.csv.is_absolute() else ROOT / a.csv
        write_csv(path, rows)
        print(f"CSV: {path} ({len(rows)}줄)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
