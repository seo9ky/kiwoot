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
    sys.exit(f"{names[0]} 값이 없어요. 관리자가 저장소 맨 위 .env에 넣어요(값은 대화·커밋에 적지 않아요, docs/admin-guide.md 3절).")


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


def rest_base(url: str) -> str:
    """Supabase 주소를 'https://<프로젝트>.supabase.co/rest/v1'로 맞춰요.
    .env에 '/rest/v1/'까지 적혀 있어도, 끝에 '/'가 있어도 같은 값이 돼요."""
    parts = urllib.parse.urlsplit(url.strip())
    if not parts.scheme or not parts.netloc:
        raise ValueError("Supabase 주소 모양이 이상해요(https://...supabase.co 모양이어야 해요)")
    if not parts.netloc.endswith(".supabase.co"):
        raise ValueError("Supabase 주소가 '<프로젝트>.supabase.co'가 아니에요(대시보드 주소를 넣었는지 봐요)")
    return f"{parts.scheme}://{parts.netloc}/rest/v1"


class Rest:
    """Supabase PostgREST. 비밀 키로 불러요(석이 컴퓨터)."""

    def __init__(self, url: str, key: str, send: Send = urllib_send):
        self._base = rest_base(url)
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

    def update(self, table: str, filters: Dict[str, str], values: dict) -> None:
        """filters에 맞는 줄의 칸을 고쳐요. 조건 없이 부르면 멈춰요(모든 줄을 고치지 않게)."""
        if not filters:
            raise ValueError("조건 없는 고치기는 하지 않아요")
        headers = dict(self._headers, Prefer="return=minimal")
        status, body = self._send(
            "PATCH",
            f"{self._base}/{table}?{urllib.parse.urlencode(filters)}",
            headers,
            json.dumps(values, ensure_ascii=False, default=str).encode("utf-8"),
        )
        if status not in (200, 204):
            code = body.get("code") if isinstance(body, dict) else None
            raise RuntimeError(f"{table} 고치기 실패({status} {code or ''})")

    def rpc(self, fn: str, args: dict) -> object:
        """DB 함수 하나를 불러요(예: open_nest). 함수가 돌려준 값을 그대로 돌려줘요."""
        status, body = self._send(
            "POST", f"{self._base}/rpc/{fn}", self._headers,
            json.dumps(args, ensure_ascii=False, default=str).encode("utf-8"),
        )
        if status != 200:
            code = body.get("code") if isinstance(body, dict) else None
            raise RuntimeError(f"{fn} 부르기 실패({status} {code or ''})")
        return body

    def delete(self, table: str, filters: Dict[str, str]) -> None:
        """filters에 맞는 줄만 지워요. 조건이 없거나 'eq.'/'in.' 조건이 하나도 없으면 멈춰요(모든 줄을 지우지 않게)."""
        if not filters or not any(v.startswith(("eq.", "in.")) for v in filters.values()):
            raise ValueError("조건 없는 지우기는 하지 않아요")
        headers = dict(self._headers, Prefer="return=minimal")
        status, body = self._send("DELETE", f"{self._base}/{table}?{urllib.parse.urlencode(filters)}", headers, None)
        if status not in (200, 204):
            code = body.get("code") if isinstance(body, dict) else None
            raise RuntimeError(f"{table} 지우기 실패({status} {code or ''})")
