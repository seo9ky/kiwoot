"""둥지 리포트 공통: 맨 위 .env 읽기, Supabase(PostgREST) 읽기·넣기. 표준 라이브러리만 써요.

키는 저장소 맨 위 .env 하나에 모아요(12/6 석이). 이 코드는 값을 화면에 찍지 않아요.
"""
from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Callable, Dict, List, Optional, Tuple

ROOT = Path(__file__).resolve().parents[1]


def load_root_env(path: Optional[Path] = None) -> None:
    """맨 위 .env의 KEY=VALUE 줄을 환경 변수로(이미 있는 값은 그대로)."""
    path = path or ROOT / ".env"
    if not path.is_file():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key, value = key.strip(), value.split(" #")[0].strip().strip('"').strip("'")
        if key and value and key not in os.environ:
            os.environ[key] = value


def need(*names: str) -> str:
    for key in names:
        if os.environ.get(key):
            return os.environ[key]
    sys.exit(f"{names[0]} 값이 없어요. 석이가 저장소 맨 위 .env에 넣어요(값은 대화·커밋에 적지 않아요).")


Send = Callable[[str, str, Dict[str, str], Optional[bytes]], Tuple[int, object]]


def urllib_send(method: str, url: str, headers: Dict[str, str], data: Optional[bytes]) -> Tuple[int, object]:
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


class Rest:
    """Supabase PostgREST. 비밀 키로 불러요(석이 컴퓨터)."""

    def __init__(self, url: str, key: str, send: Send = urllib_send):
        self._base = url.rstrip("/") + "/rest/v1"
        self._headers = {"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json"}
        self._send = send

    @classmethod
    def from_env(cls) -> "Rest":
        return cls(need("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL"), need("SUPABASE_SECRET_KEY"))

    def select(self, table: str, query: Dict[str, str]) -> List[dict]:
        status, body = self._send("GET", f"{self._base}/{table}?{urllib.parse.urlencode(query)}", self._headers, None)
        if status != 200:
            raise RuntimeError(f"{table} 읽기 실패({status})")
        return body or []

    def upsert(self, table: str, rows: List[dict], on_conflict: str, chunk: int = 1000) -> int:
        headers = dict(self._headers, Prefer="resolution=merge-duplicates,return=minimal")
        for i in range(0, len(rows), chunk):
            part = rows[i:i + chunk]
            status, body = self._send(
                "POST",
                f"{self._base}/{table}?on_conflict={on_conflict}",
                headers,
                json.dumps(part, ensure_ascii=False, default=str).encode("utf-8"),
            )
            if status not in (200, 201, 204):
                code = body.get("code") if isinstance(body, dict) else None
                raise RuntimeError(f"{table} 넣기 실패({status} {code or ''})")
        return len(rows)
