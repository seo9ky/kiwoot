"""둥지 리포트 만들기: 비슷한 과거 발언 → 과거 반응 → 종목별 신호 (report/CLAUDE.md 흐름 3~5).

    근거 수 점검(주가 없어도 돼요, DB에 안 써요):
        uv run python -m report.build --coverage
    과거 반응 계산 → reactions (키움 일봉·지수 일봉이 DB에 있어야 해요):
        uv run python -m report.build --reactions
    둥지 하나 채우기 → nest_sectors(match_level), nest_similar, nest_signals:
        uv run python -m report.build --nest 3
    둥지를 열 발언 고르기(DB에 안 써요. 번호·날짜·건수만):
        uv run python -m report.build --candidates
    발언 번호로 둥지를 열고(open_nest, 24시간) 바로 채우기:
        uv run python -m report.build --open 1234

지키는 것
    - 숫자는 모두 이 코드가 계산해요(reaction.judge, count_signal). 이 파일은 언어 모델을 부르지 않아요.
    - 비슷한 과거 발언: 그 발언·섹터를 의미로 찾아 본 기록(report/semantic.py)이 있으면 그 결과를 쓰고(4단계 표시),
      없으면 유형 라벨 방식(report/similar.py 0~3단계)을 써요.
    - 국내 종목만 계산해요. 미국 종목은 기준일 규칙과 시세 요청 형식이 아직 정해지지 않았어요.
    - 투표(votes)는 읽지 않아요.
    - 화면에는 건수만 찍어요. 발언 원문은 찍지 않아요.
키: 맨 위 .env의 SUPABASE_URL(또는 NEXT_PUBLIC_SUPABASE_URL), SUPABASE_SECRET_KEY. 실행은 석이.
"""
from __future__ import annotations

import argparse
import datetime as dt
from collections import Counter
from dataclasses import dataclass, field
from typing import Callable, Dict, Iterable, List, Mapping, Optional, Sequence, Tuple

from report.common import Rest, load_root_env
from report.reaction import Params, Reaction, base_date_for, count_signal, judge, judgement_dates
from report.similar import LEVEL_NAMES, MIN_CASES, Match, Stmt, by_sector, find_similar, semantic_match  # noqa: F401

KR_TZ = "Asia/Seoul"
KR_CLOSE = dt.time(15, 30)
KR_INDEX = {"코스피": "KOSPI", "코스닥": "KOSDAQ"}  # 그 밖의 국내 시장(리츠 등)도 코스피를 써요(markets 표)
SIMILAR_KEEP = 20  # nest_similar에 남기는 비슷한 발언 수(최근 것부터)


# ── 달력과 기준일 ─────────────────────────────────────────────────

@dataclass
class Calendar:
    days: List[dt.date]
    approx_from: Optional[dt.date] = None  # 이 날부터는 지수 자료가 없어 평일로 어림한 날

    @classmethod
    def build(cls, index_days: Iterable[dt.date], until: dt.date) -> "Calendar":
        """지수 일봉의 날짜가 거래일이에요. 그 뒤(아직 자료가 없는 날)는 평일로 어림해요(근거 수 점검용).
        지수 자료가 아예 없으면 전부 평일로 어림해요. 어림한 날의 반응은 계산하지 않아요."""
        known = sorted(set(index_days))
        start = known[-1] + dt.timedelta(days=1) if known else dt.date(2025, 1, 1)
        extra, d = [], start
        while d <= until:
            if d.weekday() < 5:
                extra.append(d)
            d += dt.timedelta(days=1)
        return cls(known + extra, start if extra else None)

    def base_date(self, published_at: dt.datetime) -> dt.date:
        return base_date_for(published_at, self.days, KR_CLOSE, KR_TZ)


# ── 비슷한 과거 발언 고르기 ───────────────────────────────────────

# (발언 id, 섹터) → 의미로 찾아 확인까지 받은 과거 발언 id(순위 순서). 찾아 본 기록이 있는 짝만 들어 있어요.
Semantic = Mapping[Tuple[int, str], Sequence[int]]


def match_for(target: Stmt, sector_id: str, statements: Sequence[Stmt],
              base_date_of: Callable[[Stmt], dt.date], semantic: Optional[Semantic] = None) -> Match:
    """그 발언·섹터의 비슷한 과거 발언. 의미로 찾아 본 기록이 있으면 그 결과, 없으면 유형 라벨 방식이에요.

    Args:
        semantic: load_semantic()이 읽은 것. None이거나 그 짝이 없으면 유형 라벨 방식으로 찾아요.

    Returns:
        Match. level은 0~3(유형 라벨) · 4(의미로 찾음) · None(근거 부족).
    """
    if semantic is not None and (target.id, sector_id) in semantic:
        return semantic_match(target, sector_id, semantic[(target.id, sector_id)], statements, base_date_of)
    return find_similar(target, sector_id, statements, base_date_of)


# ── 반응과 신호 ───────────────────────────────────────────────────

@dataclass
class Prices:
    close: Dict[dt.date, float]
    volume: Dict[dt.date, int] = field(default_factory=dict)


def sector_skip_dates(statements: Sequence[Stmt], sector_id: str, cal: Calendar) -> set:
    """같은 섹터 발언들의 판정 날짜(기준일과 다음 거래일). 추정 구간에서 빼요(기획서 04)."""
    days = [cal.base_date(s.published_at) for s in statements if sector_id in s.sectors]
    return judgement_dates(days, cal.days)


def react(prices: Prices, index_close: Mapping[dt.date, float], cal: Calendar, base_date: dt.date,
          skip: Iterable[dt.date], params: Params = Params()) -> Reaction:
    if cal.approx_from and base_date >= cal.approx_from:
        return Reaction(base_date, "insufficient", why="지수 자료가 아직 없는 날")
    calendar = [d for d in cal.days if not cal.approx_from or d < cal.approx_from]
    return judge(prices.close, index_close, calendar, base_date, skip, prices.volume or None, params)


def nest_rows(
    nest_id: int,
    matches: Sequence[Match],
    stocks_by_sector: Mapping[str, Sequence[dict]],
    reaction_of: Callable[[dict, dt.date, str], Reaction],
    base_date_of: Callable[[Stmt], dt.date],
) -> Tuple[List[dict], List[dict], List[dict]]:
    """둥지 하나의 nest_sectors, nest_similar, nest_signals 줄.
    reaction_of(종목, 기준일, 섹터) → 그 종목의 그 기준일 반응."""
    sectors, similar, signals = [], [], []
    ordered = sorted(matches, key=lambda m: (m.level is None, m.level if m.level is not None else 9, -m.days, m.sector_id))
    for sort_no, m in enumerate(ordered):
        sectors.append({"nest_id": nest_id, "sector_id": m.sector_id, "sort_no": sort_no, "match_level": m.level})
        if m.level is None:
            continue
        for rank, s in enumerate(m.statements[:SIMILAR_KEEP], 1):
            similar.append({"nest_id": nest_id, "sector_id": m.sector_id, "statement_id": s.id, "rank_no": rank})
        days = sorted({base_date_of(s) for s in m.statements})
        for stock in stocks_by_sector.get(m.sector_id, []):
            sig = count_signal(reaction_of(stock, d, m.sector_id) for d in days)
            signals.append({"nest_id": nest_id, "stock_id": stock["id"], "cases": sig.cases,
                            "up_count": sig.up_count, "down_count": sig.down_count, "none_count": sig.none_count})
    return sectors, similar, signals


def coverage(statements: Sequence[Stmt], cal: Calendar, role: str = "replay",
             semantic: Optional[Semantic] = None) -> List[str]:
    """그 역할의 발언마다, 섹터마다 몇 단계에서 5건을 찾는지 세어요(건수만). 이벤트 대표만 봐요."""
    levels: Counter = Counter()
    ok_stmts, total_stmts = 0, 0
    for t in statements:
        if t.role != role or not t.sectors or not t.leads_event:
            continue
        total_stmts += 1
        found = False
        for sid in t.sectors:
            m = match_for(t, sid, statements, lambda s: cal.base_date(s.published_at), semantic)
            levels[m.level] += 1
            found = found or m.level is not None
        ok_stmts += found
    pairs = sum(levels.values())
    lines = [f"{role} 발언 {total_stmts}건(섹터 있음) · 발언·섹터 짝 {pairs}개"]
    for lv in (0, 1, 2, 3, 4):
        lines.append(f"  {lv}단계({LEVEL_NAMES[lv]})에서 찾음 {levels[lv]}")
    lines.append(f"  근거 부족({MIN_CASES}건 미만) {levels[None]}")
    if semantic is not None:
        tried = sum(1 for t in statements if t.role == role and t.leads_event for sid in t.sectors if (t.id, sid) in semantic)
        lines.append(f"  의미로 찾아 본 짝 {tried} / {pairs} (나머지는 유형 라벨 방식)")
    lines.append(f"  근거 있는 섹터가 하나라도 있는 발언 {ok_stmts} / {total_stmts}")
    if cal.approx_from:
        lines.append(f"  참고: {cal.approx_from}부터는 지수 자료가 없어 평일로 어림했어요")
    return lines


def candidates(
    statements: Sequence[Stmt],
    cal: Calendar,
    stocks_by_sector: Mapping[str, Sequence[dict]],
    reaction_of: Callable[[dict, dt.date, str], Reaction],
    role: str = "replay",
    semantic: Optional[Semantic] = None,
) -> List[dict]:
    """둥지를 열 만한 발언: 그 역할의 섹터 있는 발언마다 근거 있는 섹터 수와 사례 5건 이상인 종목 수.
    종목이 많은 것부터, 같으면 최근 발언부터. 같은 일을 다룬 묶음은 대표만 넣어요."""
    bd = lambda s: cal.base_date(s.published_at)  # noqa: E731
    out = []
    for t in statements:
        if t.role != role or not t.sectors or not t.leads_event:
            continue
        matches = [match_for(t, sid, statements, bd, semantic) for sid in t.sectors]
        _, _, signals = nest_rows(0, matches, stocks_by_sector, reaction_of, bd)
        out.append({
            "statement_id": t.id,
            "published_at": t.published_at,
            "actor": t.actor,
            "sectors": len(matches),
            "sectors_found": sum(1 for m in matches if m.level is not None),
            "levels": sorted(m.level for m in matches if m.level is not None),
            "stocks_enough": sum(1 for x in signals if x["cases"] >= MIN_CASES),
        })
    out.sort(key=lambda c: (-c["stocks_enough"], -c["sectors_found"], -c["published_at"].timestamp()))
    return out


# ── DB 읽기 ───────────────────────────────────────────────────────

def select_all(rest: Rest, table: str, query: Dict[str, str], key: str = "id") -> List[dict]:
    out: List[dict] = []
    offset = 0
    while True:
        page = rest.select(table, dict(query, order=key, limit="1000", offset=str(offset)))
        out.extend(page)
        if len(page) < 1000:
            return out
        offset += 1000


def load_statements(rest: Rest) -> List[Stmt]:
    query = {"topic": "not.is.null", "actor": "not.is.null"}
    try:
        rows = select_all(rest, "statements", dict(query, select="id,actor,topic,stage,published_at,role,event_id"))
    except RuntimeError:  # DB 변경 30번 전: event_id 칸이 아직 없어요
        rows = select_all(rest, "statements", dict(query, select="id,actor,topic,stage,published_at,role"))
    pairs = select_all(rest, "statement_sectors", {"select": "statement_id,sector_id,direction"}, key="statement_id,sector_id")
    sectors: Dict[int, Dict[str, str]] = {}
    for p in pairs:
        sectors.setdefault(p["statement_id"], {})[p["sector_id"]] = p["direction"]
    return [Stmt(r["id"], r["actor"], r["topic"], r["stage"],
                 dt.datetime.fromisoformat(str(r["published_at"]).replace("Z", "+00:00")), r["role"],
                 sectors.get(r["id"], {}), r.get("event_id")) for r in rows]


def load_semantic(rest: Rest) -> Dict[Tuple[int, str], List[int]]:
    """의미로 찾은 결과: 찾아 본 기록이 있는 (발언, 섹터)마다 확인까지 받은 과거 발언 id(순위 순서).
    DB 변경 30번 전이라 표가 없으면 빈 것을 돌려줘요(유형 라벨 방식으로 가요)."""
    try:
        runs = select_all(rest, "statement_similar_runs", {"select": "statement_id,sector_id"}, key="statement_id,sector_id")
        rows = select_all(rest, "statement_similar", {
            "select": "statement_id,sector_id,similar_id,rank_no", "verified": "is.true"},
            key="statement_id,sector_id,rank_no")
    except RuntimeError:
        return {}
    out: Dict[Tuple[int, str], List[int]] = {(r["statement_id"], r["sector_id"]): [] for r in runs}
    for r in rows:
        key = (r["statement_id"], r["sector_id"])
        if key in out:
            out[key].append(r["similar_id"])
    return out


def load_index(rest: Rest, code: str) -> Dict[dt.date, float]:
    rows = select_all(rest, "index_daily", {"select": "trade_date,close", "index_code": f"eq.{code}"}, key="trade_date")
    return {dt.date.fromisoformat(r["trade_date"]): float(r["close"]) for r in rows}


def load_prices(rest: Rest, stock_id: str) -> Prices:
    rows = select_all(rest, "prices_daily", {"select": "trade_date,close,volume", "stock_id": f"eq.{stock_id}"}, key="trade_date")
    return Prices({dt.date.fromisoformat(r["trade_date"]): float(r["close"]) for r in rows},
                  {dt.date.fromisoformat(r["trade_date"]): int(r["volume"]) for r in rows if r.get("volume") is not None})


def domestic_by_sector() -> Dict[str, List[dict]]:
    from report.kiwoom.load_daily import read_stocks
    out: Dict[str, List[dict]] = {}
    for s in read_stocks():
        if s["market"] == "국내":
            out.setdefault(s["sector_id"], []).append(s)
    return out


# ── 실행 ─────────────────────────────────────────────────────────

class Engine:
    """반응을 기억해 두고(같은 종목·기준일·섹터는 한 번만), 가격은 종목마다 한 번만 읽어요."""

    def __init__(self, rest: Rest, statements: Sequence[Stmt], cal: Calendar, index: Dict[str, Dict[dt.date, float]],
                 semantic: Optional[Semantic] = None):
        self.rest, self.statements, self.cal, self.index = rest, statements, cal, index
        self.semantic = semantic  # 의미로 찾은 결과(없으면 유형 라벨 방식)
        self._prices: Dict[str, Prices] = {}
        self._skip: Dict[str, set] = {}
        self._memo: Dict[Tuple[str, dt.date, str], Reaction] = {}

    def prices(self, stock_id: str) -> Prices:
        if stock_id not in self._prices:
            self._prices[stock_id] = load_prices(self.rest, stock_id)
        return self._prices[stock_id]

    def skip(self, sector_id: str) -> set:
        if sector_id not in self._skip:
            self._skip[sector_id] = sector_skip_dates(self.statements, sector_id, self.cal)
        return self._skip[sector_id]

    def reaction(self, stock: dict, base_date: dt.date, sector_id: str) -> Reaction:
        key = (stock["id"], base_date, sector_id)
        if key not in self._memo:
            idx = self.index[KR_INDEX.get(stock["kiwoom_market"], "KOSPI")]
            self._memo[key] = react(self.prices(stock["id"]), idx, self.cal, base_date, self.skip(sector_id))
        return self._memo[key]


def run_reactions(engine: Engine, stocks_by_sector: Mapping[str, Sequence[dict]]) -> Counter:
    rows, tally = [], Counter()
    for s in engine.statements:
        day = engine.cal.base_date(s.published_at)
        for sid in s.sectors:
            for stock in stocks_by_sector.get(sid, []):
                r = engine.reaction(stock, day, sid)
                tally[r.verdict] += 1
                rows.append({"statement_id": s.id, "stock_id": stock["id"], "base_date": day.isoformat(),
                             "car2": r.car2, "sigma": r.sigma, "est_days": r.est_days, "verdict": r.verdict})
    if rows:
        engine.rest.upsert("reactions", rows, on_conflict="statement_id,stock_id")
    return tally


def run_nest(engine: Engine, nest_id: int, stocks_by_sector: Mapping[str, Sequence[dict]]) -> List[str]:
    nest = engine.rest.select("nests", {"select": "id,statement_id", "id": f"eq.{nest_id}"})
    if not nest:
        raise SystemExit(f"둥지 {nest_id}가 없어요")
    target = next((s for s in engine.statements if s.id == nest[0]["statement_id"]), None)
    if target is None or not target.sectors:
        raise SystemExit("그 둥지의 발언이 분류되지 않았거나 섹터가 0개예요(둥지를 열지 않는 발언)")
    bd = lambda s: engine.cal.base_date(s.published_at)  # noqa: E731
    matches = [match_for(target, sid, engine.statements, bd, engine.semantic) for sid in target.sectors]
    sectors, similar, signals = nest_rows(nest_id, matches, stocks_by_sector, engine.reaction, bd)
    engine.rest.upsert("nest_sectors", sectors, on_conflict="nest_id,sector_id")
    engine.rest.delete("nest_similar", {"nest_id": f"eq.{nest_id}"})
    if similar:
        engine.rest.upsert("nest_similar", similar, on_conflict="nest_id,sector_id,statement_id")
    if signals:
        engine.rest.upsert("nest_signals", signals, on_conflict="nest_id,stock_id")
    lines = [f"둥지 {nest_id}: 섹터 {len(sectors)}개"]
    for m in matches:
        lv = "근거 부족" if m.level is None else f"{m.level}단계({LEVEL_NAMES[m.level]}) 기준일 {m.days}개"
        lines.append(f"  {m.sector_id}: {lv}")
    enough = sum(1 for x in signals if x["cases"] >= MIN_CASES)
    lines.append(f"  종목 신호 {len(signals)}줄 · 사례 {MIN_CASES}건 이상 {enough}줄")
    return lines


def prepare(rest: Rest) -> Tuple[List[Stmt], Dict[str, Dict[dt.date, float]], Calendar]:
    """DB에서 분류된 발언과 지수 일봉을 읽고 거래일 달력을 만들어요(build와 하루 업데이트가 같이 써요).

    Returns:
        (분류된 발언, {'KOSPI': {날짜: 종가}, 'KOSDAQ': …}, 달력). 달력은 오늘부터 14일 뒤까지 평일로 어림해 이어 붙여요.
    """
    statements = load_statements(rest)
    index = {code: load_index(rest, code) for code in ("KOSPI", "KOSDAQ")}
    today = dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).date()
    cal = Calendar.build(index["KOSPI"], today + dt.timedelta(days=14))
    print(f"분류된 발언 {len(statements)}건 · 지수 일봉 KOSPI {len(index['KOSPI'])}일, KOSDAQ {len(index['KOSDAQ'])}일")
    return statements, index, cal


def main(argv: Optional[List[str]] = None) -> int:
    p = argparse.ArgumentParser(description="둥지 리포트 만들기")
    mode = p.add_mutually_exclusive_group(required=True)
    mode.add_argument("--coverage", action="store_true", help="근거 수 점검(DB에 안 써요)")
    mode.add_argument("--reactions", action="store_true", help="과거 반응 계산 → reactions")
    mode.add_argument("--nest", type=int, metavar="둥지_ID", help="둥지 하나 채우기")
    mode.add_argument("--candidates", action="store_true", help="둥지를 열 만한 발언 목록(DB에 안 써요)")
    mode.add_argument("--open", type=int, metavar="발언_ID", help="발언으로 둥지를 열고(24시간) 바로 채우기")
    p.add_argument("--limit", type=int, default=20, help="--candidates에서 보여 줄 수")
    p.add_argument("--role", choices=["base", "replay"], default="replay", help="--coverage에서 볼 발언")
    args = p.parse_args(argv)

    load_root_env()
    rest = Rest.from_env()
    statements, index, cal = prepare(rest)

    semantic = load_semantic(rest)
    print(f"의미로 찾아 본 발언·섹터 짝 {len(semantic)}개" + ("" if semantic else " (없으면 유형 라벨 방식으로 찾아요)"))
    if args.coverage:
        for line in coverage(statements, cal, args.role, semantic):
            print(line)
        return 0
    if not index["KOSPI"] or not index["KOSDAQ"]:
        raise SystemExit("지수 일봉이 없어요. 먼저 키움 지수 받기(report/CLAUDE.md '키움 주가 받기')를 해요.")
    engine = Engine(rest, statements, cal, index, semantic)
    stocks = domestic_by_sector()
    if args.reactions:
        tally = run_reactions(engine, stocks)
        print("반응 " + ", ".join(f"{k} {v}" for k, v in tally.most_common()))
        return 0
    if args.candidates:
        opened = {r["statement_id"] for r in rest.select("nests", {"select": "statement_id"})}
        rows = candidates(statements, cal, stocks, engine.reaction, args.role, semantic)
        print(f"{args.role} 발언 {len(rows)}건 중 근거 있는 섹터가 있는 것 {sum(1 for r in rows if r['sectors_found'])}건. 위에서 {args.limit}건:")
        print("  발언 번호 · 게시일(한국) · 인물 · 근거 있는 섹터/전체 · 찾은 단계 · 사례 5건 이상 종목 수")
        for r in rows[: args.limit]:
            day = r["published_at"].astimezone(dt.timezone(dt.timedelta(hours=9))).date()
            mark = " (이미 둥지 있음)" if r["statement_id"] in opened else ""
            print(f"  {r['statement_id']} · {day} · {r['actor']} · {r['sectors_found']}/{r['sectors']} · "
                  f"{','.join(map(str, r['levels'])) or '-'} · {r['stocks_enough']}{mark}")
        return 0
    nest_id = args.nest
    if args.open is not None:
        target = next((s for s in statements if s.id == args.open), None)
        if target is None or not target.sectors:
            raise SystemExit("그 발언이 분류되지 않았거나 섹터가 0개예요(둥지를 열지 않는 발언)")
        answer = rest.rpc("open_nest", {"p_statement_id": args.open, "p_hours": 24})
        if not isinstance(answer, dict) or not answer.get("nest_id"):
            raise SystemExit(f"둥지를 열지 못했어요: {answer}")
        nest_id = answer["nest_id"]
        print(f"둥지 {nest_id}번" + ("을 열었어요" if answer.get("ok") else "이 이미 있어요. 다시 채워요"))
    for line in run_nest(engine, nest_id, stocks):
        print(line)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
