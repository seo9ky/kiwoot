"""새 발언 → 분류 → 둥지 열기를 저절로 돌려요(12/8 석이가 정함: 섹터가 나오면 사람 확인 없이 바로 열린 둥지).

한 바퀴(기본 120초마다):
    1. 수집: X(x_live --once)는 매 바퀴, 정책브리핑 보도자료 · 백악관(발표 RSS) · 트루스소셜은 SLOW_EVERY(30분)마다. GovInfo 백악관 문서는 12/10 저녁에 뺐어요.
       정책브리핑 정책뉴스(policy_kr, 편집진 기사)는 12/10 석이가 둥지 기준에서 뺐어요(뉴스는 발언 · 정책이 아님). 부르지 않아요.
       수집기마다 따로 돌려서 하나가 실패해도(키 없음 · 한도) 다음 단계는 돌아요.
    2. 분류: 최근 WINDOW_HOURS 안에 가져왔는데 아직 분류 안 된 발언만 `report.classify --redo <번호>`로 보내요.
       예전에 쌓인 미분류 발언은 건드리지 않아요(분류 비용이 늘지 않게).
    3. 둥지 열기: 분류가 끝났고 섹터가 1개 이상이며 게시한 지 OPEN_MAX_AGE_HOURS 안이고 아직 둥지가 없는
       발언마다 `report.build --open <번호>`(24시간 열고 바로 채움). 섹터 0개면 열지 않아요(12/6 확정).
       - 같은 사건 거르기(12/9, report/same_event.py): 최근 48시간 안에 연 둥지와 같은 발표 · 사건이면 열지 않아요.
       - 종목 0개면 열지 않아요(12/9): 근거 있는 섹터가 없어 종목 줄이 하나도 안 나오면 build가 열지 않고 끝 코드 3을 돌려줘요.
       - 두 판단은 이 프로그램이 켜져 있는 동안 기억해서(memo) 같은 발언을 바퀴마다 다시 묻지 않아요.
    4. 원 안 그림: 그림이 빈 둥지만 `report.thumbnail`. 둥지 열기는 그림을 기다리지 않아요.
    5. 과거 정책 요약 문장(12/10 밤): 문장이 빈 섹터만 `report.sector_note`. 둥지 열기는 이 문장을 기다리지 않아요.

- 화면에는 건수와 발언 · 둥지 번호만 찍어요. 원문은 찍지 않아요.
- 키는 맨 위 .env(각 명령이 스스로 읽어요). 실행은 석이 컴퓨터에서 석이가 켜요(키움은 부르지 않아요).
- 시험: report/tests/test_watch.py(지어낸 발언 줄 · 시각, 명령은 부르지 않아요).

돌리기(석이):
    uv run python -m report.watch --once --dry-run   한 바퀴: 무엇을 분류 · 열지 번호만 보여 줘요(수집 · 분류 · 열기 안 함)
    uv run python -m report.watch --once             한 바퀴 돌리기
    uv run python -m report.watch                    120초마다 계속(멈추기 Ctrl+C)

터미널을 닫아도 계속 돌리려면(기록은 report/data/cache/watch.log, 끄기는 kill <번호>):
    nohup caffeinate -i uv run python -u -m report.watch < /dev/null >> report/data/cache/watch.log 2>&1 &
"""
from __future__ import annotations

import argparse
import datetime as dt
import subprocess
import sys
import time
from dataclasses import replace
from typing import Callable, Dict, Iterable, List, Optional, Sequence, Set

from report.common import Rest, load_root_env
from report.same_event import PEER_HOURS, Ask, Post, decide, peers_from_nests, post_from_row

EVERY = 120  # 한 바퀴 간격(초)
MIN_EVERY = 60
SLOW_EVERY = 1800  # 정책브리핑 보도자료 · 백악관 · 트루스소셜(트루스소셜은 부를 때마다 크레딧, 30분 이상)
WINDOW_HOURS = 6  # 이 시간 안에 가져온 발언만 분류 · 열기 대상
OPEN_MAX_AGE_HOURS = 24  # 게시한 지 이보다 오래된 발언(지난 글 채우기 등)으로는 둥지를 열지 않아요
FAST = [["report.collect.x_live", "--once"]]
# 정책뉴스(report.collect.policy_kr)는 넣지 않아요(12/10 석이: 뉴스는 둥지를 여는 기준에서 뺌).
# GovInfo 백악관 문서(report.collect.govinfo)는 넣지 않아요(12/10 저녁 석이: 약 3주 늦게 올라와 지금 둥지에 맞지 않음.
# 백악관 새 글은 whitehouse가 모아요). 지난 둥지(report.past_nests)로 이미 만든 닫힌 둥지는 그대로예요.
SLOW = [["report.collect.press_kr"], ["report.collect.whitehouse"],
        ["report.collect.truth_social"]]

Run = Callable[[List[str]], int]
THIN = 3  # build --open의 끝 코드: 종목이 0개라 열지 않음


def parse_time(value: Optional[str]) -> Optional[dt.datetime]:
    if not value:
        return None
    return dt.datetime.fromisoformat(value.replace("Z", "+00:00"))


def is_news(row: dict) -> bool:
    """정책브리핑 정책뉴스(편집진 기사)인지: source='policy_kr'이고 source_ref가 숫자만(보도자료는 'press-…').

    12/10 석이가 뉴스를 둥지 기준에서 뺐어요. 이미 받아 둔 정책뉴스도 분류 · 둥지 열기를 하지 않아요
    (지운 둥지가 다음 바퀴에 다시 열리지 않게).
    """
    return row.get("source") == "policy_kr" and str(row.get("source_ref") or "").isdigit()


def to_classify(rows: Iterable[dict]) -> List[int]:
    """분류할 발언 번호: 아직 주제(topic)가 빈 것.

    Args:
        rows: statements 줄(id, topic, speaker).
    Returns:
        번호 목록(작은 것부터). 계정이 빈 '시연용' 발언은 빼요(classify와 같은 규칙).
    """
    return sorted(r["id"] for r in rows if not r.get("topic") and r.get("speaker") and not is_news(r))


def to_open(rows: Iterable[dict], opened: Set[int], now: dt.datetime,
            max_age_hours: float = OPEN_MAX_AGE_HOURS) -> List[int]:
    """둥지를 열 발언 번호: 분류됨 · 섹터 1개 이상 · 게시한 지 max_age_hours 안 · 둥지 없음 · 정책뉴스 아님.

    Args:
        rows: statements 줄(id, topic, published_at, statement_sectors=[{sector_id}]).
        opened: 이미 둥지가 있는 발언 번호.
        now: 지금(UTC, 시간대 있음).
        max_age_hours: 이보다 오래된 게시물은 열지 않아요.
    Returns:
        번호 목록(먼저 게시한 것부터). 먼저 올라온 발언이 먼저 열려 스토리 줄 순서가 게시 순서와 같아요.
    """
    picked = []
    for r in rows:
        if r["id"] in opened or not r.get("topic") or not r.get("statement_sectors") or is_news(r):
            continue
        published = parse_time(r.get("published_at"))
        if published is None or now - published > dt.timedelta(hours=max_age_hours):
            continue
        picked.append((published, r["id"]))
    return [sid for _, sid in sorted(picked)]


def recent_rows(rest: Rest, now: dt.datetime, window_hours: float = WINDOW_HOURS) -> List[dict]:
    since = (now - dt.timedelta(hours=window_hours)).isoformat()
    return rest.select("statements", {
        "select": "id,source,source_ref,topic,speaker,actor,stage,published_at,title,one_line,original_text,statement_sectors(sector_id)",
        "collected_at": f"gte.{since}",
        "order": "id",
    })


def opened_ids(rest: Rest, ids: Sequence[int]) -> Set[int]:
    if not ids:
        return set()
    rows = rest.select("nests", {"select": "statement_id", "statement_id": f"in.({','.join(map(str, ids))})"})
    return {r["statement_id"] for r in rows}


def recent_peers(rest: Rest, now: dt.datetime, hours: float = PEER_HOURS) -> List[Post]:
    """같은 사건을 견줄 둥지: 최근 hours 안에 연 둥지(열린 것 · 닫힌 것)의 발언."""
    since = (now - dt.timedelta(hours=hours)).isoformat()
    rows = rest.select("nests", {
        "select": "id,closed_at,closes_at,statements!nests_statement_id_fkey("
                  "id,actor,stage,published_at,title,one_line,original_text,statement_sectors(sector_id))",
        "opened_at": f"gte.{since}",
    })
    return peers_from_nests(rows, now)


def module_run(args: List[str]) -> int:
    """`python -m <모듈> ...`을 이 파이썬으로 돌리고 끝 코드를 돌려줘요. 출력은 그대로 보여요.

    표준 입력은 비워서 넘겨요(12/9). watch를 켠 터미널이 닫히면 그 입력이 끊기고, 끊긴 입력을 물려받은
    자식 파이썬은 시작하자마자 'init_sys_streams ... Bad file descriptor'로 죽어요. 12/9 09:42부터
    수집이 바퀴마다 이렇게 실패했어요. 자식 명령(수집 · 분류 · 열기 · 그림)은 입력을 읽지 않아요.
    """
    return subprocess.run([sys.executable, "-m", *args], check=False, stdin=subprocess.DEVNULL).returncode


def one_round(rest: Rest, run: Run, now: dt.datetime, slow_due: bool, dry_run: bool,
              log: Callable[[str], None] = print, ask: Optional[Ask] = None,
              memo: Optional[Dict[int, str]] = None) -> Dict[str, List[int]]:
    """한 바퀴: 수집 → 분류 → 열기 → 그림.

    Args:
        rest: Supabase(비밀 키).
        run: 명령 하나를 돌리는 함수(시험에서는 가짜).
        now: 지금(UTC).
        slow_due: 이번 바퀴에 느린 수집기(정책브리핑 등)도 돌릴지.
        dry_run: True면 수집 · 분류 · 열기 · 그림을 하지 않고 번호만 알려 줘요.
        log: 찍는 곳.
        ask: 같은 사건인지 Claude에 묻는 함수(same_event.claude_ask). None이면 글자로만 견줘요.
        memo: {발언 번호: "same" | "thin"} 열지 않기로 한 발언. 바퀴마다 넘겨 다시 묻지 않게 해요.
    Returns:
        {"classify": 분류한 번호, "open": 연 번호, "failed": 열지 못한 번호, "same": 같은 사건이라 안 연 번호,
         "thin": 종목 0개라 안 연 번호}
    """
    # 1. 수집: 수집기마다 따로. 실패해도 다음 단계는 돌아요(이미 들어온 발언은 열어야 하니까).
    if not dry_run:
        for cmd in FAST + (SLOW if slow_due else []):
            if run(cmd) != 0:
                log(f"  수집 실패: {cmd[0]} (다음 바퀴에 다시 해요)")

    # 2. 분류: 최근에 가져온 미분류 발언만.
    todo = to_classify(recent_rows(rest, now))
    if todo:
        log(f"  분류할 발언 {len(todo)}건: {', '.join(map(str, todo))}")
        if not dry_run and run(["report.classify", "--redo", ",".join(map(str, todo))]) != 0:
            log("  분류 실패(다음 바퀴에 다시 해요)")

    # 3. 열기: 분류 결과를 다시 읽어서 섹터가 나온 발언만.
    memo = {} if memo is None else memo
    rows = recent_rows(rest, now)
    by_id = {r["id"]: r for r in rows}
    targets = [sid for sid in to_open(rows, opened_ids(rest, list(by_id)), now) if sid not in memo]
    peers = recent_peers(rest, now) if targets else []
    opened, failed, same, thin = [], [], [], []
    for sid in targets:
        # 3-1. 같은 사건 거르기: 최근 둥지와 이번 바퀴에 먼저 연 둥지에 견줘요.
        cand = post_from_row(by_id[sid])
        if cand is None:
            continue
        verdict, peer = decide(cand, peers, ask)
        if verdict == "same":
            memo[sid] = "same"
            same.append(sid)
            where = "이번 바퀴에 연 둥지" if peer.nest_id == -1 else f"둥지 {peer.nest_id}번"
            log(f"  발언 {sid}번은 {where}(발언 {peer.id}번)와 같은 사건이라 열지 않아요")
            continue
        if verdict == "wait":
            log(f"  발언 {sid}번: 같은 사건인지 묻지 못했어요(다음 바퀴에 다시 봐요)")
            continue
        if dry_run:
            log(f"  둥지를 열 발언 {sid}번(--dry-run이라 열지 않아요. 종목 0개인지는 열 때 봐요)")
            opened.append(sid)
            peers.append(replace(cand, nest_id=-1, is_open=True))
            continue
        # 3-2. 열기. 종목이 0개면 build가 열지 않고 THIN을 돌려줘요.
        code = run(["report.build", "--open", str(sid)])
        if code == 0:
            opened.append(sid)
            peers.append(replace(cand, nest_id=-1, is_open=True))  # 이번 바퀴 뒤 후보와도 견줘요
            log(f"  발언 {sid}번으로 둥지를 열었어요")
        elif code == THIN:
            memo[sid] = "thin"
            thin.append(sid)
            log(f"  발언 {sid}번은 근거 있는 종목이 없어 열지 않아요")
        else:
            failed.append(sid)
            log(f"  발언 {sid}번 둥지 열기 실패(다음 바퀴에 다시 해요)")

    # 4. 그림: 새로 연 둥지가 있을 때만. 실패해도 둥지는 그대로 열려 있어요(그림 없으면 회색 원).
    if opened and not dry_run and run(["report.thumbnail"]) != 0:
        log("  원 안 그림 실패(다음에 `uv run python -m report.thumbnail`)")
    # 5. 과거 정책 요약 문장: 그림과 같이 새로 연 둥지가 있을 때만, 빈 섹터만. 실패해도 화면은 틀만 보여요.
    if opened and not dry_run and run(["report.sector_note"]) != 0:
        log("  과거 정책 요약 문장 실패(다음에 `uv run python -m report.sector_note`)")
    return {"classify": todo, "open": opened, "failed": failed, "same": same, "thin": thin}


def main(argv: Optional[List[str]] = None) -> int:
    p = argparse.ArgumentParser(description="새 발언 → 분류 → 둥지 열기(저절로)")
    p.add_argument("--once", action="store_true", help="한 바퀴만")
    p.add_argument("--every", type=int, default=EVERY, help=f"바퀴 간격(초, {MIN_EVERY} 이상)")
    p.add_argument("--dry-run", action="store_true", help="번호만 보여 줘요(수집 · 분류 · 열기 · 그림 안 함)")
    args = p.parse_args(argv)

    load_root_env()
    rest = Rest.from_env()
    ask = None
    if not args.dry_run:
        # 같은 사건인지 Claude에 물어요. --dry-run은 돈이 들지 않게 글자로만 견줘요.
        try:
            import anthropic
        except ImportError:
            sys.exit("anthropic 패키지가 없어요: 저장소 맨 위에서 uv sync")
        from report.same_event import claude_ask
        ask = claude_ask(anthropic.Anthropic())
    memo: Dict[int, str] = {}
    interval = max(MIN_EVERY, args.every)
    last_slow = 0.0
    if not args.once:
        print(f"{interval}초마다 돌아요(느린 수집기는 {SLOW_EVERY // 60}분마다). 멈추려면 Ctrl+C.")
    while True:
        started = time.monotonic()
        slow_due = last_slow == 0.0 or started - last_slow >= SLOW_EVERY
        if slow_due:
            last_slow = started
        now = dt.datetime.now(dt.timezone.utc)
        print(f"[{now.astimezone(dt.timezone(dt.timedelta(hours=9))):%m/%d %H:%M:%S}] 한 바퀴")
        try:
            one_round(rest, module_run, now, slow_due, args.dry_run, ask=ask, memo=memo)
        except Exception as e:  # 한 바퀴가 실패해도 다음 바퀴는 돌아요(네트워크 끊김 등)
            print(f"  이번 바퀴 실패: {type(e).__name__}: {e}")
            if args.once:
                return 1
        if args.once:
            return 0
        time.sleep(max(0.0, interval - (time.monotonic() - started)))


if __name__ == "__main__":
    raise SystemExit(main())
