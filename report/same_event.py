"""같은 사건 거르기: 새 발언이 이미 연 둥지와 같은 발표 · 사건이면 둥지를 새로 열지 않아요(12/9 석이 요청).

왜: 같은 발표가 정부 계정 게시물 · 청와대 보도자료 · 정책브리핑 재게시처럼 여러 출처로 들어와요.
    12/7 '5대 골든 루트 지역관광'은 세 출처에서 같은 섹터 셋으로 들어왔어요. 그대로 열면 04 스토리 줄에 같은 둥지가 셋 생겨요.

거르는 순서(report/watch.py가 둥지를 열기 직전에 불러요):
    1. 견줄 둥지: 최근 PEER_HOURS(48시간) 안에 연 둥지(열린 것 · 닫힌 것 모두)와, 이번 바퀴에 먼저 연 둥지.
    2. 1차로 좁히기: 같은 정부 쪽(actor) · 섹터가 1개 이상 겹침 · 게시 시각이 PEER_HOURS 안.
    3. 글자가 90% 넘게 같으면(classify.nearly_same, 주소 빼고) 같은 사건이에요. X와 트루스소셜에 같이 올린 글이 여기 걸려요.
    4. 아니면 Claude API에 두 발언의 제목 · 한 줄 요약 · 게시 날짜만 보내 '같은 발표 · 사건인가'를 예/아니오로 받아요.
       보도자료와 게시물처럼 문장이 다른 경우예요. 원문 · 건수 · 종목 · 주가는 보내지 않아요.
    5. 같은 사건이면
       - 그 둥지가 열려 있으면: 새로 열지 않아요(같은 사건의 다른 출처).
       - 닫혔으면: 단계가 올라갔을 때(언급 → 계획 → 확정 → 시행)만 새로 열어요. 같은 공약을 되풀이한 것은 열지 않아요.
- Claude를 부르지 못하면(오류 · 거절) 이번 바퀴에는 열지 않고 다음 바퀴에 다시 봐요.
- 화면에는 발언 · 둥지 번호만 찍어요. 시험: report/tests/test_same_event.py(지어낸 발언, 가짜 Claude).
"""
from __future__ import annotations

import datetime as dt
import json
from dataclasses import dataclass
from typing import Callable, Iterable, List, Optional, Sequence, Tuple

from report.classify import MODEL, nearly_same, normalize

PEER_HOURS = 48
STAGE_RANK = {"mention": 0, "plan": 1, "confirmed": 2, "in_effect": 3}
KST = dt.timezone(dt.timedelta(hours=9))

SYSTEM = (
    "정부 발표 두 건의 제목과 요약을 보고, 같은 발표나 같은 사건을 다룬 것인지 판단해요.\n"
    "- 같은 정책 조치 · 같은 행사 · 같은 발표를 다른 매체(정부 계정 게시물, 보도자료, 재게시)가 전했거나, "
    "같은 내용을 다시 올린 것이면 same=true.\n"
    "- 같은 분야여도 다른 조치 · 다른 사업 · 다른 발표면 same=false.\n"
    "- 판단이 애매하면 false."
)
SCHEMA = {
    "type": "object",
    "properties": {"same": {"type": "boolean"}},
    "required": ["same"],
    "additionalProperties": False,
}


@dataclass(frozen=True)
class Post:
    """견줄 발언 하나. nest_id · is_open은 이미 둥지가 있는 발언(견줄 둥지)에만 있어요."""
    id: int
    actor: str
    stage: str
    published_at: dt.datetime
    sectors: frozenset
    title: str
    one_line: str
    text: str
    nest_id: Optional[int] = None
    is_open: bool = False


def parse_time(value: Optional[str]) -> Optional[dt.datetime]:
    if not value:
        return None
    return dt.datetime.fromisoformat(str(value).replace("Z", "+00:00"))


def post_from_row(row: dict, nest_id: Optional[int] = None, is_open: bool = False) -> Optional[Post]:
    """statements 줄(statement_sectors 포함)을 Post로. 게시 시각이 없으면 None."""
    published = parse_time(row.get("published_at"))
    if published is None:
        return None
    return Post(
        id=row["id"],
        actor=row.get("actor") or "",
        stage=row.get("stage") or "",
        published_at=published,
        sectors=frozenset(s["sector_id"] for s in row.get("statement_sectors") or []),
        title=row.get("title") or "",
        one_line=row.get("one_line") or "",
        text=row.get("original_text") or "",
        nest_id=nest_id,
        is_open=is_open,
    )


def close_enough(a: Post, b: Post, hours: float = PEER_HOURS) -> bool:
    """1차로 좁히기: 같은 정부 쪽 · 섹터 1개 이상 겹침 · 게시 시각이 hours 안."""
    return (
        bool(a.actor) and a.actor == b.actor
        and bool(a.sectors & b.sectors)
        and abs(a.published_at - b.published_at) <= dt.timedelta(hours=hours)
    )


def same_text(a: Post, b: Post) -> bool:
    return nearly_same(normalize(a.text), normalize(b.text))


def stage_up(new: Post, old: Post) -> bool:
    """단계가 올라갔나(언급 → 계획 → 확정 → 시행). 모르는 단계면 올라가지 않은 것으로 봐요."""
    return STAGE_RANK.get(new.stage, -1) > STAGE_RANK.get(old.stage, 99)


# Ask(a, b) → True(같음) · False(다름) · None(묻지 못함: 오류 · 거절)
Ask = Callable[[Post, Post], Optional[bool]]


def decide(cand: Post, peers: Sequence[Post], ask: Optional[Ask]) -> Tuple[str, Optional[Post]]:
    """새 발언으로 둥지를 열지 정해요.

    Args:
        cand: 둥지를 열 후보 발언.
        peers: 견줄 둥지의 발언(최근 48시간 안에 연 둥지, 이번 바퀴에 연 둥지).
        ask: 글자로 갈리지 않을 때 같은 사건인지 묻는 함수. None이면 묻지 않고 다른 사건으로 봐요(--dry-run).
    Returns:
        ("open", None): 열어요. 단계가 올라간 되풀이도 여기예요.
        ("same", 둥지 발언): 같은 사건이라 열지 않아요.
        ("wait", 둥지 발언): 묻지 못했어요. 이번 바퀴에는 열지 않고 다음에 다시 봐요.
    """
    # 가까운 것부터 봐요(같은 사건이면 시간이 가까운 둥지와 묶는 게 맞아요).
    near = sorted((p for p in peers if p.id != cand.id and close_enough(cand, p)),
                  key=lambda p: abs(cand.published_at - p.published_at))
    for peer in near:
        same = True if same_text(cand, peer) else (ask(cand, peer) if ask else False)
        if same is None:
            return "wait", peer
        if not same:
            continue
        if not peer.is_open and stage_up(cand, peer):
            continue  # 닫힌 둥지의 되풀이인데 단계가 올라갔어요: 새 둥지로 열어요
        return "same", peer
    return "open", None


def user_message(a: Post, b: Post) -> str:
    def one(tag: str, p: Post) -> str:
        day = p.published_at.astimezone(KST).strftime("%Y-%m-%d %H:%M")
        return f"[{tag}] 게시(한국시간) {day}\n제목: {p.title}\n요약: {p.one_line or '(없음)'}"
    return one("A", a) + "\n\n" + one("B", b)


def claude_ask(client, model: str = MODEL, effort: str = "low") -> Ask:
    """같은 사건인지 Claude API에 묻는 함수를 만들어요.

    Args:
        client: anthropic.Anthropic 또는 messages.create를 가진 같은 모양의 가짜(시험용).
        model: 모델 이름.
        effort: 생각 깊이(예/아니오라 low).
    Returns:
        Ask. 오류 · 거절 · 모양이 틀린 답이면 None을 돌려줘요. 인증 실패는 그대로 올려요.
    """
    def ask(a: Post, b: Post) -> Optional[bool]:
        try:
            response = client.messages.create(
                model=model,
                max_tokens=2000,
                system=SYSTEM,
                thinking={"type": "adaptive"},
                output_config={"effort": effort, "format": {"type": "json_schema", "schema": SCHEMA}},
                messages=[{"role": "user", "content": user_message(a, b)}],
            )
        except Exception as e:
            if type(e).__name__ in ("AuthenticationError", "PermissionDeniedError"):
                raise
            return None
        if response.stop_reason in ("refusal", "max_tokens"):
            return None
        text = next((blk.text for blk in response.content if blk.type == "text"), "")
        try:
            answer = json.loads(text)
        except ValueError:
            return None
        same = answer.get("same") if isinstance(answer, dict) else None
        return same if isinstance(same, bool) else None
    return ask


def peers_from_nests(rows: Iterable[dict], now: dt.datetime) -> List[Post]:
    """nests 줄(statements 포함)을 견줄 발언으로. 열림은 닫히지 않았고 닫힐 시각 전인 것."""
    out = []
    for n in rows:
        st = n.get("statements")
        if not st:
            continue
        closes = parse_time(n.get("closes_at"))
        is_open = n.get("closed_at") is None and closes is not None and closes > now
        post = post_from_row(st, nest_id=n["id"], is_open=is_open)
        if post:
            out.append(post)
    return out
