"""비슷한 과거 발언 찾기 (report/CLAUDE.md '비슷한 과거 발언 찾기 규칙').

둥지의 섹터마다 한 번, 아래 순서로 넓혀 가며 찾아요. 기준일 수가 5 이상이 되는 첫 단계에서 멈춰요.
    0: 섹터·주제·방향·단계·인물이 모두 같음
    1: 단계를 넓힘 (섹터·주제·방향·인물)
    2: 인물도 넓힘 (섹터·주제·방향)
    3: 주제도 넓힘 (섹터·방향)  ← 12/6 더함(migration 16). 섹터와 방향은 넓히지 않아요
어느 단계에서도 5건이 안 되면 그 섹터는 '근거 부족'(level None)이에요.

12/8부터 먼저 쓰는 방법은 '의미로 찾기'(report/semantic.py: 임베딩 → 문맥 유사도 → 언어 모델 확인, level 4)예요.
그 발언·섹터를 의미로 찾아 본 기록이 있으면 그 결과를 쓰고(semantic_match), 없을 때만 위의 유형 라벨 방식을 써요.

지키는 것
    - 과거 사례는 근거용 발언(role='base')만 써요. 10월 이후(replay)는 점검·시연용이라 섞지 않아요.
    - 과거 사례의 기준일은 대상 발언의 기준일보다 앞서야 해요. 같은 날이면 같은 이틀의 주가 움직임을
      보게 되어 답을 미리 보는 셈이라 빼요(자기 자신도 빠져요).
    - 건수는 기준일마다 한 건으로 세요(같은 이틀을 여러 번 세지 않게. 12/6 확정).
    - 같은 일을 다룬 발언 묶음(이벤트, report/events.py)은 대표만 과거 사례로 세요. 대상 발언과 같은 묶음도 빼요.
이 파일은 언어 모델을 부르지 않아요. 같음/다름만 봐요.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime
from typing import Callable, Dict, List, Mapping, Optional, Sequence, Tuple

MIN_CASES = 5

# 단계마다 같아야 하는 칸(섹터는 늘 같아야 해요)
LEVEL_KEYS: Tuple[Tuple[int, Tuple[str, ...]], ...] = (
    (0, ("topic", "direction", "stage", "actor")),
    (1, ("topic", "direction", "actor")),
    (2, ("topic", "direction")),
    (3, ("direction",)),
)
SEMANTIC_LEVEL = 4  # 의미로 찾음(report/semantic.py)
LEVEL_NAMES = {0: "모두 같음", 1: "단계를 넓힘", 2: "인물을 넓힘", 3: "주제를 넓힘(섹터·방향만)", 4: "의미로 찾음"}


@dataclass(frozen=True)
class Stmt:
    id: int
    actor: str
    topic: str
    stage: str
    published_at: datetime
    role: str
    sectors: Mapping[str, str]  # sector_id → direction
    event_id: Optional[int] = None  # 같은 일을 다룬 묶음의 대표 id. 혼자면 None

    @property
    def leads_event(self) -> bool:
        return self.event_id is None or self.event_id == self.id

    def same_event_as(self, other: "Stmt") -> bool:
        return (self.event_id or self.id) == (other.event_id or other.id)

    def key(self, sector_id: str, name: str) -> Optional[str]:
        return self.sectors.get(sector_id) if name == "direction" else getattr(self, name)


@dataclass(frozen=True)
class Match:
    sector_id: str
    level: Optional[int]          # None이면 근거 부족
    statements: Tuple[Stmt, ...]  # 그 단계에서 찾은 과거 발언(최근 것부터)
    days: int                     # 기준일 수(5건 기준을 거는 수)
    widest_days: int              # 3단계까지 넓혔을 때의 기준일 수(근거 부족일 때 참고용)


def find_similar(
    target: Stmt,
    sector_id: str,
    history: Sequence[Stmt],
    base_date_of: Callable[[Stmt], date],
    min_cases: int = MIN_CASES,
) -> Match:
    if sector_id not in target.sectors:
        raise ValueError(f"발언 {target.id}에 섹터 {sector_id}가 없어요")
    t_day = base_date_of(target)
    pool = [
        s for s in history
        if s.role == "base" and s.id != target.id and sector_id in s.sectors and base_date_of(s) < t_day
        and s.leads_event and not s.same_event_as(target)
    ]
    widest = 0
    for level, keys in LEVEL_KEYS:
        same = [s for s in pool if all(s.key(sector_id, k) == target.key(sector_id, k) for k in keys)]
        days = len({base_date_of(s) for s in same})
        widest = days
        if days >= min_cases:
            same.sort(key=lambda s: (s.published_at, s.id), reverse=True)
            return Match(sector_id, level, tuple(same), days, days)
    return Match(sector_id, None, (), 0, widest)


def semantic_match(
    target: Stmt,
    sector_id: str,
    similar_ids: Sequence[int],
    history: Sequence[Stmt],
    base_date_of: Callable[[Stmt], date],
    min_cases: int = MIN_CASES,
) -> Match:
    """의미로 찾은 결과(statement_similar의 similar_id들)를 Match로 바꿔요.

    DB에 있는 결과라도 여기서 한 번 더 걸러요: 근거용 발언만, 대상보다 앞선 기준일만, 그 섹터가 붙은 것만,
    이벤트 대표만. 기준일 수가 min_cases 미만이면 근거 부족(level None)이에요.

    Args:
        target: 대상 발언.
        sector_id: 대상 발언의 섹터 하나.
        similar_ids: 의미로 찾은 과거 발언 id(순위 순서).
        history: 분류된 발언 전체.
        base_date_of: 발언 → 기준일.
        min_cases: 근거가 충분하다고 보는 기준일 수.

    Returns:
        Match. level은 4(의미로 찾음) 또는 None.
    """
    t_day = base_date_of(target)
    by_id = {s.id: s for s in history}
    kept = []
    for sid in similar_ids:
        s = by_id.get(sid)
        if (s is not None and s.role == "base" and s.id != target.id and sector_id in s.sectors
                and base_date_of(s) < t_day and s.leads_event and not s.same_event_as(target)):
            kept.append(s)
    days = len({base_date_of(s) for s in kept})
    if days < min_cases:
        return Match(sector_id, None, (), 0, days)
    return Match(sector_id, SEMANTIC_LEVEL, tuple(kept), days, days)


def by_sector(statements: Sequence[Stmt]) -> Dict[str, List[Stmt]]:
    out: Dict[str, List[Stmt]] = {}
    for s in statements:
        for sid in s.sectors:
            out.setdefault(sid, []).append(s)
    return out
