"""지난 발언으로 닫힌 둥지 만들기: 08 둥지 보관함에 2026년 1월부터 어제까지의 둥지를 채워요(12/9 석이 요청).

무엇을:
    정해 둔 기간(기본 2026-01-01부터 게시한 지 24시간이 지난 발언까지, 한국시간)에 정부 계정이 올린 발언(기본 출처 X · 트루스소셜) 가운데
    분류됐고 섹터가 있는 발언마다, '그때 열렸다 24시간 뒤 닫힌' 둥지를 만들고 리포트를 채워요.
    - 연 시각 = 게시 시각, 닫힌 시각 = 게시 + 24시간(DB 함수 open_past_nest, DB 변경 33번). 지금 열리지 않아요.
    - 리포트는 지금 둥지와 같은 규칙(report/build.py의 run_nest): 그 발언보다 앞선 기준일의 근거용 발언만 써요.
    - 10월부터의 발언(role=replay)도 만들어요. replay는 근거로 쓰지 않을 뿐(백테스트 점검용), 둥지는 똑같이 있어야 해요(12/9 석이).
    - 게시한 지 24시간이 안 지난 발언은 만들지 않아요. 그건 report.watch가 지금 열린 둥지로 열어요.
    - 시연에서 다시 흘려 보낼 발언에 닫힌 둥지가 이미 있으면, 운영자 화면 '다시 열기'(reopen_nest)로 열어요.

watch와 같은 거르기:
    1. 같은 사건(report/same_event.py): 최근 48시간 안에 만든 둥지와 같은 발표 · 사건이면 만들지 않아요.
       그 발언이 올라온 때 앞 둥지가 아직 열려 있었으면(24시간 안) 막고, 닫혀 있었으면 단계가 올라갔을 때만 만들어요.
    2. 종목 0개: 근거 있는 섹터가 없어 종목 줄이 하나도 안 나오면 만들지 않아요.

돌리기(석이, DB 변경 33번 적용 뒤):
    uv run python -m report.past_nests --dry-run           몇 개를 만들지 번호 · 건수만(DB에 안 써요, Claude도 안 불러요)
    uv run python -m report.past_nests --limit 5           앞에서 5개만 만들어 화면 확인
    uv run python -m report.past_nests                     나머지 모두(이미 둥지가 있는 발언은 건너뛰어요)
    uv run python -m report.thumbnail                      원 안 그림(Claude API, 둥지마다 한 번)
옵션: --from 2026-01-01 --to 2026-09-30(빼면 24시간 전까지) --sources x,truth --no-ask(같은 사건을 글자로만 견줌)

- 화면에는 건수와 발언 · 둥지 번호만 찍어요. 원문은 찍지 않아요.
- 키: 맨 위 .env(SUPABASE_SECRET_KEY, 같은 사건 확인에 ANTHROPIC_API_KEY). 키움은 부르지 않아요.
- 시험: report/tests/test_past_nests.py(지어낸 발언 · 가짜 DB).
"""
from __future__ import annotations

import argparse
import datetime as dt
import sys
from dataclasses import replace
from typing import Callable, Dict, Iterable, List, Mapping, Optional, Sequence, Tuple

from report.common import Rest, load_root_env
from report.same_event import Ask, Post, decide, peers_from_nests, post_from_row

KST = dt.timezone(dt.timedelta(hours=9))
OPEN_HOURS = 24
DEFAULT_FROM = dt.date(2026, 1, 1)
DEFAULT_SOURCES = ("x", "truth")

# 종목 줄 수를 세는 함수(시험에서는 가짜): 발언 번호 → 그 발언으로 둥지를 열면 생길 종목 줄 수
CountRows = Callable[[int], int]
# 둥지를 만들고 채우는 함수: 발언 번호 → 둥지 번호(못 만들면 None)
Make = Callable[[int], Optional[int]]


def kst_range(start: dt.date, end: dt.date) -> Tuple[dt.datetime, dt.datetime]:
    """한국시간 start 0시 ~ end 다음 날 0시(끝은 빼요)."""
    lo = dt.datetime.combine(start, dt.time(0), tzinfo=KST)
    hi = dt.datetime.combine(end + dt.timedelta(days=1), dt.time(0), tzinfo=KST)
    return lo, hi


def clip_end(lo: dt.datetime, hi: dt.datetime, now: dt.datetime) -> Optional[dt.datetime]:
    """끝을 '지금부터 24시간 전'으로 잘라요. 그보다 늦게 올라온 발언은 지금 둥지(report.watch)가 열어요.
    잘라서 남는 기간이 없으면 None."""
    cut = min(hi, now - dt.timedelta(hours=OPEN_HOURS))
    return cut if cut > lo else None


def period(start: dt.date, end: Optional[dt.date], now: dt.datetime) -> Optional[Tuple[dt.datetime, dt.datetime]]:
    """만들 기간(시각). end를 빼면 오늘(한국시간)까지로 잡고, 끝은 늘 '지금부터 24시간 전'으로 잘라요(clip_end).
    잘라서 남는 기간이 없으면 None."""
    lo, hi = kst_range(start, end or now.astimezone(KST).date())
    cut = clip_end(lo, hi, now)
    return None if cut is None else (lo, cut)


def targets(rows: Iterable[dict], has_nest: Iterable[int]) -> List[Post]:
    """둥지를 만들 후보: 분류됨 · 섹터 1개 이상 · 둥지 없음. 먼저 올라온 것부터."""
    skip = set(has_nest)
    out = []
    for r in rows:
        if r["id"] in skip or not r.get("topic") or not r.get("statement_sectors"):
            continue
        post = post_from_row(r)
        if post:
            out.append(post)
    return sorted(out, key=lambda p: (p.published_at, p.id))


def as_of(peers: Sequence[Post], when: dt.datetime, hours: float = OPEN_HOURS) -> List[Post]:
    """그 발언이 올라온 때를 기준으로 앞 둥지가 열려 있었는지 다시 매겨요(앞 둥지가 게시 + 24시간 안이면 열림)."""
    return [replace(p, is_open=p.published_at <= when < p.published_at + dt.timedelta(hours=hours))
            for p in peers if p.published_at <= when]


def run(cands: Sequence[Post], peers: List[Post], count_rows: CountRows, make: Optional[Make],
        ask: Optional[Ask], limit: Optional[int] = None, log: Callable[[str], None] = print) -> Dict[str, List[int]]:
    """후보마다 거르고(같은 사건 · 종목 0개) 둥지를 만들어요.

    Args:
        cands: 후보(먼저 올라온 것부터).
        peers: 이미 있는 둥지의 발언(같은 사건 견주기). 만든 둥지도 여기에 더해요.
        count_rows: 발언 번호 → 종목 줄 수.
        make: 발언 번호 → 둥지 번호. None이면 만들지 않아요(--dry-run).
        ask: 같은 사건인지 묻는 함수(None이면 글자로만).
        limit: 만들 둥지 수 한도.
        log: 찍는 곳.
    Returns:
        {"made": 만든(또는 --dry-run에서 만들) 발언 번호, "same": 같은 사건, "thin": 종목 0개,
         "wait": 같은 사건인지 묻지 못함, "failed": 만들지 못함}
    """
    got: Dict[str, List[int]] = {"made": [], "same": [], "thin": [], "wait": [], "failed": []}
    for cand in cands:
        if limit is not None and len(got["made"]) >= limit:
            break
        verdict, peer = decide(cand, as_of(peers, cand.published_at), ask)
        if verdict != "open":
            got[verdict].append(cand.id)
            if verdict == "same":
                log(f"  발언 {cand.id}번: 발언 {peer.id}번과 같은 사건이라 만들지 않아요")
            continue
        if count_rows(cand.id) == 0:
            got["thin"].append(cand.id)
            continue
        if make is None:
            got["made"].append(cand.id)
            peers.append(replace(cand, nest_id=-1))
            continue
        nest_id = make(cand.id)
        if nest_id is None:
            got["failed"].append(cand.id)
            log(f"  발언 {cand.id}번: 둥지를 만들지 못했어요")
            continue
        got["made"].append(cand.id)
        peers.append(replace(cand, nest_id=nest_id))
        log(f"  발언 {cand.id}번 → 둥지 {nest_id}번")
    return got


# ── DB ────────────────────────────────────────────────────────────

STMT_SELECT = "id,source,topic,speaker,actor,stage,published_at,title,one_line,original_text,statement_sectors(sector_id)"


def load_rows(rest: Rest, lo: dt.datetime, hi: dt.datetime, sources: Sequence[str]) -> List[dict]:
    from report.build import select_all
    return select_all(rest, "statements", {
        "select": STMT_SELECT,
        "published_at": f"gte.{lo.isoformat()}",
        "and": f"(published_at.lt.{hi.isoformat()})",
        "source": f"in.({','.join(sources)})",
        "topic": "not.is.null",
    })


def load_peers(rest: Rest, lo: dt.datetime, hi: dt.datetime) -> List[Post]:
    """기간 앞뒤 48시간 안에 연 둥지(이미 만든 것)의 발언."""
    rows = rest.select("nests", {
        "select": "id,closed_at,closes_at,statements!nests_statement_id_fkey(" + STMT_SELECT.split(",", 1)[1] + ",id)",
        "opened_at": f"gte.{(lo - dt.timedelta(hours=48)).isoformat()}",
        "and": f"(opened_at.lt.{(hi + dt.timedelta(hours=48)).isoformat()})",
    })
    return peers_from_nests(rows, dt.datetime.now(dt.timezone.utc))


def main(argv: Optional[List[str]] = None) -> int:
    p = argparse.ArgumentParser(description="지난 발언으로 닫힌 둥지 만들기(08 둥지 보관함)")
    p.add_argument("--from", dest="start", type=dt.date.fromisoformat, default=DEFAULT_FROM)
    p.add_argument("--to", dest="end", type=dt.date.fromisoformat, default=None, help="빼면 게시한 지 24시간이 지난 발언까지")
    p.add_argument("--sources", default=",".join(DEFAULT_SOURCES), help="statements.source(쉼표로)")
    p.add_argument("--limit", type=int, default=None, help="만들 둥지 수 한도")
    p.add_argument("--dry-run", action="store_true", help="번호 · 건수만(DB에 안 써요, Claude도 안 불러요)")
    p.add_argument("--no-ask", action="store_true", help="같은 사건을 글자로만 견줘요(Claude 안 부름)")
    args = p.parse_args(argv)

    now = dt.datetime.now(dt.timezone.utc)
    # 12/9: --to를 빼면 게시한 지 24시간이 지난 발언까지예요(10월부터의 replay 발언도 닫힌 둥지로).
    # 12/10: 날짜 단위로 막던 것을 시각 단위로 바꿨어요(끝 날의 앞부분은 이미 24시간이 지났을 수 있어요).
    span = period(args.start, args.end, now)
    if span is None:
        sys.exit("끝 날이 너무 가까워요: 게시한 지 24시간이 안 지난 발언은 지금 둥지(report.watch)로 열어요.")
    lo, hi = span
    if args.end is not None and hi < kst_range(args.start, args.end)[1]:
        print(f"끝을 {hi.astimezone(KST):%m-%d %H:%M}(한국시간, 지금부터 24시간 전)으로 잘라요. 그 뒤 발언은 지금 둥지로 열어요.")
    sources = [s.strip() for s in args.sources.split(",") if s.strip()]

    load_root_env()
    from report.build import Engine, prepare, run_nest, stock_rows_for, stocks_by_sector
    rest = Rest.from_env()
    statements, index, cal = prepare(rest)
    if not index["KOSPI"] or not index["KOSDAQ"]:
        sys.exit("지수 일봉이 없어요. 먼저 키움 지수 받기(report/CLAUDE.md '키움 주가 받기')를 해요.")
    engine = Engine(rest, statements, cal, index)
    stocks = stocks_by_sector()
    by_id = {s.id: s for s in statements}

    rows = load_rows(rest, lo, hi, sources)
    has_nest = {r["statement_id"] for r in rest.select("nests", {"select": "statement_id"})}
    cands = targets(rows, has_nest)
    peers = load_peers(rest, lo, hi)
    print(f"{lo.astimezone(KST):%Y-%m-%d %H:%M} ~ {hi.astimezone(KST):%Y-%m-%d %H:%M} (한국시간) · 출처 {','.join(sources)} · 분류된 발언 {len(rows)}건 · 후보(섹터 있음 · 둥지 없음) {len(cands)}건")

    def count_rows(sid: int) -> int:
        target = by_id.get(sid)
        return stock_rows_for(engine, target, stocks) if target and target.sectors else 0

    def make(sid: int) -> Optional[int]:
        answer = rest.rpc("open_past_nest", {"p_statement_id": sid, "p_hours": OPEN_HOURS})
        if not isinstance(answer, dict) or not answer.get("nest_id"):
            print(f"  발언 {sid}번: {answer.get('code') if isinstance(answer, dict) else answer}")
            return None
        for line in run_nest(engine, answer["nest_id"], stocks)[-1:]:
            print(f"  {line.strip()}")
        return answer["nest_id"]

    ask = None
    if not args.dry_run and not args.no_ask:
        try:
            import anthropic
        except ImportError:
            sys.exit("anthropic 패키지가 없어요: 저장소 맨 위에서 uv sync")
        from report.same_event import claude_ask
        ask = claude_ask(anthropic.Anthropic())

    got = run(cands, peers, count_rows, None if args.dry_run else make, ask, args.limit)
    verb = "만들 둥지" if args.dry_run else "만든 둥지"
    print(f"{verb} {len(got['made'])}개 · 같은 사건 {len(got['same'])} · 종목 0개 {len(got['thin'])} · "
          f"묻지 못함 {len(got['wait'])} · 실패 {len(got['failed'])}")
    if args.dry_run:
        print("  (--dry-run은 같은 사건을 글자로만 견줘요. 실제로는 Claude 확인으로 조금 더 줄 수 있어요)")
    elif got["made"]:
        print("다음: uv run python -m report.thumbnail (원 안 그림)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
