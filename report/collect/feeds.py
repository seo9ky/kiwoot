"""둥지 리포트 · 새 수집기들(12/8)이 같이 쓰는 도구. 표준 라이브러리만 써요.

- fetch(): 주소 하나를 불러 (상태, 머리글, 바이트)를 돌려줘요. 시험에서는 가짜로 바꿔 끼워요.
- html_text(): HTML 본문을 글자로(태그를 떼고 줄을 정리). 원문의 말은 바꾸지 않아요.
- Sink: statements · disclosures에 넣기(이미 있는 줄은 건드리지 않음), 출처별 가장 새 시각 읽기, 종목 코드표 읽기.

키 · 이메일 같은 값은 화면 · 기록에 찍지 않아요. 오류 글에도 주소의 질의 부분(키가 들어 있을 수 있음)을 빼요.
"""
from __future__ import annotations

import datetime as dt
import html
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from typing import Callable, Dict, Iterable, List, Optional, Tuple

from report.common import need, rest_base

KST = dt.timezone(dt.timedelta(hours=9))
# 근거(base)와 점검 · 시연(replay)을 가르는 시각. X 수집기(x_live.BASE_UNTIL_KST)와 같은 규칙이에요.
BASE_UNTIL_KST = dt.datetime(2026, 10, 1, 0, 0, tzinfo=KST)


def role_for(published: dt.datetime) -> str:
    return "base" if published < BASE_UNTIL_KST else "replay"


def iso(t: dt.datetime) -> str:
    return t.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def now_utc() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc)


# ── HTTP ─────────────────────────────────────────────────────────

@dataclass
class Got:
    status: int
    headers: Dict[str, str]
    body: bytes

    def json(self) -> object:
        return json.loads(self.body) if self.body else None


Fetch = Callable[[str, Dict[str, str]], Got]


def urllib_fetch(url: str, headers: Dict[str, str]) -> Got:
    req = urllib.request.Request(url, headers=headers, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return Got(r.status, {k.lower(): v for k, v in r.headers.items()}, r.read())
    except urllib.error.HTTPError as e:
        return Got(e.code, {k.lower(): v for k, v in e.headers.items()}, e.read())


def safe_url(url: str) -> str:
    """오류 글에 찍을 주소: 질의(키가 섞일 수 있음)를 빼요."""
    p = urllib.parse.urlsplit(url)
    return f"{p.scheme}://{p.netloc}{p.path}"


def get_ok(fetch: Fetch, url: str, headers: Optional[Dict[str, str]] = None, tries: int = 3) -> Got:
    """200이 올 때까지 몇 번 다시 해요(429 · 5xx, 그리고 읽다가 멈춘 경우). 그 밖의 상태는 바로 멈춰요.

    12/10: 백악관 RSS가 한 번 본문을 보내다 60초 넘게 멈춰 수집이 끊겼어요(바로 다시 하니 0.5초에 됨).
    그래서 시간 초과 · 연결 끊김도 잠깐 쉬고 다시 해요. 마지막 시도까지 안 되면 그 오류를 그대로 올려요.
    """
    for n in range(tries):
        try:
            got = fetch(url, headers or {})
        except (TimeoutError, urllib.error.URLError, ConnectionError):
            if n == tries - 1:
                raise
            time.sleep(2 ** n)
            continue
        if got.status == 200:
            return got
        if got.status == 429 or got.status >= 500:
            wait = got.headers.get("retry-after")
            time.sleep(float(wait) if wait and wait.isdigit() else 2 ** n)
            continue
        break
    raise RuntimeError(f"{safe_url(url)} 응답 {got.status}")


# ── 글 다듬기 ────────────────────────────────────────────────────

_BREAK = re.compile(r"<\s*(br|/p|/div|/li|/tr|/h\d)\b[^>]*>", re.I)
_TAG = re.compile(r"<[^>]+>")
_DROP = re.compile(r"<\s*(script|style)\b.*?<\s*/\s*\1\s*>", re.I | re.S)


def html_text(raw: str) -> str:
    """태그를 떼고, 줄 바꿈 자리는 살리고, 빈 줄을 하나로 줄여요."""
    text = _DROP.sub("", raw or "")
    text = _BREAK.sub("\n", text)
    text = html.unescape(_TAG.sub("", text)).replace("\xa0", " ")
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.splitlines()]
    out: List[str] = []
    for line in lines:
        if line or (out and out[-1]):
            out.append(line)
    return "\n".join(out).strip()


# ── DB ───────────────────────────────────────────────────────────

class Sink:
    """Supabase PostgREST(비밀 키, 석이 컴퓨터). 넣기는 '이미 있으면 건너뛰기'라 원문을 고치지 않아요."""

    def __init__(self, url: str, key: str, fetch_send=None):
        self._base = rest_base(url)
        self._headers = {"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json"}
        self._send = fetch_send or _urllib_send

    @classmethod
    def from_env(cls) -> "Sink":
        return cls(need("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL"), need("SUPABASE_SECRET_KEY"))

    def _get(self, table: str, query: Dict[str, str]) -> List[dict]:
        status, body = self._send("GET", f"{self._base}/{table}?{urllib.parse.urlencode(query)}", self._headers, None)
        if status != 200:
            raise RuntimeError(f"{table} 읽기 실패({status})")
        return body or []

    def latest(self, table: str, source: str, time_col: str, extra: Optional[Dict[str, str]] = None) -> Optional[dt.datetime]:
        query = {"select": time_col, "source": f"eq.{source}", "order": f"{time_col}.desc", "limit": "1"}
        query.update(extra or {})
        rows = self._get(table, query)
        if not rows:
            return None
        return dt.datetime.fromisoformat(str(rows[0][time_col]).replace("Z", "+00:00"))

    def rows(self, table: str, query: Dict[str, str]) -> List[dict]:
        """조건에 맞는 줄 읽기(PostgREST 질의 그대로)."""
        return self._get(table, query)

    def known_refs(self, table: str, source: str, refs: List[str]) -> set:
        """refs 가운데 이미 DB에 있는 source_ref. 있는 글의 본문을 다시 받지 않으려고 봐요."""
        found: set = set()
        for i in range(0, len(refs), 100):
            part = ",".join(f'"{r}"' for r in refs[i:i + 100])
            got = self._get(table, {"select": "source_ref", "source": f"eq.{source}", "source_ref": f"in.({part})"})
            found.update(r["source_ref"] for r in got)
        return found

    def update_text(self, table: str, source: str, source_ref: str, values: Dict[str, str]) -> int:
        """한 줄의 글 칸만 고쳐요(앞부분만 들어온 원문을 전체 본문으로 채울 때만 써요)."""
        query = urllib.parse.urlencode({"source": f"eq.{source}", "source_ref": f"eq.{source_ref}"})
        headers = dict(self._headers, Prefer="return=representation")
        status, body = self._send("PATCH", f"{self._base}/{table}?{query}", headers,
                                  json.dumps(values, ensure_ascii=False).encode("utf-8"))
        if status not in (200, 204):
            raise RuntimeError(f"{table} 고치기 실패({status})")
        return len(body or [])

    def stock_codes(self, market: str) -> Dict[str, str]:
        """키움 코드 → 종목 id(우리 종목 1,505개 가운데 국내 · 해외)."""
        rows = self._get("stocks", {"select": "id,kiwoom_code", "market": f"eq.{market}"})
        return {r["kiwoom_code"].upper(): r["id"] for r in rows}

    def insert(self, table: str, rows: List[dict]) -> int:
        if not rows:
            return 0
        headers = dict(self._headers, Prefer="resolution=ignore-duplicates,return=representation")
        added = 0
        for i in range(0, len(rows), 500):
            part = rows[i:i + 500]
            status, body = self._send(
                "POST",
                f"{self._base}/{table}?on_conflict=source,source_ref&columns=" + ",".join(part[0].keys()),
                headers,
                json.dumps(part, ensure_ascii=False).encode("utf-8"),
            )
            if status not in (200, 201):
                code = body.get("code") if isinstance(body, dict) else None
                raise RuntimeError(f"{table} 넣기 실패({status} {code or ''})".strip())
            added += len(body or [])
        return added


def _urllib_send(method: str, url: str, headers: Dict[str, str], data: Optional[bytes]) -> Tuple[int, object]:
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            raw = r.read()
            return r.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            return e.code, (json.loads(raw) if raw else None)
        except ValueError:
            return e.code, None


def days(start: dt.date, end: dt.date) -> Iterable[dt.date]:
    d = start
    while d <= end:
        yield d
        d += dt.timedelta(days=1)


# ── 명령 틀 ──────────────────────────────────────────────────────

class DrySink:
    """--dry-run: 읽기는 진짜 DB에서(종목 코드표 · 가장 새 시각), 넣기는 건수만 세요."""

    def __init__(self, real: Optional[Sink]):
        self._real = real
        self.would = 0  # 넣었을 줄 수(DB는 그대로)

    def latest(self, *a, **k):
        return self._real.latest(*a, **k) if self._real else None

    def stock_codes(self, market: str) -> Dict[str, str]:
        if not self._real:
            raise RuntimeError("종목 코드표를 읽으려면 Supabase 값이 필요해요")
        return self._real.stock_codes(market)

    def known_refs(self, table: str, source: str, refs: List[str]) -> set:
        return self._real.known_refs(table, source, refs) if self._real else set()

    def insert(self, table: str, rows: List[dict]) -> int:
        self.would += len(rows)
        return 0


Collect = Callable[[Fetch, "Sink", Optional[dt.date], Callable[[str], None]], int]


def run_cli(description: str, collect: Collect, argv: Optional[List[str]] = None, min_every: int = 300) -> int:
    """수집기 다섯 개가 같이 쓰는 명령 틀.

    Args:
        description: 명령 설명(--help).
        collect: (fetch, sink, 시작 날짜 또는 None, log) → 넣은 줄 수.
        argv: 시험용 인자.
        min_every: --every의 가장 짧은 간격(초). 한도가 빠듯한 API는 크게 둬요.

    Returns:
        종료 코드(0 성공).
    """
    import argparse
    import os

    from report.common import load_root_env

    parser = argparse.ArgumentParser(description=description)
    parser.add_argument("--dry-run", action="store_true", help="DB에 넣지 않고 건수만(읽기는 해요)")
    parser.add_argument("--from", dest="start", type=dt.date.fromisoformat, metavar="YYYY-MM-DD",
                        help="이 날(한국시간)부터 다시 받기. 없으면 DB의 가장 새 줄 다음부터")
    parser.add_argument("--every", type=int, metavar="초", help=f"이 간격으로 계속({min_every}초 이상, 멈추기 Ctrl+C)")
    args = parser.parse_args(argv)

    load_root_env()  # 키는 저장소 맨 위 .env 하나에(12/6 석이). 값은 찍지 않아요.
    has_db = bool(os.environ.get("SUPABASE_SECRET_KEY"))
    if args.dry_run:
        sink = DrySink(Sink.from_env() if has_db else None)
    else:
        sink = Sink.from_env()

    if not args.every:
        n = collect(urllib_fetch, sink, args.start, print)
        if args.dry_run:
            print(f"끝: 넣을 줄 {sink.would}개(--dry-run이라 넣지 않았어요. 이미 있는 줄은 넣을 때 건너뛰어요)")
        else:
            print(f"끝: 넣은 줄 {n}개")
        return 0
    interval = max(min_every, args.every)
    print(f"{interval}초마다 가져와요. 멈추려면 Ctrl+C.")
    start = args.start
    while True:
        began = time.monotonic()
        try:
            collect(urllib_fetch, sink, start, print)
        except (RuntimeError, urllib.error.URLError, TimeoutError) as e:
            print(f"이번 바퀴는 실패했어요: {e}. 다음 바퀴에 다시 해요.")
        start = None  # 두 번째 바퀴부터는 DB의 가장 새 줄 다음부터
        time.sleep(max(0.0, interval - (time.monotonic() - began)))
