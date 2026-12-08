#!/usr/bin/env python3
"""둥지 리포트 · 트루스소셜 수집: 정해 둔 계정의 새 게시물을 statements에 넣어요(12/8).

api_name: groundsocial(트루스소셜 공개 게시물을 주는 외부 서비스, 공식 API 아님)
api_url:  GET https://api.groundsocial.dev/v1/truthsocial/profiles/{username}/posts
          ?exclude_replies=true&since=YYYY-MM-DD&after={앞 쪽의 next_max_id}
checked:  12/8 groundsocial 공개 명세(api.groundsocial.dev/openapi.json)로 확인. 응답은 Mastodon 모양
          ({data: [게시물], next_max_id}), 새 글부터 20개씩. 부를 때마다 1크레딧(실패는 안 깎임).

쓰는 법 (저장소 맨 위에서, 석이 컴퓨터)
    uv run python -m report.collect.truth_social --dry-run
    uv run python -m report.collect.truth_social
    uv run python -m report.collect.truth_social --from 2026-12-01
    uv run python -m report.collect.truth_social --every 1800

필요한 값(.env): GROUNDSOCIAL_API_KEY, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY

크레딧: 한 번 돌 때 계정마다 1번(새 글이 20개를 넘으면 더). --every는 30분(1800초) 이상만 받아요.
         남은 크레딧은 응답 머리글(x-credits-remaining)로 찍어요.
넣는 모양: source='truth', source_ref=게시물 번호, speaker='@계정', actor=계정 표의 값, 원문은 content(HTML)를 글자로.
           리트루스(reblog) · 답글은 빼요(그 계정 자신의 글만). 주소를 빼면 글자가 남지 않는 글도 빼요.
DB 변경 30번(source 'truth')이 먼저 필요해요. 화면에는 건수 · 게시물 번호만 찍어요. 원문은 찍지 않아요.
"""
from __future__ import annotations

import datetime as dt
import re
import sys
import urllib.parse
from dataclasses import dataclass
from typing import Callable, List, Optional, Tuple

from report.collect.feeds import KST, Fetch, get_ok, html_text, iso, now_utc, role_for, run_cli
from report.common import need

API = "https://api.groundsocial.dev/v1/truthsocial"
SOURCE = "truth"
MAX_PAGES = 5  # 한 번에 계정마다 최대 100개(크레딧 5)
FIRST_DAYS = 1


@dataclass(frozen=True)
class Account:
    handle: str
    actor: str  # kr_gov · us_gov


# 수집할 계정(가안). X 수집기의 미국 정부 계정과 같은 사람이에요.
ACCOUNTS: Tuple[Account, ...] = (Account("realDonaldTrump", "us_gov"),)

_URL = re.compile(r"https?://\S+")


def post_text(post: dict) -> str:
    return html_text(post.get("content") or "")


def is_own_words(post: dict) -> bool:
    return not post.get("reblog") and not post.get("in_reply_to_id")


def has_words(text: str) -> bool:
    return bool(_URL.sub("", text).strip())


def to_statement(post: dict, account: Account, collected_at: str) -> dict:
    published = dt.datetime.fromisoformat(post["created_at"].replace("Z", "+00:00"))
    url = post.get("url") or f"https://truthsocial.com/@{account.handle}/{post['id']}"
    return {
        "source": SOURCE,
        "source_ref": str(post["id"]),
        "speaker": f"@{account.handle}",
        "actor": account.actor,
        "published_at": iso(published),
        "original_text": post_text(post),
        "url": url,
        "role": role_for(published),
        "collected_at": collected_at,
    }


def collect(fetch: Fetch, sink, start: Optional[dt.date], log: Callable[[str], None],
            key: Optional[str] = None, accounts: Tuple[Account, ...] = ACCOUNTS) -> int:
    key = key or need("GROUNDSOCIAL_API_KEY")
    headers = {"Authorization": f"Bearer {key}", "Accept": "application/json"}
    total = 0
    for account in accounts:
        last = None if start else sink.latest("statements", SOURCE, "published_at",
                                              {"speaker": f"eq.@{account.handle}"})
        if start:
            since = dt.datetime.combine(start, dt.time(0), tzinfo=KST)
        elif last:
            since = last
        else:
            since = now_utc() - dt.timedelta(days=FIRST_DAYS)
        query = {"exclude_replies": "true", "since": since.astimezone(dt.timezone.utc).strftime("%Y-%m-%d")}
        posts: List[dict] = []
        remaining = "?"
        for _ in range(MAX_PAGES):
            got = get_ok(fetch, f"{API}/profiles/{urllib.parse.quote(account.handle)}/posts?"
                         + urllib.parse.urlencode(query), headers)
            remaining = got.headers.get("x-credits-remaining", remaining)
            body = got.json() or {}
            page = body.get("data") or []
            posts.extend(page)
            oldest = min((p["created_at"] for p in page), default=None)
            nxt = body.get("next_max_id")
            # 새 글부터 와요. 쪽의 가장 오래된 글이 since보다 앞이면 더 넘기지 않아요.
            if not nxt or not page or (oldest and dt.datetime.fromisoformat(oldest.replace("Z", "+00:00")) <= since):
                break
            query["after"] = str(nxt)
        fresh = [p for p in posts
                 if dt.datetime.fromisoformat(p["created_at"].replace("Z", "+00:00")) > since
                 and is_own_words(p) and has_words(post_text(p))]
        collected = iso(now_utc())
        rows = [to_statement(p, account, collected) for p in sorted(fresh, key=lambda p: p["created_at"])]
        added = sink.insert("statements", rows)
        log(f"@{account.handle}: 받은 글 {len(posts)}개, 넣을 글 {len(rows)}개, 넣음 {added}개 (남은 크레딧 {remaining})")
        total += added
    return total


def main(argv: Optional[List[str]] = None) -> int:
    return run_cli("트루스소셜 수집(groundsocial)", collect, argv, min_every=1800)


if __name__ == "__main__":
    try:
        raise SystemExit(main(sys.argv[1:]))
    except KeyboardInterrupt:
        print("\n멈췄어요.")
