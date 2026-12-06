"""키움 일봉 받기: 종목(ka10081)과 지수(업종 일봉) → 날짜순 줄 목록.

요청 형식 (12/6)
    - 종목 일봉 ka10081: POST /api/dostk/chart, 몸통 stk_cd·base_dt·upd_stkpc_tp('1'=수정주가),
      목록 stk_dt_pole_chart_qry, 줄마다 dt·cur_prc·open_pric·high_pric·low_pric·trde_qty
      (공식 Postman을 옮긴 글로 확인. 공식 화면은 읽지 못함)
    - 수정주가는 base_dt를 가장 최근 날로 두고 과거로 연속조회해요(분할 전 구간도 수정주가로 나오게).
    - 지수(업종) 일봉 ka20006: POST /api/dostk/chart, 몸통 inds_cd·base_dt, 목록 inds_dt_pole_qry,
      줄마다 dt·cur_prc·open_pric·high_pric·low_pric·trde_qty (12/6 석이가 probe로 001의 응답 모양을 확인).
      지수 코드 001=코스피는 probe로 본 것, 101=코스닥은 아직 추정이에요. 넣은 뒤 두 지수의 값 크기로 확인해요.
    - 미국 종목·지수: 요청 형식을 아직 몰라요. 확인 전에는 받지 않아요.
목록 이름이 다르면 '날짜 칸이 있는 목록'을 찾아 써요.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime
from typing import Dict, List, Optional

from report.kiwoom.client import Kiwoom, KiwoomError, number


@dataclass(frozen=True)
class ChartSpec:
    api_id: str
    path: str
    code_field: str
    list_key: str
    extra: Dict[str, str]
    confirmed: bool  # 요청 형식을 확인했는지


STOCK_SPEC = ChartSpec("ka10081", "/api/dostk/chart", "stk_cd", "stk_dt_pole_chart_qry", {"upd_stkpc_tp": "1"}, True)
INDEX_SPEC = ChartSpec("ka20006", "/api/dostk/chart", "inds_cd", "inds_dt_pole_qry", {}, True)  # 12/6 probe로 확인
INDEX_CODES = {"KOSPI": "001", "KOSDAQ": "101"}  # 001은 probe로 확인, 101은 넣은 뒤 값으로 확인


def _rows_of(page: dict, list_key: str) -> List[dict]:
    rows = page.get(list_key)
    if isinstance(rows, list):
        return rows
    for value in page.values():  # 목록 이름이 다를 때: 'dt' 칸이 있는 목록
        if isinstance(value, list) and value and isinstance(value[0], dict) and "dt" in value[0]:
            return value
    return []


def parse_row(raw: dict) -> Optional[dict]:
    day = str(raw.get("dt") or "").strip()
    close = number(raw.get("cur_prc"))
    if len(day) != 8 or not day.isdigit() or not close:
        return None
    return {
        "trade_date": datetime.strptime(day, "%Y%m%d").date(),
        "open": number(raw.get("open_pric")),
        "high": number(raw.get("high_pric")),
        "low": number(raw.get("low_pric")),
        "close": close,
        "volume": int(number(raw.get("trde_qty")) or 0) if raw.get("trde_qty") not in (None, "") else None,
    }


def fetch_daily(kiwoom: Kiwoom, spec: ChartSpec, code: str, since: date, until: date, max_pages: int = 200) -> List[dict]:
    """until부터 과거로 since까지. 날짜 오름차순, 날짜마다 한 줄."""
    if not spec.confirmed:
        raise KiwoomError(f"{spec.api_id} 요청 형식을 아직 확인하지 않았어요. probe.py로 확인한 뒤 daily.py를 고쳐요.")
    body = {spec.code_field: code, "base_dt": until.strftime("%Y%m%d"), **spec.extra}
    out: Dict[date, dict] = {}
    for page in kiwoom.pages(spec.api_id, spec.path, body, max_pages=max_pages):
        rows = [r for r in (parse_row(x) for x in _rows_of(page, spec.list_key)) if r]
        if not rows:
            break
        for r in rows:
            if since <= r["trade_date"] <= until:
                out[r["trade_date"]] = r
        if min(r["trade_date"] for r in rows) < since:
            break
    return [out[d] for d in sorted(out)]
