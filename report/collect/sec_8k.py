#!/usr/bin/env python3
"""둥지 리포트 · SEC 8-K 수집: 우리 해외 종목(미국 상장)의 8-K 공시 목록을 disclosures에 넣어요(12/8).

api_name: SEC EDGAR(키 없음, 부르는 쪽 이름 · 이메일을 User-Agent에 적어요)
api_url:  GET https://www.sec.gov/files/company_tickers.json          (티커 → CIK)
          GET https://data.sec.gov/submissions/CIK##########.json      (회사마다 최근 공시 목록)
checked:  12/8 SEC 'Accessing EDGAR Data' 안내와 실제 응답으로 칸 확인. 초당 10번까지(넘으면 IP를 막을 수 있어요).

쓰는 법 (저장소 맨 위에서, 석이 컴퓨터)
    uv run python -m report.collect.sec_8k --dry-run
    uv run python -m report.collect.sec_8k
    uv run python -m report.collect.sec_8k --from 2026-11-01
    uv run python -m report.collect.sec_8k --every 3600

필요한 값(.env): SEC_USER_AGENT(예: 'Kiwoot 이메일주소'. 이메일은 .env에만 두고 코드 · 대화에 적지 않아요),
               NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY

넣는 모양: 우리 해외 종목(키움 코드 = 티커)과 SEC 티커가 맞는 회사만, 양식이 8-K · 8-K/A인 것만.
           source='sec', source_ref=접수번호(accession number), title='8-K Item 2.02, 9.01'처럼 양식과 항목,
           items=항목 번호 목록, filed_at=접수일(filingDate) 미국 동부 0시(가안), url=본문 문서 주소.
           외국 회사(ADR)는 8-K 대신 6-K를 내서 대개 0건이에요.
           한 번 돌 때 회사마다 한 번(우리 해외 종목 548개 가운데 SEC에 있는 회사), 초당 8번 안으로 불러요.
DB 변경 30번(disclosures)이 먼저 필요해요. 화면에는 건수만 찍어요.
"""
from __future__ import annotations

import datetime as dt
import sys
import time
from typing import Callable, Dict, List, Optional, Tuple
from zoneinfo import ZoneInfo

from report.collect.feeds import KST, Fetch, get_ok, iso, now_utc, run_cli
from report.common import need

TICKERS_URL = "https://www.sec.gov/files/company_tickers.json"
SUBMISSIONS_URL = "https://data.sec.gov/submissions/CIK{:010d}.json"
DOC_URL = "https://www.sec.gov/Archives/edgar/data/{}/{}/{}"
SOURCE = "sec"
FORMS = {"8-K", "8-K/A"}
PAUSE = 0.125  # 초당 8번
FIRST_DAYS = 60  # 종목 시트 '관련 공시'가 60일을 보여요
ET_ZONE = ZoneInfo("America/New_York")


def norm_ticker(t: str) -> str:
    """키움 'BRK.B' · SEC 'BRK-B'를 같게."""
    return t.strip().upper().replace(".", "-")


def ticker_map(body: dict) -> Dict[str, int]:
    """company_tickers.json → {티커: CIK}."""
    out: Dict[str, int] = {}
    for row in (body or {}).values():
        if isinstance(row, dict) and row.get("ticker") and row.get("cik_str") is not None:
            out.setdefault(norm_ticker(row["ticker"]), int(row["cik_str"]))
    return out


def recent_8k(sub: dict, since: dt.date) -> List[dict]:
    """submissions JSON의 filings.recent(칸마다 같은 길이의 목록) → since 뒤의 8-K 줄 목록."""
    recent = ((sub or {}).get("filings") or {}).get("recent") or {}
    forms = recent.get("form") or []
    out = []
    for i, form in enumerate(forms):
        if form not in FORMS:
            continue
        filed = dt.date.fromisoformat(recent["filingDate"][i])
        if filed < since:
            continue
        out.append({
            "form": form,
            "accession": recent["accessionNumber"][i],
            "filing_date": filed,
            "items": [x.strip() for x in (recent.get("items") or [""] * len(forms))[i].split(",") if x.strip()],
            "doc": (recent.get("primaryDocument") or [""] * len(forms))[i],
        })
    return out


def to_row(f: dict, cik: int, stock_id: str, company: str, collected_at: str) -> dict:
    title = f["form"] + (" Item " + ", ".join(f["items"]) if f["items"] else "")
    acc_plain = f["accession"].replace("-", "")
    doc = f["doc"] or f"{f['accession']}.txt"
    filed = dt.datetime.combine(f["filing_date"], dt.time(0), tzinfo=ET_ZONE)
    return {
        "source": SOURCE,
        "source_ref": f["accession"],
        "stock_id": stock_id,
        "company": company,
        "title": title,
        "items": f["items"] or None,
        "filed_at": iso(filed),
        "url": DOC_URL.format(cik, acc_plain, doc),
        "collected_at": collected_at,
    }


def collect(fetch: Fetch, sink, start: Optional[dt.date], log: Callable[[str], None],
            agent: Optional[str] = None, today: Optional[dt.date] = None, pause: float = PAUSE) -> int:
    headers = {"User-Agent": agent or need("SEC_USER_AGENT"), "Accept": "application/json"}
    today = today or now_utc().astimezone(KST).date()
    if start is None:
        last = sink.latest("disclosures", SOURCE, "filed_at")
        start = last.astimezone(ET_ZONE).date() if last else today - dt.timedelta(days=FIRST_DAYS)

    # 1. 우리 해외 종목 가운데 SEC에 있는 회사(같은 CIK는 한 번만)
    ours = {norm_ticker(code): sid for code, sid in sink.stock_codes("해외").items()}
    tickers = ticker_map(get_ok(fetch, TICKERS_URL, headers).json())
    by_cik: Dict[int, Tuple[str, str]] = {}
    for t, sid in sorted(ours.items(), key=lambda kv: kv[1]):
        cik = tickers.get(t)
        if cik is not None:
            by_cik.setdefault(cik, (sid, t))

    # 2. 회사마다 최근 공시 목록에서 8-K만
    rows: List[dict] = []
    for cik, (sid, _t) in by_cik.items():
        time.sleep(pause)
        sub = get_ok(fetch, SUBMISSIONS_URL.format(cik), headers).json() or {}
        collected = iso(now_utc())
        rows += [to_row(f, cik, sid, (sub.get("name") or "").strip(), collected) for f in recent_8k(sub, start)]
    added = sink.insert("disclosures", rows)
    log(f"{start} 뒤: 우리 해외 종목 {len(ours)}개 가운데 SEC 회사 {len(by_cik)}개, 8-K {len(rows)}개, 넣음 {added}개")
    return added


def main(argv: Optional[List[str]] = None) -> int:
    return run_cli("SEC 8-K 수집(우리 해외 종목만)", collect, argv, min_every=1800)


if __name__ == "__main__":
    try:
        raise SystemExit(main(sys.argv[1:]))
    except KeyboardInterrupt:
        print("\n멈췄어요.")
