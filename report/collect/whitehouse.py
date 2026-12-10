#!/usr/bin/env python3
"""둥지 리포트 · 백악관(whitehouse.gov) 발표 수집: 대통령 행정명령 · 팩트시트 · 성명 등을 statements에 넣어요(12/10).

왜 따로 있나요
    미국 쪽 발언은 트루스소셜 · X(정부 계정 게시물)와 GovInfo DCPD(백악관 공식 문서)로 받아 왔어요. 그런데 DCPD는
    6~7주 늦게 올라와서 실시간 둥지를 열 수 없었고, 게시물은 시장과 상관없는 글이 많아 섹터가 거의 나오지 않았어요.
    한국 쪽은 정책브리핑 보도자료(press_kr.py)가 그날 들어오니, 미국도 그날 나오는 백악관 발표를 같은 자리에 둬요.

받는 곳: https://www.whitehouse.gov/news/feed/ (공개 RSS, 키 없음, 12/10 확인)
    - 한 쪽에 30건, ?paged=2부터 지난 글. 글마다 제목 · 게시 시각(pubDate, 시각까지) · 분류(category) · 본문(content:encoded).
    - 인사 발표(Nominations & Appointments)만 뺀 글은 모두 넣어요. 시장과 상관없는 글은 분류에서 섹터 0개가 나와 둥지가 열리지 않아요.
    - 화면 모양이 아니라 RSS라 잘 바뀌지 않지만, 바뀌면 0건이 나와요. 기록의 '받은 글' 건수를 봐요.

넣는 모양: source='policy_us'(화면의 출처 이름 '백악관'), source_ref='wh-<글 번호>'(GovInfo 문서 번호와 섞이지 않게),
           speaker='White House', actor='us_gov', 원문=제목 + 본문(HTML을 글자로, 메뉴 · 입력칸 · 그림은 뺌).
           같은 발표가 몇 주 뒤 GovInfo로 다시 들어와도 게시한 지 하루가 지나 둥지를 열지 않아요. 지난 둥지 만들기에서는
           같은 사건 거르기(same_event.py)가 막아요.

쓰는 법 (저장소 맨 위에서, 키를 받은 관리자 컴퓨터. 키는 없어도 되지만 DB에 넣을 때 .env를 읽어요)
    uv run python -m report.collect.whitehouse --dry-run           건수만(DB에 안 넣음)
    uv run python -m report.collect.whitehouse                     DB의 가장 새 백악관 글 날부터(처음엔 하루 전부터)
    uv run python -m report.collect.whitehouse --from 2026-12-01   그날부터 다시

화면에는 날짜, 건수, 분류별 건수만 찍어요. 원문은 찍지 않아요.
"""
from __future__ import annotations

import datetime as dt
import re
import sys
import xml.etree.ElementTree as ET
from collections import Counter
from email.utils import parsedate_to_datetime
from typing import Callable, Dict, List, Optional

from report.collect.feeds import KST, Fetch, get_ok, html_text, iso, now_utc, role_for, run_cli

FEED_URL = "https://www.whitehouse.gov/news/feed/"
SOURCE = "policy_us"
REF_PREFIX = "wh-"
SPEAKER = "White House"
MAX_PAGES = 10  # 한 번에 넘길 쪽 수 상한(쪽마다 30건)
FIRST_DAYS = 1  # DB에 백악관 글이 없을 때 며칠 전부터
SKIP_CATEGORIES = {"Nominations & Appointments"}  # 인사 발표: 섹터가 나오지 않아 분류 비용만 들어요
HEADERS = {"User-Agent": "kiwoot-report/1.0 (+https://kiwoot.vercel.app)"}
_CONTENT = "{http://purl.org/rss/1.0/modules/content/}encoded"
_DROP_BLOCKS = re.compile(r"<\s*(nav|form|svg|button|select)\b.*?<\s*/\s*\1\s*>", re.I | re.S)
_POST_ID = re.compile(r"[?&]p=(\d+)")


def parse_feed(body: bytes) -> List[Dict[str, object]]:
    """RSS → [{post_id, title, link, published, categories, html}]. 글 번호가 없는 글은 빼요."""
    root = ET.fromstring(body)
    out: List[Dict[str, object]] = []
    for item in root.iter("item"):
        guid = (item.findtext("guid") or "").strip()
        m = _POST_ID.search(guid)
        pub = (item.findtext("pubDate") or "").strip()
        if not m or not pub:
            continue
        out.append({
            "post_id": m.group(1),
            "title": html_text(item.findtext("title") or ""),
            "link": (item.findtext("link") or "").strip(),
            "published": parsedate_to_datetime(pub).astimezone(dt.timezone.utc),
            "categories": [(c.text or "").strip() for c in item.findall("category")],
            "html": item.findtext(_CONTENT) or item.findtext("description") or "",
        })
    return out


def to_statement(item: Dict[str, object], collected_at: str) -> Optional[dict]:
    """RSS 글 하나 → statements 한 줄. 인사 발표거나 글이 비면 None."""
    if SKIP_CATEGORIES & set(item["categories"]):  # type: ignore[arg-type]
        return None
    body = html_text(_DROP_BLOCKS.sub("", str(item["html"])))
    title = str(item["title"])
    if not (title or body):
        return None
    published: dt.datetime = item["published"]  # type: ignore[assignment]
    link = str(item["link"])
    return {
        "source": SOURCE,
        "source_ref": REF_PREFIX + str(item["post_id"]),
        "speaker": SPEAKER,
        "actor": "us_gov",
        "published_at": iso(published),
        "original_text": title + ("\n\n" + body if body else ""),
        "url": link if link.startswith("https://") else None,
        "role": role_for(published),
        "collected_at": collected_at,
    }


def collect(fetch: Fetch, sink, start: Optional[dt.date], log: Callable[[str], None],
            now: Optional[dt.datetime] = None) -> int:
    """start(한국 날짜. 없으면 DB의 가장 새 백악관 글 날, 그것도 없으면 하루 전)부터 지금까지 받아 넣어요.

    Returns:
        넣은 줄 수(--dry-run이면 0).
    """
    now = now or now_utc()
    if start is None:
        last = sink.latest("statements", SOURCE, "published_at", {"source_ref": f"like.{REF_PREFIX}*"})
        start = last.astimezone(KST).date() if last else (now - dt.timedelta(days=FIRST_DAYS)).astimezone(KST).date()
    since = dt.datetime(start.year, start.month, start.day, tzinfo=KST)
    items: List[Dict[str, object]] = []
    seen = set()
    for page in range(1, MAX_PAGES + 1):
        url = FEED_URL if page == 1 else f"{FEED_URL}?paged={page}"
        got = parse_feed(get_ok(fetch, url, HEADERS).body)
        fresh = [i for i in got if i["post_id"] not in seen]
        seen.update(i["post_id"] for i in fresh)
        items.extend(i for i in fresh if i["published"] >= since)  # type: ignore[operator]
        # 새 글부터 오니 since보다 오래된 글이 나오면 그 쪽에서 멈춰요
        if not fresh or min(i["published"] for i in fresh) < since:  # type: ignore[type-var]
            break
    collected = iso(now)
    rows = [r for r in (to_statement(i, collected) for i in items) if r]
    cats = Counter(c for i in items for c in i["categories"][:1])  # type: ignore[index]
    added = sink.insert("statements", rows)
    log(f"{start}~ 백악관: 받은 글 {len(items)}개(분류 {dict(cats)}), 넣을 글 {len(rows)}개, 넣음 {added}개")
    return added


def main(argv: Optional[List[str]] = None) -> int:
    return run_cli("백악관 발표 수집(whitehouse.gov RSS)", collect, argv, min_every=600)


if __name__ == "__main__":
    try:
        raise SystemExit(main(sys.argv[1:]))
    except KeyboardInterrupt:
        print("\n멈췄어요.")
