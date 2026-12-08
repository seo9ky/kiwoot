"""발언 정리: 같은 일을 다룬 발언을 하나의 이벤트로 묶어요 (기획서 04 전처리 1 '발언 정리').

    uv run python -m report.events --dry-run   묶음 수만 보기(DB에 안 써요)
    uv run python -m report.events             statements.event_id에 쓰기

무엇을 한 이벤트로 보나 (같은 쪽(actor)이 72시간 안에 낸 것끼리만 봐요. 값은 가안)
    1. 글이 거의 같음: X와 트루스소셜에 같이 올린 글, 고쳐 다시 올린 글. 주소를 뺀 글이 90% 이상 같아요.
    2. 같은 정책을 다룬 글: 분류가 끝난 발언끼리 주제가 같고, 섹터·방향이 모두 같고, 제목이 절반 이상 같아요.
       (정책 자료 여러 건, 게시물과 그 정책 자료)
묶음의 대표는 가장 먼저 나온 발언이에요. 고리(가-나, 나-다)는 한 묶음으로 모아요.

어디에 쓰나
    - 비슷한 과거 발언 찾기: 대표만 과거 사례로 세요. 같은 일을 여러 번 세지 않아요.
    - 둥지 후보: 대표가 아닌 발언으로는 둥지를 따로 열지 않아요.
    - 주가 반응(reactions)은 발언마다 그대로 계산해요. 묶음은 '세는 법'만 바꿔요.

DB: 둘 이상 묶인 발언에만 event_id(대표 id)를 써요. 혼자인 발언은 비워 둬요.
시각: DB의 published_at은 시간대가 붙은 값(timestamptz)이에요. 넣을 때 출처마다의 시각을 한 기준으로 맞추고
      (report/collect/), 화면과 기준일 계산은 한국시간으로 바꿔 써요(report/reaction.py base_date_for).
언어 모델은 쓰지 않아요. 화면에는 건수와 번호만 찍어요.
"""
from __future__ import annotations

import argparse
import datetime as dt
import difflib
from collections import Counter
from dataclasses import dataclass
from typing import Dict, List, Optional, Sequence, Tuple

from report.common import Rest, load_root_env

WINDOW = dt.timedelta(hours=72)
TEXT_RATIO = 0.9    # 글이 거의 같음(classify.py의 SAME_RATIO와 같은 값)
TITLE_RATIO = 0.5   # 같은 정책: 제목이 이만큼 같음(가안)
TEXT_HEAD = 2000    # 긴 정책 자료는 앞부분만 견줘요(전체를 견주면 너무 느려요)


@dataclass(frozen=True)
class Item:
    id: int
    actor: str
    published_at: dt.datetime
    text: str                                   # 주소를 빼고 공백을 정리한 글
    title: str = ""
    topic: Optional[str] = None                 # 비어 있으면 아직 분류 안 됨
    sectors: Tuple[Tuple[str, str], ...] = ()   # (섹터, 방향), 정렬된 것


def _ratio_at_least(a: str, b: str, floor: float) -> bool:
    if not a or not b:
        return False
    m = difflib.SequenceMatcher(None, a, b, autojunk=False)
    return m.real_quick_ratio() >= floor and m.quick_ratio() >= floor and m.ratio() >= floor


def same_event(a: Item, b: Item) -> Optional[str]:
    """두 발언이 같은 이벤트면 까닭('text' · 'labels'), 아니면 None.

    Args:
        a, b: 같은 쪽이 72시간 안에 낸 발언인지는 부르는 쪽(group_events)이 봐요.

    Returns:
        'text'(글이 거의 같음) · 'labels'(같은 정책) · None.
    """
    if a.actor != b.actor:
        return None
    if _ratio_at_least(a.text[:TEXT_HEAD], b.text[:TEXT_HEAD], TEXT_RATIO):
        return "text"
    if (a.topic and a.topic == b.topic and a.sectors and a.sectors == b.sectors
            and _ratio_at_least(a.title, b.title, TITLE_RATIO)):
        return "labels"
    return None


def group_events(items: Sequence[Item]) -> Tuple[Dict[int, int], Counter]:
    """발언 → 대표 발언.

    Args:
        items: 발언들(순서는 상관없어요).

    Returns:
        ({발언 id: 대표 id}, 까닭별 묶인 건수). 혼자인 발언은 자기 id가 대표예요.
    """
    ordered = sorted(items, key=lambda x: (x.published_at, x.id))
    leader: Dict[int, int] = {}
    why: Counter = Counter()
    recent: Dict[str, List[Item]] = {}  # 쪽마다, 72시간 안의 앞선 발언
    for it in ordered:
        window = [p for p in recent.get(it.actor, []) if it.published_at - p.published_at <= WINDOW]
        head = it.id
        for prev in reversed(window):
            reason = same_event(prev, it)
            if reason:
                head = leader[prev.id]
                why[reason] += 1
                break
        leader[it.id] = head
        window.append(it)
        recent[it.actor] = window
    return leader, why


def event_ids(leader: Dict[int, int]) -> Dict[int, Optional[int]]:
    """DB에 쓸 값: 둘 이상 묶인 발언은 대표 id, 혼자면 None."""
    size = Counter(leader.values())
    return {sid: (head if size[head] > 1 else None) for sid, head in leader.items()}


# ── DB ───────────────────────────────────────────────────────────

def _norm(text: str) -> str:
    from report.classify import normalize  # 주소 빼기·공백 정리는 한 곳에서
    return normalize(text)


def load_items(rest: Rest) -> Tuple[List[Item], Dict[int, Optional[int]]]:
    """발언과 지금 DB의 event_id. 계정이 빈 발언('시연용')은 빼요."""
    from report.build import select_all

    rows = select_all(rest, "statements", {
        "select": "id,actor,published_at,original_text,title,topic,event_id", "actor": "not.is.null"})
    pairs = select_all(rest, "statement_sectors", {"select": "statement_id,sector_id,direction"},
                       key="statement_id,sector_id")
    sectors: Dict[int, List[Tuple[str, str]]] = {}
    for p in pairs:
        sectors.setdefault(p["statement_id"], []).append((p["sector_id"], p["direction"]))
    items = [Item(r["id"], r["actor"],
                  dt.datetime.fromisoformat(str(r["published_at"]).replace("Z", "+00:00")),
                  _norm(r["original_text"])[:TEXT_HEAD], r.get("title") or "", r.get("topic"),
                  tuple(sorted(sectors.get(r["id"], [])))) for r in rows]
    return items, {r["id"]: r.get("event_id") for r in rows}


def save(rest: Rest, new: Dict[int, Optional[int]], old: Dict[int, Optional[int]]) -> int:
    """바뀐 발언만 고쳐요. 같은 값끼리 모아 한 번에 보내요. 고친 발언 수를 돌려줘요."""
    by_value: Dict[Optional[int], List[int]] = {}
    for sid, head in new.items():
        if old.get(sid) != head:
            by_value.setdefault(head, []).append(sid)
    changed = 0
    for head, ids in by_value.items():
        for i in range(0, len(ids), 200):
            part = ids[i:i + 200]
            rest.update("statements", {"id": f"in.({','.join(map(str, part))})"}, {"event_id": head})
            changed += len(part)
    return changed


def main(argv: Optional[List[str]] = None) -> int:
    p = argparse.ArgumentParser(description="발언 정리: 같은 일을 다룬 발언 묶기")
    p.add_argument("--dry-run", action="store_true", help="DB에 쓰지 않고 건수만")
    args = p.parse_args(argv)

    load_root_env()
    rest = Rest.from_env()
    items, old = load_items(rest)
    leader, why = group_events(items)
    new = event_ids(leader)
    groups = Counter(h for h in new.values() if h is not None)
    print(f"발언 {len(items)}건 → 둘 이상 묶인 이벤트 {len(groups)}개(발언 {sum(groups.values())}건)")
    print(f"  묶인 까닭: 글이 거의 같음 {why['text']}건 · 같은 정책 {why['labels']}건")
    if groups:
        print(f"  가장 큰 묶음 {max(groups.values())}건")
    diff = sum(1 for sid, head in new.items() if old.get(sid) != head)
    print(f"  DB와 다른 발언 {diff}건")
    if args.dry_run:
        print("DB에 쓰지 않았어요(--dry-run)")
        return 0
    print(f"DB에 썼어요: {save(rest, new, old)}건")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
