#!/usr/bin/env python3
"""둥지 리포트 · DART 공시 받기: 기간의 공시 목록에서 기획서 범위의 공시만 골라 disclosures에 넣어요.

api_name: DART OpenAPI 공시검색(list.json), 공시서류원본파일(document.xml)
api_url: https://opendart.fss.or.kr/api
checked: 팀원이 12/4 실제 수집에 쓴 스크립트(DART데이터.py)의 요청 칸·응답 칸과 같아요.
         DART 공식 개발가이드와는 대조하지 못했어요(추정). 실제 호출도 이 코드로는 아직 안 해 봤어요.

쓰는 법 (저장소 맨 위에서)
    uv run python -m report.disclosure.dart --from 2026-12-01 --to 2026-12-08 --dry-run   건수만(DART는 불러요, DB에 안 써요)
    uv run python -m report.disclosure.dart --from 2026-12-01 --to 2026-12-08             넣기

지키는 것
    - 키는 맨 위 .env의 DART_API_KEY. 주소에 키가 들어가서, 오류 문구와 기록에 주소를 찍지 않아요.
    - 공시 접수 시각은 목록에 없어요. 날짜만 알아서 time_precision='date', disclosed_at은 그날 한국시간 0시예요.
    - 종목은 섹터 DB(stocks.csv)의 국내 종목만. 종목코드를 코드에 적지 않아요.
    - 원문 글은 DB에 넣지 않아요. 해석할 때(explain.py)만 document_text()로 받아요.
    - 화면에는 건수만 찍어요.
"""
from __future__ import annotations

import argparse
import datetime as dt
import io
import json
import time
import urllib.parse
import zipfile
from collections import Counter
from typing import Callable, Dict, Iterator, List, Mapping, Optional, Sequence, Tuple

from report.common import Rest, load_root_env, need
from report.disclosure.kinds import dart_kind
from report.disclosure.net import Fetch, decode, html_to_text, urllib_fetch

API = "https://opendart.fss.or.kr/api"
VIEW_URL = "https://dart.fss.or.kr/dsaf001/main.do?rcpNo="
KEY_ENV = "DART_API_KEY"
MARKETS = ("Y", "K")       # corp_cls: Y 유가증권(코스피), K 코스닥
MAX_SPAN_DAYS = 90         # 회사를 정하지 않은 목록 조회는 3개월까지라 나눠 물어요(팀원 스크립트의 주석 그대로. 추정)
PAGE_COUNT = 100
GAP_SECONDS = 0.25         # 요청 사이(팀원 수집과 같은 값)
STATUS_OK, STATUS_EMPTY = "000", "013"
DOC_SUFFIXES = (".xml", ".html", ".htm")
KST = dt.timezone(dt.timedelta(hours=9))


def split_period(start: dt.date, end: dt.date, max_days: int = MAX_SPAN_DAYS) -> List[Tuple[dt.date, dt.date]]:
    """기간을 max_days 이하 토막으로 나눠요(양 끝 날짜 포함)."""
    if end < start:
        raise ValueError("끝 날짜가 시작 날짜보다 앞이에요")
    out, a = [], start
    while a <= end:
        b = min(a + dt.timedelta(days=max_days - 1), end)
        out.append((a, b))
        a = b + dt.timedelta(days=1)
    return out


def _get(endpoint: str, params: Mapping[str, object], key: str, fetch: Fetch) -> bytes:
    query = urllib.parse.urlencode(dict(params, crtfc_key=key))
    status, body = fetch(f"{API}/{endpoint}?{query}", {})
    if status != 200:
        raise RuntimeError(f"DART {endpoint} 요청 실패(HTTP {status}). 키와 하루 요청 한도를 봐요.")
    return body


def list_filings(start: dt.date, end: dt.date, key: str, fetch: Fetch = urllib_fetch,
                 sleep: Callable[[float], None] = time.sleep) -> Iterator[dict]:
    """기간 안의 공시 목록을 한 줄씩 돌려줘요(코스피 · 코스닥, 모든 쪽).

    Args:
        start: 시작 날짜(포함)
        end: 끝 날짜(포함)
        key: DART 인증키
        fetch: 주소를 받아 주는 함수(시험에서는 가짜)
        sleep: 요청 사이에 쉬는 함수

    Returns:
        DART list.json의 list 항목(dict). 유형은 아직 거르지 않은 것이에요.

    Raises:
        RuntimeError: HTTP 오류이거나 DART가 오류 코드를 줬을 때(주소는 문구에 넣지 않아요).
    """
    for a, b in split_period(start, end):
        for market in MARKETS:
            page = 1
            while True:
                raw = _get("list.json", {
                    "bgn_de": a.strftime("%Y%m%d"), "end_de": b.strftime("%Y%m%d"), "corp_cls": market,
                    "last_reprt_at": "N", "page_no": page, "page_count": PAGE_COUNT,
                }, key, fetch)
                data = json.loads(decode(raw))
                status = str(data.get("status"))
                if status == STATUS_EMPTY:
                    break
                if status != STATUS_OK:
                    raise RuntimeError(f"DART 오류 코드 {status}. 020이면 요청 한도, 010·011이면 키 문제예요.")
                yield from data.get("list") or []
                if page >= int(data.get("total_page") or 1):
                    break
                page += 1
                sleep(GAP_SECONDS)
            sleep(GAP_SECONDS)


def domestic_by_code(stocks: Sequence[dict]) -> Dict[str, dict]:
    """섹터 DB 줄 → {종목코드: 종목}. 국내 종목만."""
    return {s["kiwoom_code"]: s for s in stocks if s["market"] == "국내"}


def disclosed_at(rcept_dt: object) -> str:
    """DART 접수일('YYYYMMDD' 또는 'YYYY-MM-DD') → 그날 한국시간 0시의 UTC 글."""
    digits = "".join(ch for ch in str(rcept_dt) if ch.isdigit())[:8]
    day = dt.datetime.strptime(digits, "%Y%m%d").replace(tzinfo=KST)
    return day.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def to_row(item: Mapping[str, object], stock_by_code: Mapping[str, dict]) -> Tuple[Optional[dict], str]:
    """DART 목록 한 줄 → (disclosures 한 줄 또는 None, 유형 또는 뺀 까닭).

    Args:
        item: list.json 항목(stock_code, report_nm, rcept_no, rcept_dt)
        stock_by_code: domestic_by_code()의 결과

    Returns:
        넣을 줄이면 (줄, 유형 이름). 빼면 (None, '우리 종목 아님' · '범위 밖 유형' · '번호 없음' · '날짜 모양').
    """
    stock = stock_by_code.get(str(item.get("stock_code") or "").strip())
    if stock is None:
        return None, "우리 종목 아님"
    kind = dart_kind(item.get("report_nm"))
    if kind is None:
        return None, "범위 밖 유형"
    ref = str(item.get("rcept_no") or "").strip()
    if not ref.isdigit():
        return None, "번호 없음"
    try:
        when = disclosed_at(item.get("rcept_dt"))
    except ValueError:
        return None, "날짜 모양"
    return {
        "source": "dart",
        "source_ref": ref,
        "stock_id": stock["id"],
        "disclosed_at": when,
        "time_precision": "date",
        "kind": kind[0],
        "title": " ".join(str(item.get("report_nm") or "").split()),
        "url": VIEW_URL + ref,
        "is_correction": kind[1],
    }, kind[0]


def document_text(rcept_no: str, key: str, fetch: Fetch = urllib_fetch) -> str:
    """공시 원문(document.xml, zip)을 받아 글로 돌려줘요. DB에는 넣지 않아요.

    Args:
        rcept_no: 접수번호
        key: DART 인증키
        fetch: 주소를 받아 주는 함수

    Returns:
        zip 안 문서들의 글(태그를 뗀 것)을 빈 줄로 이은 것.

    Raises:
        RuntimeError: zip이 아니거나(대개 DART 오류 답) 문서가 없을 때.
    """
    raw = _get("document.xml", {"rcept_no": rcept_no}, key, fetch)
    buffer = io.BytesIO(raw)
    if not zipfile.is_zipfile(buffer):
        raise RuntimeError("DART 원문이 zip이 아니에요(없는 번호이거나 요청 한도일 수 있어요).")
    texts = []
    with zipfile.ZipFile(buffer) as z:
        for name in z.namelist():
            if name.lower().endswith(DOC_SUFFIXES):
                text = html_to_text(decode(z.read(name)))
                if text:
                    texts.append(text)
    if not texts:
        raise RuntimeError("DART 원문 zip에 문서가 없어요.")
    return "\n\n".join(texts)


def collect(start: dt.date, end: dt.date, key: str, stocks: Sequence[dict], fetch: Fetch = urllib_fetch,
            sleep: Callable[[float], None] = time.sleep) -> Tuple[List[dict], Counter]:
    """기간의 공시를 받아 넣을 줄과 건수 집계를 만들어요(접수번호가 겹치면 한 번만)."""
    by_code = domestic_by_code(stocks)
    rows: Dict[str, dict] = {}
    tally: Counter = Counter()
    for item in list_filings(start, end, key, fetch, sleep):
        row, why = to_row(item, by_code)
        if row is None:
            tally[("뺌", why)] += 1
        elif row["source_ref"] not in rows:
            rows[row["source_ref"]] = row
            tally[("넣음", why)] += 1
    return sorted(rows.values(), key=lambda r: (r["disclosed_at"], r["source_ref"])), tally


def main(argv: Optional[List[str]] = None) -> int:
    from report.kiwoom.load_daily import read_stocks

    p = argparse.ArgumentParser(description="DART 공시 받기")
    p.add_argument("--from", dest="start", required=True, type=dt.date.fromisoformat, help="시작 날짜 YYYY-MM-DD")
    p.add_argument("--to", dest="end", required=True, type=dt.date.fromisoformat, help="끝 날짜 YYYY-MM-DD")
    p.add_argument("--dry-run", action="store_true", help="DART는 부르지만 DB에 안 써요")
    args = p.parse_args(argv)

    load_root_env()
    rows, tally = collect(args.start, args.end, need(KEY_ENV), read_stocks())
    print(f"DART {args.start} ~ {args.end}: 넣을 공시 {len(rows)}건")
    for (what, why), n in sorted(tally.items()):
        print(f"  {what} · {why} {n}")
    if args.dry_run:
        print("DB에 쓰지 않았어요(--dry-run)")
        return 0
    Rest.from_env().upsert("disclosures", rows, on_conflict="source,source_ref")
    print(f"DB에 넣었어요: {len(rows)}건(이미 있던 줄은 같은 값으로 덮어써요. AI 해석 칸은 그대로예요)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
