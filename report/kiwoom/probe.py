#!/usr/bin/env python3
"""키움 응답 모양 보기(석이). 확인 못 한 요청(지수 일봉, 미국 종목, 현재가)의 칸 이름을 맞추려고 써요.

값은 찍지 않고 칸 이름, 목록 길이, 연속조회 여부만 찍어요.

예
    uv run python report/kiwoom/probe.py ka10081 /api/dostk/chart '{"stk_cd":"005930","base_dt":"20261130","upd_stkpc_tp":"1"}'
    uv run python report/kiwoom/probe.py ka20006 /api/dostk/chart '{"inds_cd":"001","base_dt":"20261130"}'
    uv run python report/kiwoom/probe.py ka10080 /api/dostk/chart '{"stk_cd":"005930","tic_scope":"1","upd_stkpc_tp":"1"}' --oldest
--oldest: 날짜·시각 칸의 가장 이른 값과 늦은 값만 더 찍어요(분봉이 언제까지 조회되나 볼 때. 연속조회를 끝까지 따라가요).
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from report.common import load_root_env  # noqa: E402
from report.kiwoom.client import Kiwoom, keys_only  # noqa: E402

TIME_FIELDS = ("dt", "cntr_tm", "date", "trd_dt")


def main(argv=None) -> int:
    p = argparse.ArgumentParser()
    p.add_argument("api_id")
    p.add_argument("path")
    p.add_argument("body", help="JSON 몸통")
    p.add_argument("--oldest", action="store_true")
    a = p.parse_args(argv)
    load_root_env()
    kiwoom = Kiwoom.from_env()
    body = json.loads(a.body)
    page, next_key = kiwoom.call(a.api_id, a.path, body)
    print(json.dumps(keys_only(page), ensure_ascii=False, indent=2))
    print("연속조회 더 있음:", bool(next_key))
    if a.oldest:
        stamps = []
        for pg in kiwoom.pages(a.api_id, a.path, body, max_pages=500):
            for value in pg.values():
                if isinstance(value, list):
                    for row in value:
                        if isinstance(row, dict):
                            stamps += [str(row[f]) for f in TIME_FIELDS if row.get(f)]
        if stamps:
            print(f"가장 이른 값 {min(stamps)} · 가장 늦은 값 {max(stamps)} · {len(stamps)}줄 · 요청 {kiwoom.calls}번")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
