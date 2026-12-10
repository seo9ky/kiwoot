#!/usr/bin/env python3
# ---
# api_id: 0B
# api_name: 주식체결
# api_url: /api/dostk/websocket
# menu_path: 국내주식 > 실시간시세 > 주식체결(0B)
# official_example: kiwoom/core/ws_client.py · kiwoom/realtime/packets.py (Kiwoom-Securities/Kiwoom-REST-API 9234fda)
# checked: 2026-12-10, 공식 스펙(kiwoom/_data/kiwoom_api_spec.json의 '주식체결(0B)')과 대조. 실제 연결은 석이가 처음 돌릴 때 확인
# ---
"""키움 실시간 시세(웹소켓 0B 주식체결)를 받아 화면에 1초 안팎으로 보내요(석이 컴퓨터, 12/10 석이 요청).

quotes.py(10초마다 ka10001을 부름)를 대신해요. 둘을 같이 돌리지 않아요.

가는 길
    키움 웹소켓 → 이 명령 → (1초에 한 번, 바뀐 종목만)
      1) Supabase live_quotes 표에 넣기(DB 변경 40번, 새로 들어온 화면 · 10초 읽기용)
      2) Supabase Realtime 공개 채널 'live-quotes'에 'quotes' 알림(열어 둔 화면이 바로 바꿈)

공식 스펙에서 확인한 것(위 checked)
    - 주소: wss://api.kiwoom.com:10000/api/dostk/websocket (모의투자 wss://mockapi.kiwoom.com:10000)
    - 붙으면 먼저 {"trnm": "LOGIN", "token": 접근토큰}을 보내고, LOGIN 답의 return_code가 0인지 봐요.
    - 등록: {"trnm": "REG", "grp_no": "1", "refresh": "1", "data": [{"item": [종목코드...], "type": ["0B"]}]}
      item은 거래소별 종목코드예요(KRX: 039490, NXT: 039490_NX, SOR: 039490_AL). 여기서는 KRX만 받아요.
    - 받기: {"trnm": "REAL", "data": [{"type": "0B", "item": "005930", "values": {"10": 현재가, "11": 전일대비, "12": 등락율, "20": 체결시간, ...}}]}
      현재가 · 등락율은 한 체결에서 같이 와서 둘의 기준이 같아요. 현재가는 부호(+/-)를 떼고, 등락율은 부호를 살려요.
    - 서버가 PING을 보내면 받은 그대로 돌려보내요(안 보내면 끊겨요).

받는 종목은 quotes.py와 같아요(nest/lib/demo-community.ts의 국내 종목, 종목코드는 섹터 DB 파일).

돌리기(석이)
    uv sync
    uv run python -m report.kiwoom.realtime --dry-run
    nohup uv run python -u -m report.kiwoom.realtime < /dev/null >> report/data/cache/realtime.log 2>&1 &
    --dry-run은 DB · 채널에 쓰지 않고 받은 체결만 찍어요. 장 밖(정규장 · 시간외 밖)에는 체결이 오지 않아요.
    처음 붙을 때 ka10001로 한 번 값을 채워요(--no-seed면 안 함). 끊기면 5초 뒤 다시 붙어요.
키: 맨 위 .env의 KIWOOM_APP_KEY·KIWOOM_SECRET_KEY(·KIWOOM_MOCK), SUPABASE_URL(또는 NEXT_PUBLIC_SUPABASE_URL)·SUPABASE_SECRET_KEY.
"""
from __future__ import annotations

import argparse
import asyncio
import datetime as dt
import json
import sys
import urllib.parse
from pathlib import Path
from typing import Dict, List, Optional, Sequence

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from report.common import Rest, load_root_env, need, urllib_send  # noqa: E402
from report.kiwoom.client import Kiwoom, KiwoomError, number  # noqa: E402
from report.kiwoom.load_daily import read_stocks  # noqa: E402
from report.kiwoom.quotes import TABLE, demo_stock_ids, run_once, signed, targets  # noqa: E402

WS_REAL = "wss://api.kiwoom.com:10000"
WS_MOCK = "wss://mockapi.kiwoom.com:10000"
WS_PATH = "/api/dostk/websocket"
REAL_TYPE = "0B"
PRICE_FID, DIFF_FID, RATE_FID = "10", "11", "12"
CHANNEL, EVENT = "live-quotes", "quotes"
FLUSH_SECONDS = 1.0
RETRY_SECONDS = 5.0


def login_packet(token: str) -> dict:
    return {"trnm": "LOGIN", "token": token}


def reg_packet(codes: Sequence[str]) -> dict:
    """0B 등록 묶음(공식 packets.build_reg_packet과 같은 모양). refresh '1'은 이미 등록한 것을 그대로 둬요."""
    return {"trnm": "REG", "grp_no": "1", "refresh": "1", "data": [{"item": list(codes), "type": [REAL_TYPE]}]}


def is_ping(msg: object) -> bool:
    if isinstance(msg, str):
        return msg.strip().upper() == "PING"
    return isinstance(msg, dict) and str(msg.get("trnm", "")).upper() == "PING"


def plain_code(item: str) -> str:
    """'005930_NX' · '005930_AL' → '005930'."""
    return str(item).split("_", 1)[0].strip()


def ticks(msg: dict, by_code: Dict[str, str]) -> List[dict]:
    """REAL 묶음 하나 → [{'stock_id', 'price', 'change_pct'}]. 0B가 아니거나 모르는 종목 · 현재가 없는 줄은 빼요.

    Args:
        msg: 키움이 보낸 REAL 묶음
        by_code: 종목코드 → 종목 id. 예: {'005930': 'K0001'}
    """
    out = []
    if str(msg.get("trnm", "")).upper() != "REAL":
        return out
    for row in msg.get("data") or []:
        if not isinstance(row, dict) or row.get("type") != REAL_TYPE:
            continue
        sid = by_code.get(plain_code(row.get("item", "")))
        values = row.get("values") or {}
        price = number(values.get(PRICE_FID))
        if not sid or not price:
            continue
        out.append({"stock_id": sid, "price": price, "change_pct": signed(values.get(RATE_FID))})
    return out


class Latest:
    """종목마다 마지막 체결만 남겨 두고, 1초에 한 번 바뀐 것만 내보내요."""

    def __init__(self) -> None:
        self._rows: Dict[str, dict] = {}
        self._sent: Dict[str, tuple] = {}

    def add(self, rows: Sequence[dict]) -> None:
        for r in rows:
            self._rows[r["stock_id"]] = r

    def changed(self, now: str) -> List[dict]:
        out = []
        for sid, r in self._rows.items():
            key = (r["price"], r["change_pct"])
            if self._sent.get(sid) != key:
                self._sent[sid] = key
                out.append({**r, "quoted_at": now})
        return out


def realtime_base(url: str) -> str:
    """Supabase 주소 → 'https://<프로젝트>.supabase.co/realtime/v1'."""
    parts = urllib.parse.urlsplit(url.strip())
    if not parts.netloc.endswith(".supabase.co"):
        raise ValueError("Supabase 주소가 '<프로젝트>.supabase.co'가 아니에요")
    return f"{parts.scheme}://{parts.netloc}/realtime/v1"


class Broadcast:
    """Supabase Realtime REST 알림(공개 채널). 화면은 로그인 없이 받아요."""

    def __init__(self, url: str, key: str, send=urllib_send) -> None:
        self._url = realtime_base(url) + "/api/broadcast"
        self._headers = {"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json"}
        self._send = send

    @classmethod
    def from_env(cls) -> "Broadcast":
        return cls(need("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL"), need("SUPABASE_SECRET_KEY"))

    def quotes(self, rows: List[dict]) -> None:
        body = {"messages": [{"topic": CHANNEL, "event": EVENT, "payload": {"rows": rows}, "private": False}]}
        status, _ = self._send("POST", self._url, self._headers, json.dumps(body, ensure_ascii=False).encode("utf-8"))
        if status not in (200, 202):
            raise RuntimeError(f"실시간 알림 실패({status})")


async def flush_loop(latest: Latest, rest: Optional[Rest], cast: Optional[Broadcast], names: Dict[str, str]) -> None:
    while True:
        await asyncio.sleep(FLUSH_SECONDS)
        rows = latest.changed(dt.datetime.now(dt.timezone.utc).isoformat())
        if not rows:
            continue
        if rest is None:
            stamp = dt.datetime.now().strftime("%H:%M:%S")
            for r in rows:
                pct = "-" if r["change_pct"] is None else f"{r['change_pct']:+.2f}%"
                print(f"[{stamp}] {r['stock_id']} {names.get(r['stock_id'], '')}: {r['price']:,.0f}원 {pct}")
            continue
        try:
            await asyncio.to_thread(rest.upsert, TABLE, rows, "stock_id")
        except (RuntimeError, OSError) as e:
            print(f"DB에 넣지 못했어요: {e}")
        if cast:
            try:
                await asyncio.to_thread(cast.quotes, rows)
            except (RuntimeError, OSError) as e:
                print(f"실시간 알림을 보내지 못했어요: {e}")


async def listen(kiwoom: Kiwoom, codes: List[str], by_code: Dict[str, str], latest: Latest) -> None:
    """한 번 붙어서 끊길 때까지 받아요. 로그인 · 등록이 실패하면 RuntimeError."""
    from websockets.asyncio.client import connect  # uv sync로 깔려요(pyproject.toml)

    token = await asyncio.to_thread(kiwoom.token)
    base = WS_MOCK if kiwoom.base.startswith("https://mock") else WS_REAL
    async with connect(base + WS_PATH, open_timeout=30, ping_interval=None) as ws:
        await ws.send(json.dumps(login_packet(token)))
        logged_in = False
        async for raw in ws:
            try:
                msg = json.loads(raw)
            except (TypeError, ValueError):
                msg = raw
            if is_ping(msg):
                await ws.send(raw if isinstance(raw, str) else json.dumps(msg))
                continue
            if not isinstance(msg, dict):
                continue
            trnm = str(msg.get("trnm", "")).upper()
            code = msg.get("return_code")
            if trnm == "LOGIN":
                if code not in (None, 0, "0"):
                    kiwoom._token = None  # 다음에 새 토큰으로
                    raise RuntimeError(f"웹소켓 로그인 실패(코드 {code}, {msg.get('return_msg', '')})")
                logged_in = True
                await ws.send(json.dumps(reg_packet(codes)))
                print(f"로그인했어요. 종목 {len(codes)}개를 등록해요.")
            elif trnm == "REG":
                if code not in (None, 0, "0"):
                    raise RuntimeError(f"등록 실패(코드 {code}, {msg.get('return_msg', '')})")
                print("등록했어요. 체결을 기다려요.")
            elif trnm == "REAL" and logged_in:
                latest.add(ticks(msg, by_code))


async def run(a: argparse.Namespace) -> int:
    load_root_env()
    kiwoom = Kiwoom.from_env()
    rest = None if a.dry_run else Rest.from_env()
    cast = None if a.dry_run else Broadcast.from_env()
    rows = targets(demo_stock_ids(), read_stocks())
    codes = [s["kiwoom_code"] for s in rows]
    by_code = {s["kiwoom_code"]: s["id"] for s in rows}
    names = {s["id"]: s["name"] for s in rows}
    print(f"종목 {len(rows)}개의 실시간 체결을 받아요{'(DB · 채널에 안 씀)' if a.dry_run else ''}.")
    if not a.no_seed:
        try:
            failed = await asyncio.to_thread(run_once, kiwoom, rest, rows, True)
            print(f"처음 값 채우기(ka10001): {len(rows) - failed}/{len(rows)}종목")
        except (KiwoomError, RuntimeError, OSError) as e:
            print(f"처음 값 채우기를 건너뛰어요: {e}")
    latest = Latest()
    flusher = asyncio.create_task(flush_loop(latest, rest, cast, names))
    try:
        while True:
            try:
                await listen(kiwoom, codes, by_code, latest)
                print("연결이 끊겼어요.")
            except (RuntimeError, KiwoomError, OSError) as e:
                print(f"연결 오류: {e}")
            except Exception as e:  # websockets의 연결 끊김 예외 등
                print(f"연결 오류({type(e).__name__}): {e}")
            await asyncio.sleep(RETRY_SECONDS)
            print("다시 붙어요.")
    finally:
        flusher.cancel()


def main(argv: Optional[List[str]] = None) -> int:
    p = argparse.ArgumentParser(description="키움 실시간 체결(0B) → live_quotes · 실시간 채널")
    p.add_argument("--dry-run", action="store_true", help="DB · 채널에 쓰지 않고 체결만 찍기")
    p.add_argument("--no-seed", action="store_true", help="처음 ka10001로 값 채우기를 하지 않음")
    a = p.parse_args(argv)
    try:
        return asyncio.run(run(a))
    except KeyboardInterrupt:
        print("멈췄어요.")
        return 0


if __name__ == "__main__":
    raise SystemExit(main())
