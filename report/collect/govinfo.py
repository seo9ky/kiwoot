#!/usr/bin/env python3
"""둥지 리포트 · GovInfo 수집: 미국 정부의 공식 발표 문서(DCPD, 컬렉션 CPD)를 statements에 넣어요(12/8).

api_name: GovInfo API(미국 정부출판국) · Compilation of Presidential Documents(컬렉션 코드 CPD, 문서 번호 앞머리 DCPD-)
api_url:  GET https://api.govinfo.gov/published/{dateIssuedStartDate}?collection=CPD&offsetMark=*&pageSize=100
          GET https://api.govinfo.gov/packages/{packageId}/summary   (제목 · 발행일 · 본문 주소)
          GET download.txtLink                                        (본문 HTML)
checked:  12/8 공식 저장소(github.com/usgpo/api)의 설명과 시험 키(DEMO_KEY)로 받은 응답으로 칸 확인.
          12/8 실제 키로 확인: 컬렉션 코드는 DCPD가 아니라 CPD예요(DCPD로 물으면 0건). /collections/CPD/{날짜}는
          '고친 날' 기준인데 GovInfo가 문서를 한꺼번에 고쳐 12/1 뒤로 18,748개 전부가 잡혀서, 발행일 기준 /published로 물어요.
          발행일 7일 앞부터 다시 물어요(이미 있는 글은 건너뜀).

쓰는 법 (저장소 맨 위에서, 석이 컴퓨터)
    uv run python -m report.collect.govinfo --dry-run
    uv run python -m report.collect.govinfo
    uv run python -m report.collect.govinfo --from 2026-11-01
    uv run python -m report.collect.govinfo --every 3600

필요한 값(.env): GOVINFO_API_KEY(api.data.gov 키), NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY

넣는 모양: source='policy_us', source_ref=packageId, speaker='White House (DCPD)', actor='us_gov',
           원문은 제목 + 본문(HTML을 글자로). 목차 · 점검표 · 서명 법률 목록(DIGEST · CHECKLIST · ACTSAPPROVED)은 빼요.
           published_at은 발행일(dateIssued) 미국 동부 0시예요(문서에 시각이 없어서, 가안). 실제로 말한 날보다 늦을 수 있어요.
화면에는 날짜, 건수만 찍어요. 원문은 찍지 않아요.
"""
from __future__ import annotations

import datetime as dt
import sys
import urllib.parse
from typing import Callable, List, Optional
from zoneinfo import ZoneInfo

from report.collect.feeds import KST, Fetch, get_ok, html_text, iso, now_utc, role_for, run_cli
from report.common import need

API = "https://api.govinfo.gov"
COLLECTION = "CPD"
SOURCE = "policy_us"
SKIP_TYPES = {"DIGEST", "CHECKLIST", "ACTSAPPROVED"}
LOOKBACK_DAYS = 7
FIRST_DAYS = 60  # 백악관 문서는 GovInfo에 6~7주 늦게 올라와요(12/8 확인: 가장 새 발행일 10/19)
ET_ZONE = ZoneInfo("America/New_York")


def with_key(url: str, key: str) -> str:
    """nextPage · 내려받기 주소에는 키가 빠져 있어서 붙여요."""
    parts = urllib.parse.urlsplit(url)
    query = urllib.parse.parse_qsl(parts.query, keep_blank_values=True)
    query = [(k, v) for k, v in query if k != "api_key"] + [("api_key", key)]
    return urllib.parse.urlunsplit(parts._replace(query=urllib.parse.urlencode(query)))


def issued_time(date_issued: str) -> dt.datetime:
    d = dt.date.fromisoformat(date_issued[:10])
    return dt.datetime.combine(d, dt.time(0), tzinfo=ET_ZONE)


def is_skipped(summary: dict) -> bool:
    kinds = {str(summary.get(k) or "").upper() for k in ("documentType", "docClass")}
    return bool(kinds & SKIP_TYPES)


def to_statement(summary: dict, text: str, collected_at: str) -> Optional[dict]:
    title = (summary.get("title") or "").strip()
    if not summary.get("packageId") or not (title or text):
        return None
    published = issued_time(summary["dateIssued"])
    url = summary.get("detailsLink") or f"https://www.govinfo.gov/app/details/{summary['packageId']}"
    return {
        "source": SOURCE,
        "source_ref": summary["packageId"],
        "speaker": "White House (DCPD)",
        "actor": "us_gov",
        "published_at": iso(published),
        "original_text": title + ("\n\n" + text if text else ""),
        "url": url,
        "role": role_for(published),
        "collected_at": collected_at,
    }


def collect(fetch: Fetch, sink, start: Optional[dt.date], log: Callable[[str], None],
            key: Optional[str] = None, today: Optional[dt.date] = None) -> int:
    key = key or need("GOVINFO_API_KEY")
    today = today or now_utc().astimezone(KST).date()
    if start is None:
        # 백악관 RSS 글(whitehouse.py, source_ref가 wh-로 시작)은 같은 출처 이름을 써서 빼고 봐요
        last = sink.latest("statements", SOURCE, "published_at", {"source_ref": "not.like.wh-*"})
        start = (last.date() - dt.timedelta(days=LOOKBACK_DAYS)) if last else today - dt.timedelta(days=FIRST_DAYS)

    # 1. 그날 뒤로 발행된 묶음(package) 목록. offsetMark로 쪽을 넘겨요.
    url = f"{API}/published/{start.isoformat()}?" + urllib.parse.urlencode(
        {"collection": COLLECTION, "offsetMark": "*", "pageSize": "100", "api_key": key})
    packages: List[dict] = []
    for _ in range(50):
        body = get_ok(fetch, url).json() or {}
        packages.extend(body.get("packages") or [])
        nxt = body.get("nextPage")
        if not nxt:
            break
        url = with_key(nxt, key)

    # 2. 묶음마다 요약 → 본문. 목차 같은 묶음은 빼요.
    rows, skipped = [], 0
    for p in packages:
        pid = p.get("packageId")
        if not pid:
            continue
        summary = get_ok(fetch, f"{API}/packages/{pid}/summary?api_key={urllib.parse.quote(key)}").json() or {}
        summary.setdefault("packageId", pid)
        if is_skipped(summary) or is_skipped(p):
            skipped += 1
            continue
        link = (summary.get("download") or {}).get("txtLink")
        text = html_text(get_ok(fetch, with_key(link, key)).body.decode("utf-8", "replace")) if link else ""
        row = to_statement(summary, text, iso(now_utc()))
        if row:
            rows.append(row)
    added = sink.insert("statements", rows)
    log(f"{start} 뒤로 발행된 묶음 {len(packages)}개, 뺀 목차 · 목록 {skipped}개, 넣을 글 {len(rows)}개, 넣음 {added}개")
    return added


def main(argv: Optional[List[str]] = None) -> int:
    return run_cli("GovInfo DCPD 수집(미국 정부 공식 발표 문서)", collect, argv, min_every=900)


if __name__ == "__main__":
    try:
        raise SystemExit(main(sys.argv[1:]))
    except KeyboardInterrupt:
        print("\n멈췄어요.")
