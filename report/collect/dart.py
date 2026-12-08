#!/usr/bin/env python3
"""둥지 리포트 · DART 공시 수집: 우리 국내 종목의 공시 목록을 disclosures에 넣어요(12/8).

api_name: OpenDART 공시검색(list.json)
api_url:  GET https://opendart.fss.or.kr/api/list.json?crtfc_key=&bgn_de=YYYYMMDD&end_de=YYYYMMDD&page_no=&page_count=100
checked:  12/8 OpenDART 개발가이드(DS001 · 2019001)로 확인. 회사를 정하지 않으면(corp_code 없음) 기간은 3개월까지,
          쪽마다 100개까지. 결과 코드 000 정상 · 013 자료 없음 · 020 요청 한도 초과(보통 하루 2만 번).

쓰는 법 (저장소 맨 위에서, 석이 컴퓨터)
    uv run python -m report.collect.dart --dry-run
    uv run python -m report.collect.dart
    uv run python -m report.collect.dart --from 2026-11-01
    uv run python -m report.collect.dart --every 1800

필요한 값(.env): DART_API_KEY(OpenDART 인증키 40자), NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY

넣는 모양: 우리 국내 종목(키움 코드 6자리)과 stock_code가 맞는 공시만. source='dart', source_ref=접수번호(rcept_no),
           title=보고서명, filed_at=접수일 한국시간 0시(목록에 시각이 없어요), url=DART 공시 보기 주소.
           공시 본문은 받지 않아요(사실만 옮기고, 제목과 원문 주소만 둬요).
DB 변경 30번(disclosures)이 먼저 필요해요. 화면에는 날짜 · 건수만 찍어요.
"""
from __future__ import annotations

import datetime as dt
import sys
import time
import urllib.parse
from typing import Callable, Dict, List, Optional

from report.collect.feeds import KST, Fetch, get_ok, iso, now_utc, run_cli
from report.common import need

API_URL = "https://opendart.fss.or.kr/api/list.json"
VIEW_URL = "https://dart.fss.or.kr/dsaf001/main.do?rcpNo={}"
SOURCE = "dart"
PAGE = 100
MAX_SPAN = 90  # 회사를 정하지 않으면 3개월까지
FIRST_DAYS = 60  # 종목 시트 '관련 공시'가 60일을 보여요


def to_row(item: dict, stock_id: str, collected_at: str) -> dict:
    day = dt.datetime.strptime(item["rcept_dt"], "%Y%m%d").replace(tzinfo=KST)
    return {
        "source": SOURCE,
        "source_ref": item["rcept_no"],
        "stock_id": stock_id,
        "company": item.get("corp_name", "").strip(),
        "title": " ".join(item.get("report_nm", "").split()),
        "filed_at": iso(day),
        "url": VIEW_URL.format(item["rcept_no"]),
        "collected_at": collected_at,
    }


def list_page(fetch: Fetch, key: str, bgn: dt.date, end: dt.date, page: int) -> dict:
    query = urllib.parse.urlencode({
        "crtfc_key": key, "bgn_de": bgn.strftime("%Y%m%d"), "end_de": end.strftime("%Y%m%d"),
        "page_no": str(page), "page_count": str(PAGE),
    })
    body = get_ok(fetch, f"{API_URL}?{query}").json() or {}
    status = str(body.get("status", ""))
    if status == "013":
        return {"list": [], "total_page": 0}
    if status != "000":
        # 키는 넣지 않고 결과 코드와 문구만
        raise RuntimeError(f"DART 오류 {status}: {body.get('message', '')}")
    return body


def collect(fetch: Fetch, sink, start: Optional[dt.date], log: Callable[[str], None],
            key: Optional[str] = None, today: Optional[dt.date] = None, pause: float = 0.1) -> int:
    key = key or need("DART_API_KEY")
    today = today or now_utc().astimezone(KST).date()
    if start is None:
        last = sink.latest("disclosures", SOURCE, "filed_at")
        start = last.astimezone(KST).date() if last else today - dt.timedelta(days=FIRST_DAYS)
    codes: Dict[str, str] = sink.stock_codes("국내")
    total = 0
    bgn = start
    while bgn <= today:
        end = min(today, bgn + dt.timedelta(days=MAX_SPAN - 1))
        seen = 0
        rows: List[dict] = []
        page, pages = 1, 1
        while page <= pages:
            body = list_page(fetch, key, bgn, end, page)
            pages = int(body.get("total_page") or 0)
            items = body.get("list") or []
            seen += len(items)
            collected = iso(now_utc())
            rows += [to_row(i, codes[i["stock_code"]], collected)
                     for i in items if (i.get("stock_code") or "").strip() in codes]
            page += 1
            time.sleep(pause)
        added = sink.insert("disclosures", rows)
        log(f"{bgn}~{end}: 공시 {seen}개 가운데 우리 종목 {len(rows)}개, 넣음 {added}개")
        total += added
        bgn = end + dt.timedelta(days=1)
    return total


def main(argv: Optional[List[str]] = None) -> int:
    return run_cli("DART 공시 수집(우리 국내 종목만)", collect, argv, min_every=600)


if __name__ == "__main__":
    try:
        raise SystemExit(main(sys.argv[1:]))
    except KeyboardInterrupt:
        print("\n멈췄어요.")
