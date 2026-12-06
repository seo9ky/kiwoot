"""비슷한 과거 발언 찾기 (report/CLAUDE.md '비슷한 과거 발언 찾기 규칙').

둥지의 섹터마다 한 번, 아래 순서로 넓혀 가며 찾아요. 기준일 수가 5 이상이 되는 첫 단계에서 멈춰요.
    0: 섹터·주제·방향·단계·인물이 모두 같음
    1: 단계를 넓힘 (섹터·주제·방향·인물)
    2: 인물도 넓힘 (섹터·주제·방향)
    3: 주제도 넓힘 (섹터·방향)  ← 12/6 더함(migration 16). 섹터와 방향은 넓히지 않아요
어느 단계에서도 5건이 안 되면 그 섹터는 '근거 부족'(level None)이에요.

지키는 것
    - 과거 사례는 근거용 발언(role='base')만 써요. 10월 이후(replay)는 점검·시연용이라 섞지 않아요.
    - 과거 사례의 기준일은 대상 발언의 기준일보다 앞서야 해요. 같은 날이면 같은 이틀의 주가 움직임을
      보게 되어 답을 미리 보는 셈이라 빼요(자기 자신도 빠져요).
    - 건수는 기준일마다 한 건으로 세요(같은 이틀을 여러 번 세지 않게. 12/6 확정).
언어 모델은 쓰지 않아요. 같음/다름만 봐요.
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
LEVEL_NAMES = {0: "모두 같음", 1: "단계를 넓힘", 2: "인물을 넓힘", 3: "주제를 넓힘(섹터·방향만)"}


@dataclass(frozen=True)
class Stmt:
    id: int
    actor: str
    topic: str
    stage: str
    published_at: datetime
    role: str
    sectors: Mapping[str, str]  # sector_id → direction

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


def by_sector(statements: Sequence[Stmt]) -> Dict[str, List[Stmt]]:
    out: Dict[str, List[Stmt]] = {}
    for s in statements:
        for sid in s.sectors:
            out.setdefault(sid, []).append(s)
    return out
