#!/usr/bin/env python3
"""둥지 리포트 · 정책브리핑(korea.kr) 보도자료 수집: 경제 쪽 부처가 낸 보도자료를 statements에 넣어요(12/10).

왜 따로 있나요
    policy_kr.py가 부르는 공공데이터포털 API는 '정책뉴스'(정책브리핑 편집진의 기사)만 줘요. 하루 11건쯤이고
    오후에 올라와요. 부처가 아침부터 내는 보도자료는 그 API로 오지 않아서(12/10 확인), 공개 목록 화면에서 받아요.

받는 곳: https://www.korea.kr/briefing/pressReleaseList.do (공개 화면, 키 없음)
    - 부처마다(repCodeType · repCode) 날짜 범위로 묻고, 한 쪽에 20건이라 쪽(pageIndex)을 넘겨요.
    - 목록에서 제목 · 앞부분(lead) · 날짜 · 부처를 받아요. 목록의 앞부분은 말줄임('...')으로 끝나요.
    - 본문(12/10 도연): 원문이 중간에 끊기면 안 돼서, 새로 넣을 글만 본문 화면을 한 번 더 받아요.
      본문 화면은 첨부 문서를 쪽마다 HTML로 바꿔 둔 '문서 보기' 틀이에요(틀 주소의 fn · rs → <fn>.xml의 쪽 수
      → <fn>.files/<쪽>.html). 쪽마다 문단 글자만 모아 이어요. 글자는 고치지 않아요.
      앞은 목록의 앞부분이 시작하는 자리부터(머리 표 '보도자료 · 보도시점 · 배포'는 뺌), 뒤는 '담당 부서' 표 앞까지예요
      (담당자 이름 · 전화번호 표와 그 뒤 붙임 문서는 넣지 않아요. 화면의 '실제 게시물 열기'에서 봐요).
      본문을 못 받으면(틀이 없음 · 화면 모양이 바뀜 · 응답 오류) 전처럼 목록의 앞부분을 넣어요.
      정책브리핑 화면의 안내: 글자는 공공누리 제1유형(출처표시). 옮겨 싣는 쓰임은 준법 검토 필요예요.
    - 화면 모양이 바뀌면 0건이 나와요. 그때는 parse_list를 고쳐요.

받는 부처(가안, 12/10 석이): 경제 · 산업 · 금융 쪽 일곱 곳. 보도자료가 하루 수십 ~ 수백 건이라
    모두 받으면 분류(Claude API) 비용이 커서 좁혀 뒀어요. 부처 코드는 정책브리핑 상세검색의 값이에요.

넣는 모양: source='policy_kr'(화면의 출처 이름 '정책브리핑'을 같이 써요), source_ref='press-<newsId>'
           (정책뉴스 번호와 섞이지 않게), speaker=부처 이름, actor='kr_gov', 원문=제목 + 앞부분.
           게시 시각(12/12): 목록에는 날짜만 있어서, 새로 넣을 글은 본문 화면의 'datePublished'(초까지)를 써요.
           목록의 날짜와 같은 날(한국시간)이고 지금보다 앞일 때만 믿어요. 못 읽으면 전처럼 오늘 글은 가져온 시각,
           지난날 글은 그날 09:00(한국시간, 추정)으로 둬요. 12/11 저녁 맥이 잠든 사이 18시에 올라온 글 세 건이
           다음 날 '09:00'으로 들어가 24시간이 지난 글로 보여 둥지가 열리지 않은 일이 있었어요.

쓰는 법 (저장소 맨 위에서, 키를 받은 관리자 컴퓨터. 이 수집기는 키가 없어도 되지만 DB에 넣을 때 .env를 읽어요)
    uv run python -m report.collect.press_kr --dry-run           건수만(DB에 안 넣음)
    uv run python -m report.collect.press_kr                     DB의 가장 새 보도자료 날부터 오늘까지(처음엔 오늘만)
    uv run python -m report.collect.press_kr --from 2026-12-09   그날부터 다시
    uv run python -m report.collect.press_kr --refill --dry-run  앞부분만 들어온 글이 몇 개인지, 본문을 받을 수 있는지만
    uv run python -m report.collect.press_kr --refill            앞부분만 들어온 글의 원문을 전체 본문으로 채워요
                                                                 (말줄임으로 끝나는 보도자료만, 원문 칸을 덮어써요)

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

MAX_BODY_PAGES = 40  # 본문 문서 한 건에서 받을 쪽 수 상한
# 본문의 끝: 아래 모양의 문단부터는 담당자 표 · 붙임 문서라 넣지 않아요(12/10 실제 보도자료 25건으로 본 모양, 가안).
#   담당자 표의 머리 칸: '담당 부서' · '담당부서' · '담당' · '담당자' · '책임자'
#   붙임 문서의 머리: '참고' · '붙임 1' · '별첨 2'처럼 그 말(과 번호)만 있는 짧은 문단
_END_TABLE = re.compile(r"^(담당부서|담당|담당자|책임자)$|^담당부서")
_END_ANNEX = re.compile(r"^[\[<(【]?(참고|붙임|별첨)\d*[\]>)】]?$")
HEAD_SCAN = 14  # 본문의 시작은 앞쪽 이만큼의 문단 안에서만 찾아요
# 머리 표의 칸: '보도자료' · '보도참고자료' · '보도시점' · '배포'와 날짜 · 시각 · '< 12.10.(목) 석간 >' 같은 줄
_HEAD_CELL = re.compile(r"^(보도(참고)?자료|보도시점|배포(일시)?|[<(]?\d{2,4}[.\d()월화수목금토일:,~<>석조간이후부터]*[>)]?)$")
# 전화번호만 있는 문단. 끝을 자른 뒤에도 남아 있으면 담당자 표를 못 알아본 것이라 그 본문은 쓰지 않아요.
_PHONE_ONLY = re.compile(r"^[(（\s]*\d{2,4}[-‒–]\d{3,4}[-‒–]\d{4}[)）\s]*$")
_VIEWER = re.compile(r"/docViewer/iframe_skin/doc\.html\?fn=([0-9A-Za-z]+)&(?:amp;)?rs=(/docViewer/result/[0-9A-Za-z./_-]+)")
_PAGE_CNT = re.compile(r"<filespage_cnt>\s*(\d+)\s*</filespage_cnt>")
_PARA = re.compile(r"<(?:p|td)\b[^>]*>(.*?)(?=</p>|<p\b|<table|</td>)", re.S | re.I)
_ANY_TAG = re.compile(r"<[^>]+>")
_SENTENCE_END = ".?!。”’\"'」』)]>:;"
_CUT_END = re.compile(r"(\.{3,}|…)\s*$")

_PUBLISHED = re.compile(r'"datePublished"\s*:\s*"([^"]+)"')  # 본문 화면 머리의 구조화 정보(12/12 화면 기준)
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


def view_published(view: Optional[str], day: Optional[dt.date], now: dt.datetime) -> Optional[dt.datetime]:
    """본문 화면의 게시 시각(datePublished). 목록의 날짜와 같은 날(한국시간)이고 지금보다 앞일 때만, 아니면 None."""
    m = _PUBLISHED.search(view or "")
    if not m:
        return None
    try:
        t = dt.datetime.fromisoformat(m.group(1).strip())
    except ValueError:
        return None
    if t.tzinfo is None:
        t = t.replace(tzinfo=KST)
    if t > now or (day is not None and t.astimezone(KST).date() != day):
        return None
    return t


def get_view(fetch: Fetch, news_id: str) -> Optional[str]:
    """본문 화면 HTML. 받지 못하면 None."""
    try:
        return get_ok(fetch, f"{VIEW_URL}?newsId={news_id}", HEADERS).body.decode("utf-8", errors="replace")
    except (RuntimeError, OSError, ValueError):
        return None


def page_paragraphs(page_html: str) -> List[str]:
    """문서 보기의 한 쪽 HTML → 문단 글자 목록(글자는 그대로, 빈 문단은 뺌)."""
    out = []
    for m in _PARA.finditer(page_html):
        t = html.unescape(_ANY_TAG.sub("", m.group(1))).replace("\xa0", " ")
        t = re.sub(r"[ \t\r\n\f\v]+", " ", t).strip()
        if t:
            out.append(t)
    return out


def join_pages(pages: List[List[str]]) -> List[str]:
    """쪽마다의 문단을 하나로 이어요. 문장이 쪽 끝에서 끊긴 문단은 다음 쪽 첫 문단과 붙여요."""
    out: List[str] = []
    for paras in pages:
        for i, p in enumerate(paras):
            if i == 0 and out and out[-1][-1] not in _SENTENCE_END:
                out[-1] = out[-1] + " " + p
            else:
                out.append(p)
    return out


def _squash(text: str) -> str:
    return re.sub(r"\s+", "", text)


def is_end(para: str) -> bool:
    """담당자 표나 붙임 문서가 시작하는 문단인지."""
    q = _squash(para)
    return bool(_END_TABLE.search(q) or _END_ANNEX.search(q))


def trim_body(paras: List[str], lead: str, title: str = "") -> List[str]:
    """앞: 목록의 앞부분이 시작하는 문단부터(못 찾으면 처음부터). 뒤: 담당자 표 · 붙임 문서 앞까지."""
    for i, p in enumerate(paras):
        if is_end(p):
            paras = paras[:i]
            break
    # 목록의 앞부분, 그다음 제목의 첫머리와 같은 글로 시작하는 문단을 찾아요(문단이 짧으면 그 문단으로 시작하는지).
    for start in (lead, title):
        key = _squash(_CUT_END.sub("", start or ""))
        if not key:
            continue
        for i, p in enumerate(paras[:HEAD_SCAN]):
            q = _squash(p)
            if q.startswith(key[:12]) or (len(q) >= 4 and key.startswith(q)):
                return paras[i:]
    # 못 찾으면 머리 표의 칸('보도자료' · '보도시점' · '배포'와 그 날짜)만 앞에서 걷어 내요.
    last = -1
    for i, p in enumerate(paras[:HEAD_SCAN]):
        if _HEAD_CELL.match(_squash(p)):
            last = i
    return paras[last + 1:]


def fetch_body(fetch: Fetch, news_id: str, lead: str = "", title: str = "",
               view: Optional[str] = None) -> Optional[str]:
    """보도자료 한 건의 본문 글자. 받지 못하면 None(부르는 쪽이 목록의 앞부분을 써요).

    view: 이미 받은 본문 화면 HTML(없으면 여기서 받아요).
    """
    try:
        if view is None:
            view = get_ok(fetch, f"{VIEW_URL}?newsId={news_id}", HEADERS).body.decode("utf-8", errors="replace")
        m = _VIEWER.search(view)
        if not m:
            return None
        fn, rs = m.group(1), m.group(2)
        meta = get_ok(fetch, f"{BASE}{rs}/{fn}.xml", HEADERS).body.decode("utf-8", errors="replace")
        cnt = _PAGE_CNT.search(meta)
        pages = min(int(cnt.group(1)) if cnt else 1, MAX_BODY_PAGES)
        got: List[List[str]] = []
        for n in range(1, pages + 1):
            page = get_ok(fetch, f"{BASE}{rs}/{fn}.files/{n}.html", HEADERS).body.decode("utf-8", errors="replace")
            paras = page_paragraphs(page)
            got.append(paras)
            if any(is_end(p) for p in paras):
                break  # 담당자 표 · 붙임이 나온 쪽 뒤는 받지 않아요
    except (RuntimeError, OSError, ValueError):
        return None
    body = trim_body(join_pages(got), lead, title)
    if any(_PHONE_ONLY.match(p) for p in body):
        return None  # 담당자 표를 못 알아본 글: 전화번호가 섞이지 않게 본문을 쓰지 않아요
    return "\n".join(body) if body else None


def with_title(title: str, body: str) -> str:
    """제목 + 본문. 본문 첫 문단이 제목과 같은 글이면 한 번만 둬요."""
    paras = body.split("\n")
    if paras and _squash(paras[0]) == _squash(title):
        paras = paras[1:]
    return title + ("\n\n" + "\n".join(paras) if paras else "")


def is_cut(text: str) -> bool:
    """원문이 말줄임으로 끝나는지(목록의 앞부분만 들어온 글)."""
    return bool(_CUT_END.search(text or ""))


def to_statement(item: Dict[str, str], now: dt.datetime, body: Optional[str] = None,
                 published: Optional[dt.datetime] = None) -> Optional[dict]:
    """published: 본문 화면에서 읽은 게시 시각(없으면 published_for의 추정)."""
    day = parse_date(item.get("date", ""))
    if day is None or not item.get("title"):
        return None
    published = published or published_for(day, now)
    if body:
        text = with_title(item["title"], body)
    else:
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
        # 이미 DB에 있는 글은 본문을 다시 받지 않아요(넣기는 '있으면 건너뛰기'라 어차피 안 바뀌어요).
        known = sink.known_refs("statements", SOURCE, [REF_PREFIX + i["news_id"] for i in items]) \
            if hasattr(sink, "known_refs") else set()
        rows, full, timed = [], 0, 0
        for i in items:
            body = published = None
            if REF_PREFIX + i["news_id"] not in known:
                view = get_view(fetch, i["news_id"])
                if view is not None:
                    body = fetch_body(fetch, i["news_id"], i.get("lead", ""), i.get("title", ""), view=view)
                    published = view_published(view, parse_date(i.get("date", "")), now)
            full += 1 if body else 0
            timed += 1 if published else 0
            row = to_statement(i, now, body, published)
            if row:
                rows.append(row)
        added = sink.insert("statements", rows)
        log(f"{start}~{today} {name}: 받은 글 {len(items)}개, 넣을 글 {len(rows)}개"
            f"(본문 받음 {full}개 · 게시 시각 받음 {timed}개), 넣음 {added}개")
        total += added
    return total


def refill(fetch: Fetch, sink, log: Callable[[str], None], dry: bool = False) -> int:
    """앞부분만 들어온 보도자료(원문이 말줄임으로 끝남)의 원문을 전체 본문으로 채워요.

    원문 칸을 덮어쓰는 일이라 관리자가 시킬 때만 돌려요. 우리말 칸(korean_text)이 원문과 같은 글이면 같이 채워요.
    요약 · 분류 · 둥지는 건드리지 않아요. 원문은 찍지 않고 번호와 글자 수만 찍어요.

    Returns:
        채운 줄 수(dry면 채울 수 있는 줄 수).
    """
    rows = sink.rows("statements", {
        "select": "source_ref,original_text,korean_text", "source": f"eq.{SOURCE}",
        "source_ref": f"like.{REF_PREFIX}*", "order": "published_at.desc", "limit": "1000",
    })
    cut = [r for r in rows if is_cut(r.get("original_text") or "")]
    log(f"보도자료 {len(rows)}개 가운데 앞부분만 들어온 글 {len(cut)}개")
    done = 0
    for r in cut:
        old = r["original_text"]
        title, _, lead = old.partition("\n\n")
        body = fetch_body(fetch, r["source_ref"][len(REF_PREFIX):], lead, title)
        if not body:
            log(f"  {r['source_ref']}: 본문을 받지 못함(그대로 둠)")
            continue
        new = with_title(title, body)
        if len(new) <= len(old):
            log(f"  {r['source_ref']}: 받은 본문이 더 길지 않음(그대로 둠)")
            continue
        values = {"original_text": new}
        if (r.get("korean_text") or "") == old:
            values["korean_text"] = new
        if not dry:
            sink.update_text("statements", SOURCE, r["source_ref"], values)
        log(f"  {r['source_ref']}: {len(old)}자 → {len(new)}자" + (" (보기만)" if dry else ""))
        done += 1
    return done


def main(argv: Optional[List[str]] = None) -> int:
    args = list(argv or [])
    if "--refill" in args:
        from report.common import load_root_env
        from report.collect.feeds import Sink, urllib_fetch
        load_root_env()  # 다른 수집 명령(run_cli)처럼 맨 위 .env를 먼저 읽어요. 12/10: 이 줄이 빠져 키를 못 찾았어요.
        n = refill(urllib_fetch, Sink.from_env(), print, dry="--dry-run" in args)
        print(f"{'채울 수 있는' if '--dry-run' in args else '채운'} 글 {n}개")
        return 0
    return run_cli("정책브리핑 보도자료 수집(경제 쪽 부처, 공개 목록 화면)", collect, argv, min_every=600)


if __name__ == "__main__":
    try:
        raise SystemExit(main(sys.argv[1:]))
    except KeyboardInterrupt:
        print("\n멈췄어요.")
