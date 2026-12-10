#!/usr/bin/env python3
"""둥지 리포트 · 정책브리핑(korea.kr) 수집: 정책브리핑 정책뉴스를 statements에 넣어요(12/8).

12/10 석이: 정책뉴스는 둥지를 여는 기준에서 뺐어요(뉴스는 정부가 직접 낸 발언 · 정책이 아님).
report.watch는 이 수집기를 부르지 않아요. 손으로 돌리지 않아요(넣으면 분류 뒤 둥지가 열려요).

12/10 확인: 이 API는 정책뉴스(편집진 기사, 하루 11건쯤, 오후)만 줘요. 부처 보도자료는 오지 않아서
press_kr.py가 공개 목록 화면에서 따로 받아요. --grouping brief로 걸러도 보도자료는 0건이에요.

api_name: 문화체육관광부_정책브리핑_정책뉴스_API (공공데이터포털 15095335)
api_url:  GET https://apis.data.go.kr/1371000/policyNewsService2/policyNewsList2
checked:  12/8 공공데이터포털 상세 페이지의 명세(Swagger)로 요청 · 응답 칸 확인. 날짜 범위의 최대 길이는 적혀 있지 않아
          하루씩 물어요(개발 계정 1,000번 한도, 하루 한 번이면 충분).

쓰는 법 (저장소 맨 위에서, 석이 컴퓨터)
    uv run python -m report.collect.policy_kr --dry-run               건수만(DB에 안 넣음)
    uv run python -m report.collect.policy_kr                         DB의 가장 새 글 날부터 오늘까지 넣기
    uv run python -m report.collect.policy_kr --from 2026-12-01       그날부터 다시
    uv run python -m report.collect.policy_kr --every 3600            한 시간마다 계속

필요한 값(.env): POLICY_BRIEFING_SERVICE_KEY(공공데이터포털 일반 인증키. Decoding 키를 넣어요. Encoding 키를 넣어도 풀어 써요),
               NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY

넣는 모양: source='policy_kr', source_ref=NewsItemId, speaker=부처 이름(MinisterCode), actor='kr_gov',
           원문은 제목 · 부제 · 본문(HTML을 글자로). 같은 글이 고쳐져 다시 와도(ContentsStatus U) 처음 넣은 원문을 그대로 둬요.
           부처 글이 하루 수십 ~ 수백 건이라 분류(Claude API) 비용이 늘어요. --grouping brief로 보도자료만 받을 수 있어요(가안).
화면에는 날짜, 건수, 묶음(GroupingCode)별 건수만 찍어요. 원문은 찍지 않아요.
"""
from __future__ import annotations

import datetime as dt
import sys
import urllib.parse
import xml.etree.ElementTree as ET
from collections import Counter
from typing import Callable, Dict, List, Optional

from report.collect.feeds import KST, Fetch, days, get_ok, html_text, iso, now_utc, role_for, run_cli
from report.common import need

API_URL = "https://apis.data.go.kr/1371000/policyNewsService2/policyNewsList2"
SOURCE = "policy_kr"
FIRST_DAYS = 3  # DB에 하나도 없을 때 며칠 전부터


def service_key() -> str:
    """공공데이터포털 키. Encoding 키(%가 든 것)를 넣었으면 풀어서 써요(두 번 인코딩되지 않게)."""
    key = need("POLICY_BRIEFING_SERVICE_KEY")
    return urllib.parse.unquote(key) if "%" in key else key


def _text(el: Optional[ET.Element]) -> str:
    return (el.text or "").strip() if el is not None else ""


def parse_items(body: bytes) -> List[Dict[str, str]]:
    """응답 XML → NewsItem 칸 사전 목록.

    Raises:
        RuntimeError: 결과 코드가 성공(0 · 00)이 아니거나 게이트웨이 오류일 때. 키는 넣지 않아요.
    """
    root = ET.fromstring(body)
    # 공공데이터포털 게이트웨이 오류(키 틀림 · 한도 초과)는 모양이 달라요
    gw = root.find(".//returnAuthMsg")
    if gw is not None:
        raise RuntimeError(f"공공데이터포털 오류: {_text(gw)} (코드 {_text(root.find('.//returnReasonCode'))})")
    code = _text(root.find(".//header/resultCode")) or _text(root.find(".//resultCode"))
    if code and code.lstrip("0") != "":
        raise RuntimeError(f"정책브리핑 오류 {code}: {_text(root.find('.//resultMsg'))}")
    items = []
    for node in root.iter("NewsItem"):
        items.append({child.tag: (child.text or "") for child in node})
    return items


def approve_time(value: str) -> dt.datetime:
    """'MM/DD/YYYY HH24:MI:SS'(명세의 모양). 시간대가 적혀 있지 않아 한국시간으로 읽어요(추정)."""
    return dt.datetime.strptime(value.strip(), "%m/%d/%Y %H:%M:%S").replace(tzinfo=KST)


def to_statement(item: Dict[str, str], collected_at: str) -> Optional[dict]:
    """NewsItem 하나 → statements 한 줄. 본문이 비면 None."""
    title = item.get("Title", "").strip()
    subs = [item.get(f"SubTitle{i}", "").strip() for i in (1, 2, 3)]
    raw = item.get("DataContents", "")
    body = html_text(raw) if item.get("ContentsType", "H").upper() != "T" else raw.strip()
    if not item.get("NewsItemId") or not (title or body):
        return None
    published = approve_time(item["ApproveDate"])
    text = "\n".join(p for p in [title, *subs] if p) + ("\n\n" + body if body else "")
    url = item.get("OriginalUrl", "").strip() or None
    return {
        "source": SOURCE,
        "source_ref": item["NewsItemId"].strip(),
        "speaker": item.get("MinisterCode", "").strip() or "정책브리핑",
        "actor": "kr_gov",
        "published_at": iso(published),
        "original_text": text,
        "url": url,
        "role": role_for(published),
        "collected_at": collected_at,
    }


def collect(fetch: Fetch, sink, start: Optional[dt.date], log: Callable[[str], None],
            grouping: Optional[str] = None, key: Optional[str] = None, today: Optional[dt.date] = None) -> int:
    """start(없으면 DB의 가장 새 글 날)부터 오늘까지 하루씩 받아 넣어요.

    Returns:
        넣은 줄 수(--dry-run이면 0).
    """
    key = key or service_key()
    today = today or now_utc().astimezone(KST).date()
    if start is None:
        # 보도자료(press_kr.py, source_ref가 press-로 시작)는 같은 출처 이름을 써서 빼고 봐요
        last = sink.latest("statements", SOURCE, "published_at", {"source_ref": "not.like.press-*"})
        start = last.astimezone(KST).date() if last else today - dt.timedelta(days=FIRST_DAYS)
    total = 0
    for day in days(start, today):
        d = day.strftime("%Y%m%d")
        query = urllib.parse.urlencode({"serviceKey": key, "startDate": d, "endDate": d})
        items = parse_items(get_ok(fetch, f"{API_URL}?{query}").body)
        groups = Counter(i.get("GroupingCode", "?") for i in items)
        if grouping:
            items = [i for i in items if i.get("GroupingCode") == grouping]
        collected = iso(now_utc())
        rows = [r for r in (to_statement(i, collected) for i in items) if r]
        added = sink.insert("statements", rows)
        log(f"{day}: 받은 글 {sum(groups.values())}개(묶음 {dict(groups)}), 넣을 글 {len(rows)}개, 넣음 {added}개")
        total += added
    return total


def main(argv: Optional[List[str]] = None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    grouping = None
    if "--grouping" in argv:
        i = argv.index("--grouping")
        grouping = argv[i + 1]
        del argv[i:i + 2]
    return run_cli(
        "정책브리핑 정책뉴스 · 보도자료 수집(--grouping brief: 보도자료만)",
        lambda f, s, st, log: collect(f, s, st, log, grouping=grouping),
        argv,
        min_every=600,
    )


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except KeyboardInterrupt:
        print("\n멈췄어요.")
