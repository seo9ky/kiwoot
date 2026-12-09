#!/usr/bin/env python3
"""둥지 리포트 · X 실시간 수집: 정해 둔 정부 계정의 새 게시물을 가져와 statements에 넣어요.

쓰는 법 (저장소 맨 위에서, 석이 컴퓨터. 키가 필요해서 석이만 돌려요)
    uv run python report/collect/x_live.py --check          계정 이름 → X 사용자 번호 확인(넣지 않음)
    uv run python report/collect/x_live.py --once           한 번 가져와서 넣기
    uv run python report/collect/x_live.py --every 120      120초마다 계속(멈추기: Ctrl+C)
    uv run python report/collect/x_live.py --once --dry-run 가져오기만 하고 넣지 않기(건수만 찍어요)

필요한 값 (저장소 맨 위의 .env 또는 환경 변수. 값은 석이만 넣어요. 이 코드는 값을 화면에 찍지 않아요)
    X_BEARER_TOKEN              X API의 Bearer Token(읽기)
    NEXT_PUBLIC_SUPABASE_URL    Supabase 주소 (SUPABASE_URL 이름도 받아요)
    SUPABASE_SECRET_KEY         Supabase 비밀 키(statements에 넣을 때)

하는 일
    1. 계정마다 DB에 이미 있는 가장 새 게시물 번호(since_id) 다음 것만 X API v2에 물어요.
       DB에 하나도 없으면 --since-hours(기본 24시간) 안의 것만 가져와요.
    2. 리트윗과 답글은 빼요(그 계정 자신의 발언만). 인용 글은 넣어요.
    3. 원문은 고치지 않고 그대로 넣어요(긴 글은 note_tweet 전문). 번역·요약·섹터는 다음 단계가 채워요.
    4. 같은 게시물은 (source, source_ref) 유일 조건으로 한 번만 들어가요.
    5. collected_at(가져온 시각)을 함께 넣어 '게시 → 수집' 지연을 잴 수 있게 해요.
    429(한도 초과)를 받으면 X가 알려 준 시각까지 기다려요.

화면에는 계정 이름, 건수, 게시물 번호, 지연 초만 찍어요. 원문은 찍지 않아요.
"""
from __future__ import annotations

import argparse
import html
import datetime as dt
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Dict, List, Optional, Tuple

ROOT = Path(__file__).resolve().parents[2]
X_API = "https://api.x.com/2"

# 수집할 계정(가안). 화면 이름(@ 뒤)은 석이가 --check로 X에서 확인해요.
# actor는 statements.actor 값이에요(report/CLAUDE.md 유형 표).
@dataclass(frozen=True)
class Account:
    handle: str
    actor: str  # kr_gov · us_gov


ACCOUNTS: Tuple[Account, ...] = (
    Account("Jaemyung_Lee", "kr_gov"),
    Account("realDonaldTrump", "us_gov"),
)

TWEET_FIELDS = "created_at,lang,referenced_tweets,note_tweet,conversation_id"


# ── 설정 읽기 ─────────────────────────────────────────────────────

def load_env_file(path: Path) -> None:
    """.env 의 KEY=VALUE 줄을 환경 변수로. 줄 끝 ' # 설명'은 떼요. 값은 찍지 않아요.
    report/common.py의 load_root_env와 같은 규칙(한 곳)이에요."""
    from report.common import load_root_env
    load_root_env(path)


def need(name: str, *others: str) -> str:
    for key in (name, *others):
        value = os.environ.get(key)
        if value:
            return value
    sys.exit(f"{name} 값이 없어요. 관리자가 저장소 맨 위의 .env 에 넣어요(값은 대화·커밋에 적지 않아요, docs/admin-guide.md 3절).")


# ── HTTP (표준 라이브러리만) ──────────────────────────────────────

@dataclass
class Response:
    status: int
    body: object
    headers: Dict[str, str]


Transport = Callable[[str, str, Dict[str, str], Optional[bytes]], Response]


def urllib_transport(method: str, url: str, headers: Dict[str, str], data: Optional[bytes]) -> Response:
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            raw = r.read()
            return Response(r.status, json.loads(raw) if raw else None, {k.lower(): v for k, v in r.headers.items()})
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            body = json.loads(raw) if raw else None
        except ValueError:
            body = None
        return Response(e.code, body, {k.lower(): v for k, v in e.headers.items()})


class RateLimited(Exception):
    def __init__(self, reset_at: Optional[int]):
        super().__init__("한도 초과")
        self.reset_at = reset_at


# ── X API ────────────────────────────────────────────────────────

class XClient:
    def __init__(self, token: str, transport: Transport = urllib_transport):
        self._headers = {"Authorization": f"Bearer {token}", "User-Agent": "kiwoot-collector"}
        self._send = transport
        self.remaining: Optional[str] = None

    def _get(self, path: str, query: Dict[str, str]) -> dict:
        url = f"{X_API}{path}?{urllib.parse.urlencode(query)}" if query else f"{X_API}{path}"
        r = self._send("GET", url, self._headers, None)
        self.remaining = r.headers.get("x-rate-limit-remaining")
        if r.status == 429:
            reset = r.headers.get("x-rate-limit-reset")
            raise RateLimited(int(reset) if reset and reset.isdigit() else None)
        if r.status != 200:
            # 오류 본문의 제목만(토큰이 섞이지 않게)
            title = r.body.get("title") if isinstance(r.body, dict) else None
            raise RuntimeError(f"X API {r.status} {title or ''}".strip())
        return r.body if isinstance(r.body, dict) else {}

    def user_id(self, handle: str) -> Tuple[str, str]:
        body = self._get(f"/users/by/username/{urllib.parse.quote(handle)}", {})
        data = body.get("data") or {}
        if not data.get("id"):
            raise RuntimeError(f"@{handle} 계정을 찾지 못했어요")
        return data["id"], data.get("name", "")

    def new_posts(self, user_id: str, since_id: Optional[str], start_time: Optional[str]) -> List[dict]:
        """since_id 다음 게시물(오래된 것부터). 리트윗·답글은 X가 빼서 줘요."""
        query = {
            "max_results": "100",
            "tweet.fields": TWEET_FIELDS,
            "exclude": "retweets,replies",
        }
        if since_id:
            query["since_id"] = since_id
        elif start_time:
            query["start_time"] = start_time
        posts: List[dict] = []
        token: Optional[str] = None
        for _ in range(10):  # 한 번에 최대 1,000개
            if token:
                query["pagination_token"] = token
            body = self._get(f"/users/{user_id}/tweets", query)
            posts.extend(body.get("data") or [])
            token = (body.get("meta") or {}).get("next_token")
            if not token:
                break
        return sorted(posts, key=lambda p: int(p["id"]))


# ── 게시물 → statements 한 줄 ─────────────────────────────────────

# 근거(base)와 점검·시연(replay)을 가르는 시각. 엑셀 파일 넣기(x_file.py)와 같은 규칙이에요.
# 9월 30일(한국시간)까지 → base(근거 계산), 10월 1일부터 → replay(백테스트 점검과 시연, 근거에 섞지 않음)
KST = dt.timezone(dt.timedelta(hours=9))
BASE_UNTIL_KST = dt.datetime(2026, 10, 1, 0, 0, tzinfo=KST)


def role_for(published_at: str) -> str:
    t = dt.datetime.fromisoformat(published_at.replace("Z", "+00:00"))
    return "base" if t < BASE_UNTIL_KST else "replay"


def is_own_words(post: dict) -> bool:
    """리트윗·답글이 섞여 와도 빼요(X가 exclude로 빼 주지만 한 번 더)."""
    kinds = {r.get("type") for r in post.get("referenced_tweets") or []}
    return "retweeted" not in kinds and "replied_to" not in kinds


_URL = re.compile(r"https?://\S+")


def has_words(text: str) -> bool:
    """주소만 있고 글자가 없는 게시물은 빼요(엑셀 넣기 x_file.py와 같은 규칙)."""
    return bool(_URL.sub("", html.unescape(text or "")).strip())


def post_text(post: dict) -> str:
    return (post.get("note_tweet") or {}).get("text") or post.get("text") or ""


def to_statement(post: dict, account: Account, collected_at: str) -> dict:
    note = (post.get("note_tweet") or {}).get("text")
    return {
        "source": "x",
        "source_ref": post["id"],
        "speaker": f"@{account.handle}",
        "actor": account.actor,
        "published_at": post["created_at"],
        "original_text": html.unescape(note or post["text"]),  # X의 &lt; &amp; 를 되돌려요
        "url": f"https://x.com/{account.handle}/status/{post['id']}",
        "role": role_for(post["created_at"]),
        "collected_at": collected_at,
    }


# ── Supabase (PostgREST) ─────────────────────────────────────────

from report.common import rest_base  # noqa: E402  (주소 다듬기는 한 곳에서)

class Store:
    def __init__(self, url: str, key: str, transport: Transport = urllib_transport):
        self._base = rest_base(url)
        self._headers = {"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json"}
        self._send = transport

    def latest_id(self, account: Account) -> Optional[str]:
        query = urllib.parse.urlencode({
            "select": "source_ref",
            "source": "eq.x",
            "speaker": f"eq.@{account.handle}",
            "order": "published_at.desc",
            "limit": "1",
        })
        r = self._send("GET", f"{self._base}/statements?{query}", self._headers, None)
        if r.status != 200:
            raise RuntimeError(f"DB 읽기 실패 {r.status}")
        rows = r.body or []
        return rows[0]["source_ref"] if rows else None

    def insert(self, rows: List[dict]) -> int:
        if not rows:
            return 0
        headers = dict(self._headers, Prefer="resolution=ignore-duplicates,return=representation")
        r = self._send(
            "POST",
            f"{self._base}/statements?on_conflict=source,source_ref&columns=" + ",".join(rows[0].keys()),
            headers,
            json.dumps(rows, ensure_ascii=False).encode("utf-8"),
        )
        if r.status not in (200, 201):
            code = r.body.get("code") if isinstance(r.body, dict) else None
            raise RuntimeError(f"DB 넣기 실패 {r.status} {code or ''}".strip())
        return len(r.body or [])


# ── 한 바퀴 ──────────────────────────────────────────────────────

def now_utc() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc)


def iso(t: dt.datetime) -> str:
    return t.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def collect_once(
    x: XClient,
    store: Optional[Store],
    ids: Dict[str, str],
    since_hours: float,
    clock: Callable[[], dt.datetime] = now_utc,
    log: Callable[[str], None] = print,
    accounts: Tuple[Account, ...] = ACCOUNTS,
    backfill_from: Optional[dt.datetime] = None,
) -> int:
    """backfill_from이 있으면 DB의 마지막 글을 보지 않고 그 시각부터 다시 받아요(빈 기간 채우기).
    이미 있는 글은 DB가 건너뛰어요(같은 글 번호는 한 번만)."""
    total = 0
    for account in accounts:
        if backfill_from:
            since_id, start = None, iso(backfill_from)
        else:
            since_id = store.latest_id(account) if store else None
            start = None if since_id else iso(clock() - dt.timedelta(hours=since_hours))
        posts = [p for p in x.new_posts(ids[account.handle], since_id, start) if is_own_words(p) and has_words(post_text(p))]
        collected = clock()
        rows = [to_statement(p, account, iso(collected)) for p in posts]
        added = store.insert(rows) if store else 0
        lags = [
            int((collected - dt.datetime.fromisoformat(p["created_at"].replace("Z", "+00:00"))).total_seconds())
            for p in posts
        ]
        lag_text = f", 게시→수집 지연 최소 {min(lags)}초" if lags else ""
        log(f"@{account.handle}: 새 게시물 {len(posts)}개, 넣음 {added}개{lag_text} (X 남은 한도 {x.remaining or '?'})")
        total += added
    return total


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="X 실시간 수집")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", action="store_true", help="계정 확인만")
    mode.add_argument("--once", action="store_true", help="한 번 가져오기")
    mode.add_argument("--every", type=int, metavar="초", help="이 간격으로 계속 가져오기(60 이상)")
    parser.add_argument("--dry-run", action="store_true", help="DB에 넣지 않고 건수만")
    parser.add_argument("--since-hours", type=float, default=24.0, help="DB에 없을 때 몇 시간 전 것부터")
    parser.add_argument("--from", dest="backfill_from", type=dt.date.fromisoformat, metavar="YYYY-MM-DD",
                        help="이 날(한국시간 0시)부터 다시 받아 빈 기간 채우기. --once와 같이 써요")
    args = parser.parse_args(argv)
    backfill = dt.datetime.combine(args.backfill_from, dt.time(0), tzinfo=KST) if args.backfill_from else None
    if backfill and not args.once:
        parser.error("--from은 --once와 같이 써요")

    load_env_file(ROOT / ".env")  # 키는 저장소 맨 위의 .env 하나에 모아요(12/6 석이)
    x = XClient(need("X_BEARER_TOKEN"))

    ids: Dict[str, str] = {}
    for account in ACCOUNTS:
        user_id, name = x.user_id(account.handle)
        ids[account.handle] = user_id
        print(f"@{account.handle} → 사용자 번호 {user_id} ({name}) · {account.actor}")
    if args.check:
        print("계정 이름이 맞는지 X에서 확인해 주세요.")
        return 0

    store = None
    if not args.dry_run:
        store = Store(need("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL"), need("SUPABASE_SECRET_KEY"))

    if args.once:
        try:
            collect_once(x, store, ids, args.since_hours, backfill_from=backfill)
        except RateLimited as e:
            print(f"X 한도를 다 썼어요. 한도가 풀리는 시각(유닉스 초): {e.reset_at or '알 수 없음'}")
            return 1
        return 0

    interval = max(60, args.every)
    print(f"{interval}초마다 가져와요. 멈추려면 Ctrl+C.")
    while True:
        started = time.monotonic()
        try:
            collect_once(x, store, ids, args.since_hours, backfill_from=backfill)
        except RateLimited as e:
            wait = max(interval, (e.reset_at or 0) - int(time.time()) + 1)
            print(f"X 한도를 다 썼어요. {wait}초 기다려요.")
            time.sleep(wait)
            continue
        except (RuntimeError, urllib.error.URLError, TimeoutError) as e:
            print(f"이번 바퀴는 실패했어요: {e}. 다음 바퀴에 다시 해요.")
        time.sleep(max(0.0, interval - (time.monotonic() - started)))


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except KeyboardInterrupt:
        print("\n멈췄어요.")
