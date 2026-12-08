#!/usr/bin/env python3
"""둥지 리포트 · SEC 공시 받기: 섹터 DB의 해외 종목마다 8-K를 받아 기획서 범위의 항목만 disclosures에 넣어요.

api_name: SEC EDGAR 회사별 제출 목록(submissions), 티커 → CIK 표(company_tickers.json)
api_url: https://data.sec.gov/submissions/CIK##########.json , https://www.sec.gov/files/company_tickers.json
checked: 제출 목록의 칸(accessionNumber, filingDate, acceptanceDateTime, form, items, primaryDocument)은
         팀원이 12/7 실제 수집한 파일(SEC_disclosure_list.xlsx, 4만 3천 줄)의 칸과 같아요.
         company_tickers.json의 모양은 확인하지 못했어요(추정). 그래서 팀원이 쓴 company_tickers_exchange.json 모양(fields · data)도 읽어요.

쓰는 법 (저장소 맨 위에서)
    uv run python -m report.disclosure.sec --from 2026-12-01 --to 2026-12-08 --dry-run   건수만(SEC는 불러요, DB에 안 써요)
    uv run python -m report.disclosure.sec --from 2026-12-01 --to 2026-12-08             넣기
    uv run python -m report.disclosure.sec --from … --to … --sector N01                  그 섹터 종목만

지키는 것
    - SEC는 자동 요청에 연락처가 든 User-Agent를 요구해요. 값은 맨 위 .env의 SEC_USER_AGENT에서만 읽어요.
      코드에 이름이나 이메일을 적지 않아요.
    - 요청은 초당 4번 이하로 해요(SEC 안내는 초당 10번 이하).
    - 종목은 섹터 DB(stocks.csv)의 해외 종목만. 티커를 코드에 적지 않아요.
    - 원문 글은 DB에 넣지 않아요. 해석할 때(explain.py)만 document_text()로 받아요.
    - 화면에는 건수만 찍어요.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import sys
from collections import Counter
from typing import Dict, Iterator, List, Mapping, Optional, Sequence, Tuple

from report.common import Rest, load_root_env
from report.disclosure.kinds import sec_kind
from report.disclosure.net import Fetch, Throttle, decode, html_to_text, urllib_fetch

TICKERS_URL = "https://www.sec.gov/files/company_tickers.json"
SUBMISSIONS_URL = "https://data.sec.gov/submissions/"
ARCHIVE_URL = "https://www.sec.gov/Archives/edgar/data"
AGENT_ENV = "SEC_USER_AGENT"
GAP_SECONDS = 0.25  # 초당 4번. SEC 안내(초당 10번 이하)보다 낮게

# acceptanceDateTime 끝의 'Z'는 진짜 UTC예요(12/8 확인).
# 근거: 팀원 수집 파일 43,247줄을 UTC로 읽어 미국 동부 시각으로 바꾸면 모두 06시~22시(EDGAR가 받는 시간)에 들어오고,
#       16시대에 18,259건(장 마감 직후)이 몰려요. 17:30 전 40,966건 중 40,961건은 filingDate가 같은 날,
#       17:30 뒤 2,281건 중 2,085건은 filingDate가 다음 날이에요(EDGAR의 '17:30 뒤는 다음 영업일' 규칙과 맞음).
#       동부 시각을 그대로 적은 값이라면 00~03시 접수 810건과 20~21시 21,884건이 생겨 말이 안 돼요.
ACCEPTANCE_IS_UTC = True
EASTERN = "America/New_York"


def user_agent() -> str:
    """SEC에 보낼 User-Agent. 환경 변수에 없으면 무엇을 넣어야 하는지 알리고 멈춰요."""
    value = (os.environ.get(AGENT_ENV) or "").strip()
    if not value:
        sys.exit(f"{AGENT_ENV} 값이 없어요. SEC는 자동 요청에 연락처를 요구해요. 저장소 맨 위 .env에 "
                 f"'{AGENT_ENV}=프로젝트이름 연락받을이메일' 모양으로 넣어요(값은 대화·커밋에 적지 않아요).")
    return value


def norm_ticker(ticker: object) -> str:
    """티커 비교용: 대문자, 점·빗금은 붙임표로(예: 'brk.b' → 'BRK-B')."""
    return str(ticker or "").strip().upper().replace(".", "-").replace("/", "-")


def overseas_by_ticker(stocks: Sequence[dict]) -> Dict[str, dict]:
    """섹터 DB 줄 → {티커: 종목}. 해외 종목만."""
    return {norm_ticker(s["kiwoom_code"]): s for s in stocks if s["market"] == "해외"}


def _json(url: str, agent: str, fetch: Fetch, throttle: Throttle) -> object:
    throttle.wait()
    status, body = fetch(url, {"User-Agent": agent, "Accept-Encoding": "identity"})
    if status in (403, 429):
        raise RuntimeError(f"SEC가 요청을 막았어요(HTTP {status}). {AGENT_ENV} 값과 요청 속도를 보고, 10분쯤 쉬었다 다시 해요.")
    if status != 200:
        raise RuntimeError(f"SEC 요청 실패(HTTP {status})")
    return json.loads(decode(body))


def ticker_to_cik(agent: str, fetch: Fetch = urllib_fetch, throttle: Optional[Throttle] = None,
                  url: str = TICKERS_URL) -> Dict[str, str]:
    """티커 → CIK(10자리 글) 표를 받아요.

    Args:
        agent: User-Agent 값
        fetch: 주소를 받아 주는 함수
        throttle: 요청 사이를 띄우는 것
        url: 표 주소

    Returns:
        {티커(norm_ticker 모양): '0000320193' 같은 10자리 CIK}

    Raises:
        RuntimeError: 받지 못했거나 모양을 알아볼 수 없을 때.
    """
    data = _json(url, agent, fetch, throttle or Throttle(GAP_SECONDS))
    out: Dict[str, str] = {}
    if isinstance(data, dict) and "fields" in data and "data" in data:  # company_tickers_exchange.json 모양
        fields = list(data["fields"])
        i_cik, i_ticker = fields.index("cik"), fields.index("ticker")
        for row in data["data"]:
            out.setdefault(norm_ticker(row[i_ticker]), str(row[i_cik]).zfill(10))
    elif isinstance(data, dict):                                        # company_tickers.json 모양
        for row in data.values():
            if isinstance(row, dict) and "ticker" in row and "cik_str" in row:
                out.setdefault(norm_ticker(row["ticker"]), str(row["cik_str"]).zfill(10))
    if not out:
        raise RuntimeError("SEC 티커 표의 모양을 알아보지 못했어요.")
    return out


def _columns_to_rows(columns: Mapping[str, list]) -> List[dict]:
    keys = list(columns)
    n = len(columns.get("accessionNumber") or [])
    return [{k: columns[k][i] for k in keys if i < len(columns[k])} for i in range(n)]


def filings(cik: str, start: dt.date, end: dt.date, agent: str, fetch: Fetch = urllib_fetch,
            throttle: Optional[Throttle] = None) -> Iterator[dict]:
    """한 회사의 제출 목록에서 filingDate가 기간 안인 줄을 돌려줘요(최근 목록 + 기간에 걸친 지난 목록 파일).

    Args:
        cik: 10자리 CIK
        start: 시작 날짜(포함, filingDate 기준)
        end: 끝 날짜(포함)
        agent: User-Agent 값
        fetch: 주소를 받아 주는 함수
        throttle: 요청 사이를 띄우는 것

    Returns:
        제출 한 건씩(dict). 서류 종류는 아직 거르지 않은 것이에요.
    """
    throttle = throttle or Throttle(GAP_SECONDS)
    data = _json(f"{SUBMISSIONS_URL}CIK{cik}.json", agent, fetch, throttle)
    blocks = [data["filings"]["recent"]]
    for part in data["filings"].get("files") or []:
        if str(part.get("filingTo", "9999")) < start.isoformat() or str(part.get("filingFrom", "0000")) > end.isoformat():
            continue
        blocks.append(_json(SUBMISSIONS_URL + part["name"], agent, fetch, throttle))
    for block in blocks:
        for row in _columns_to_rows(block):
            if start.isoformat() <= str(row.get("filingDate") or "")[:10] <= end.isoformat():
                yield row


def accepted_at(value: object) -> str:
    """acceptanceDateTime → UTC 글. 'Z'는 진짜 UTC로 읽어요(ACCEPTANCE_IS_UTC의 근거 참고)."""
    if isinstance(value, dt.datetime):
        t = value
    else:
        t = dt.datetime.fromisoformat(str(value).strip().replace("Z", "+00:00"))
    if t.tzinfo is None:
        if ACCEPTANCE_IS_UTC:
            t = t.replace(tzinfo=dt.timezone.utc)
        else:
            from zoneinfo import ZoneInfo
            t = t.replace(tzinfo=ZoneInfo(EASTERN))
    return t.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def document_url(cik: object, accession: str, primary_document: str) -> str:
    """원문 주소: Archives/edgar/data/<CIK 숫자>/<붙임표 뺀 번호>/<대표 문서>."""
    return f"{ARCHIVE_URL}/{int(str(cik))}/{accession.replace('-', '')}/{primary_document}"


def to_row(filing: Mapping[str, object], stock: Mapping[str, object], cik: object) -> Tuple[Optional[dict], str]:
    """SEC 제출 한 건 → (disclosures 한 줄 또는 None, 유형 또는 뺀 까닭).

    Args:
        filing: 제출 목록 한 줄(accessionNumber, form, items, acceptanceDateTime, primaryDocument)
        stock: 섹터 DB의 종목 한 줄(id가 있어야 해요)
        cik: 그 회사의 CIK

    Returns:
        넣을 줄이면 (줄, 유형 이름). 빼면 (None, '범위 밖 서류·항목' · '번호 없음' · '문서 없음' · '시각 모양').
    """
    kind = sec_kind(filing.get("form"), filing.get("items"))
    if kind is None:
        return None, "범위 밖 서류·항목"
    accession = str(filing.get("accessionNumber") or "").strip()
    if not accession:
        return None, "번호 없음"
    url = str(filing.get("original_url") or "").strip()
    if not url:
        primary = str(filing.get("primaryDocument") or "").strip()
        if not primary:
            return None, "문서 없음"
        url = document_url(cik, accession, primary)
    if not url.startswith("https://"):
        return None, "문서 없음"
    try:
        when = accepted_at(filing.get("acceptanceDateTime"))
    except (ValueError, TypeError):
        return None, "시각 모양"
    form = str(filing.get("form")).strip().upper()
    return {
        "source": "sec",
        "source_ref": accession,
        "stock_id": stock["id"],
        "disclosed_at": when,
        "time_precision": "time",
        "kind": kind[0],
        "title": f"{form} · {kind[0]}",   # 8-K에는 제목 칸이 없어 서류 종류와 항목 이름으로 대신해요
        "url": url,
        "is_correction": kind[1],
    }, kind[0]


def document_text(url: str, agent: str, fetch: Fetch = urllib_fetch, throttle: Optional[Throttle] = None) -> str:
    """원문(대표 문서 HTML)을 받아 글로 돌려줘요. DB에는 넣지 않아요.

    Args:
        url: disclosures.url(sec.gov의 https 주소만 받아요)
        agent: User-Agent 값
        fetch: 주소를 받아 주는 함수
        throttle: 요청 사이를 띄우는 것

    Returns:
        태그를 뗀 글.

    Raises:
        ValueError: sec.gov 주소가 아닐 때.
        RuntimeError: 받지 못했을 때.
    """
    if not url.startswith("https://www.sec.gov/"):
        raise ValueError("sec.gov 주소가 아니에요")
    (throttle or Throttle(GAP_SECONDS)).wait()
    status, body = fetch(url, {"User-Agent": agent, "Accept-Encoding": "identity"})
    if status != 200:
        raise RuntimeError(f"SEC 원문 받기 실패(HTTP {status})")
    return html_to_text(decode(body))


def collect(start: dt.date, end: dt.date, agent: str, stocks: Sequence[dict], fetch: Fetch = urllib_fetch,
            throttle: Optional[Throttle] = None) -> Tuple[List[dict], Counter]:
    """해외 종목마다 8-K를 받아 넣을 줄과 건수 집계를 만들어요.

    같은 회사(CIK)에 종목이 둘이면(주식 종류가 둘인 회사) 공시 번호가 같아서 섹터 DB에서 먼저 나오는 종목에만 붙어요.
    """
    throttle = throttle or Throttle(GAP_SECONDS)
    ciks = ticker_to_cik(agent, fetch, throttle)
    rows: Dict[str, dict] = {}
    tally: Counter = Counter()
    for ticker, stock in overseas_by_ticker(stocks).items():
        cik = ciks.get(ticker)
        if cik is None:
            tally[("뺌", "CIK 없는 종목")] += 1
            continue
        try:
            found = list(filings(cik, start, end, agent, fetch, throttle))
        except RuntimeError as e:
            if "막았어요" in str(e):
                raise
            tally[("뺌", "목록 받기 실패한 종목")] += 1
            continue
        for filing in found:
            row, why = to_row(filing, stock, cik)
            if row is None:
                tally[("뺌", why)] += 1
            elif row["source_ref"] in rows:
                tally[("뺌", "같은 회사의 다른 종목")] += 1
            else:
                rows[row["source_ref"]] = row
                tally[("넣음", why)] += 1
    return sorted(rows.values(), key=lambda r: (r["disclosed_at"], r["source_ref"])), tally


def main(argv: Optional[List[str]] = None) -> int:
    from report.kiwoom.load_daily import read_stocks

    p = argparse.ArgumentParser(description="SEC 8-K 받기")
    p.add_argument("--from", dest="start", required=True, type=dt.date.fromisoformat, help="시작 날짜 YYYY-MM-DD")
    p.add_argument("--to", dest="end", required=True, type=dt.date.fromisoformat, help="끝 날짜 YYYY-MM-DD")
    p.add_argument("--sector", help="이 섹터 종목만(예: N01)")
    p.add_argument("--dry-run", action="store_true", help="SEC는 부르지만 DB에 안 써요")
    args = p.parse_args(argv)

    load_root_env()
    stocks = [s for s in read_stocks() if not args.sector or s["sector_id"] == args.sector]
    rows, tally = collect(args.start, args.end, user_agent(), stocks)
    print(f"SEC {args.start} ~ {args.end}: 넣을 공시 {len(rows)}건")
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
