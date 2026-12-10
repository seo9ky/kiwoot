#!/usr/bin/env python3
"""둥지 리포트 · 정책브리핑(korea.kr) 보도자료 수집: 경제 쪽 부처가 낸 보도자료를 statements에 넣어요(12/10).

왜 따로 있나요
    policy_kr.py가 부르는 공공데이터포털 API는 '정책뉴스'(정책브리핑 편집진의 기사)만 줘요. 하루 11건쯤이고
    오후에 올라와요. 부처가 아침부터 내는 보도자료는 그 API로 오지 않아서(12/10 확인), 공개 목록 화면에서 받아요.

받는 곳: https://www.korea.kr/briefing/pressReleaseList.do (공개 화면, 키 없음)
    - 부처마다(repCodeType · repCode) 날짜 범위로 묻고, 한 쪽에 20건이라 쪽(pageIndex)을 넘겨요.
    - 목록의 제목 · 앞부분(lead) · 날짜 · 부처만 써요. 본문 화면은 첨부 파일 보기라 글이 거의 없어요.
    - 화면 모양이 바뀌면 0건이 나와요. 그때는 parse_list를 고쳐요.

받는 부처(가안, 12/10 석이): 경제 · 산업 · 금융 쪽 일곱 곳. 보도자료가 하루 수십 ~ 수백 건이라
    모두 받으면 분류(Claude API) 비용이 커서 좁혀 뒀어요. 부처 코드는 정책브리핑 상세검색의 값이에요.

넣는 모양: source='policy_kr'(화면의 출처 이름 '정책브리핑'을 같이 써요), source_ref='press-<newsId>'
           (정책뉴스 번호와 섞이지 않게), speaker=부처 이름, actor='kr_gov', 원문=제목 + 앞부분.
           게시 시각: 목록에는 날짜만 있어요. 오늘 글은 가져온 시각으로 둬요(watch가 30분마다 불러서 30분 안쪽 오차).
           지난날 글은 그날 09:00(한국시간)으로 둬요(추정).

쓰는 법 (저장소 맨 위에서, 키를 받은 관리자 컴퓨터. 이 수집기는 키가 없어도 되지만 DB에 넣을 때 .env를 읽어요)
    uv run python -m report.collect.press_kr --dry-run           건수만(DB에 안 넣음)
    uv run python -m report.collect.press_kr                     DB의 가장 새 보도자료 날부터 오늘까지(처음엔 오늘만)
    uv run python -m report.collect.press_kr --from 2026-12-09   그날부터 다시

화면에는 날짜, 부처, 건수만 찍어요. 원문은 찍지 않아요.
"""
from __future__ import annotations

import datetime as dt
import html
import re
import sys
import urllib.parse
from html.parser import HTMLParser
from typing import Callable, Dict, List, Optional, Tuple

from report.collect.feeds import KST, Fetch, get_ok, iso, now_utc, role_for, run_cli

BASE = "https://www.korea.kr"
LIST_URL = f"{BASE}/briefing/pressReleaseList.do"
VIEW_URL = f"{BASE}/briefing/pressReleaseView.do"
SOURCE = "policy_kr"
REF_PREFIX = "press-"
PAGE_SIZE = 20  # 목록 한 쪽의 건수(12/10 화면 기준)
MAX_PAGES = 10  # 부처 하나 · 한 번에 넘길 쪽 수 상한
PAST_HOUR = 9  # 지난날 글의 게시 시각(한국시간, 추정)
HEADERS = {"User-Agent": "kiwoot-report/1.0 (+https://kiwoot.vercel.app)"}

# (repCodeType, repCode, 부처 이름). 가안(12/10): 경제 · 산업 · 금융 쪽.
DEPTS: List[Tuple[str, str, str]] = [
    ("A", "A00015", "산업통상부"),
    ("A", "A00041", "재정경제부"),
    ("C", "C00003", "금융위원회"),
    ("A", "A00033", "과학기술정보통신부"),
    ("A", "A00006", "국토교통부"),
    ("A", "A00019", "기후에너지환경부"),
    ("C", "C00001", "공정거래위원회"),
]

_NEWS_ID = re.compile(r"pressReleaseView\.do\?[^\"']*newsId=(\d+)")
_DATE = re.compile(r"(\d{4})[.\-](\d{1,2})[.\-](\d{1,2})")


class _ListParser(HTMLParser):
    """목록 화면 → [{news_id, title, lead, date, dept}].

    한 건의 모양(12/10): <a href="...pressReleaseView.do?newsId=N..."><span class="text"><strong>제목</strong>
    <span class="lead">앞부분</span><span class="source"><span>날짜</span><span>부처</span></span></span></a>
    """

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.items: List[Dict[str, str]] = []
        self._cur: Optional[Dict[str, object]] = None
        self._field: Optional[str] = None  # 지금 글자를 모으는 칸
        self._depth = 0  # 칸 안의 span 깊이
        self._in_source = False
        self._source_depth = 0

    def handle_starttag(self, tag: str, attrs: List[Tuple[str, Optional[str]]]) -> None:
        a = dict(attrs)
        if tag == "a":
            m = _NEWS_ID.search(a.get("href") or "")
            if m:
                self._cur = {"news_id": m.group(1), "title": [], "lead": [], "source": []}
            return
        if self._cur is None:
            return
        cls = (a.get("class") or "").split()
        if tag == "strong" and self._field is None and not self._in_source:
            self._field, self._depth = "title", 0
        elif tag == "span" and "lead" in cls:
            self._field, self._depth = "lead", 0
        elif tag == "span" and "source" in cls:
            self._in_source, self._source_depth = True, 0
        elif tag == "span" and self._in_source:
            self._source_depth += 1
            self._cur["source"].append([])  # type: ignore[union-attr]
        elif tag == "span" and self._field == "lead":
            self._depth += 1
        elif tag in ("br", "p") and self._field == "lead":
            self._cur["lead"].append("\n")  # type: ignore[union-attr]

    def handle_endtag(self, tag: str) -> None:
        if self._cur is None:
            return
        if tag == "a":
            self._finish()
        elif tag == "strong" and self._field == "title":
            self._field = None
        elif tag == "span" and self._field == "lead":
            if self._depth == 0:
                self._field = None
            else:
                self._depth -= 1
        elif tag == "span" and self._in_source:
            if self._source_depth == 0:
                self._in_source = False
            else:
                self._source_depth -= 1

    def handle_data(self, data: str) -> None:
        if self._cur is None:
            return
        if self._in_source and self._cur["source"]:
            self._cur["source"][-1].append(data)  # type: ignore[index]
        elif self._field:
            self._cur[self._field].append(data)  # type: ignore[union-attr]

    def _finish(self) -> None:
        cur, self._cur = self._cur, None
        self._field, self._in_source = None, False
        if not cur:
            return
        parts = ["".join(p).strip() for p in cur["source"]]  # type: ignore[union-attr]
        parts = [p for p in parts if p]
        title = _clean("".join(cur["title"]))  # type: ignore[arg-type]
        if not title or len(parts) < 2:
            return  # 목록의 한 건이 아닌 링크(인기 뉴스 등)
        self.items.append({
            "news_id": str(cur["news_id"]),
            "title": title,
            "lead": _clean_lead("".join(cur["lead"])),  # type: ignore[arg-type]
            "date": parts[0],
            "dept": parts[1],
        })


def _clean(text: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(text).replace("\xa0", " ")).strip()


def _clean_lead(text: str) -> str:
    lines = [re.sub(r"[ \t\r\f\v]+", " ", ln.replace("\xa0", " ")).strip() for ln in text.split("\n")]
    return "\n".join(ln for ln in lines if ln)


def parse_list(body: bytes) -> List[Dict[str, str]]:
    """목록 화면 HTML → 보도자료 목록(같은 번호는 한 번만)."""
    p = _ListParser()
    p.feed(body.decode("utf-8", errors="replace"))
    p.close()
    seen, out = set(), []
    for it in p.items:
        if it["news_id"] not in seen:
            seen.add(it["news_id"])
            out.append(it)
    return out


def parse_date(value: str) -> Optional[dt.date]:
    m = _DATE.search(value or "")
    return dt.date(int(m.group(1)), int(m.group(2)), int(m.group(3))) if m else None


def list_url(code_type: str, code: str, start: dt.date, end: dt.date, page: int) -> str:
    query = {
        "pageIndex": str(page), "repCodeType": code_type, "repCode": code,
        "startDate": start.isoformat(), "endDate": end.isoformat(), "srchWord": "", "period": "",
    }
    return f"{LIST_URL}?{urllib.parse.urlencode(query)}"


def published_for(day: dt.date, now: dt.datetime) -> dt.datetime:
    """목록에는 날짜만 있어요. 오늘 글은 지금(가져온 시각), 지난날 글은 그날 PAST_HOUR시(한국시간)."""
    if day >= now.astimezone(KST).date():
        return now
    return dt.datetime(day.year, day.month, day.day, PAST_HOUR, tzinfo=KST)


def to_statement(item: Dict[str, str], now: dt.datetime) -> Optional[dict]:
    day = parse_date(item.get("date", ""))
    if day is None or not item.get("title"):
        return None
    published = published_for(day, now)
    text = item["title"] + ("\n\n" + item["lead"] if item.get("lead") else "")
    return {
        "source": SOURCE,
        "source_ref": REF_PREFIX + item["news_id"],
        "speaker": item.get("dept") or "정책브리핑",
        "actor": "kr_gov",
        "published_at": iso(published),
        "original_text": text,
        "url": f"{VIEW_URL}?newsId={item['news_id']}",
        "role": role_for(published),
        "collected_at": iso(now),
    }


def collect(fetch: Fetch, sink, start: Optional[dt.date], log: Callable[[str], None],
            now: Optional[dt.datetime] = None, depts: Optional[List[Tuple[str, str, str]]] = None) -> int:
    """start(없으면 DB의 가장 새 보도자료 날, 그것도 없으면 오늘)부터 오늘까지, 부처마다 받아 넣어요.

    Returns:
        넣은 줄 수(--dry-run이면 0).
    """
    now = now or now_utc()
    today = now.astimezone(KST).date()
    if start is None:
        last = sink.latest("statements", SOURCE, "published_at", {"source_ref": f"like.{REF_PREFIX}*"})
        start = last.astimezone(KST).date() if last else today
    start = min(start, today)
    total = 0
    for code_type, code, name in depts or DEPTS:
        items: List[Dict[str, str]] = []
        for page in range(1, MAX_PAGES + 1):
            got = parse_list(get_ok(fetch, list_url(code_type, code, start, today, page), HEADERS).body)
            fresh = [i for i in got if i["news_id"] not in {x["news_id"] for x in items}]
            items.extend(fresh)
            if len(got) < PAGE_SIZE or not fresh:
                break
        rows = [r for r in (to_statement(i, now) for i in items) if r]
        added = sink.insert("statements", rows)
        log(f"{start}~{today} {name}: 받은 글 {len(items)}개, 넣을 글 {len(rows)}개, 넣음 {added}개")
        total += added
    return total


def main(argv: Optional[List[str]] = None) -> int:
    return run_cli("정책브리핑 보도자료 수집(경제 쪽 부처, 공개 목록 화면)", collect, argv, min_every=600)


if __name__ == "__main__":
    try:
        raise SystemExit(main(sys.argv[1:]))
    except KeyboardInterrupt:
        print("\n멈췄어요.")
