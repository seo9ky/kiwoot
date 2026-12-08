"""공시 받기 공통: 주소 하나 받기(주입식), 글에서 태그 떼기. 표준 라이브러리만 써요.

오류 문구에 주소를 넣지 않아요(DART 주소에는 키가 들어 있어요).
"""
from __future__ import annotations

import html
import re
import time
import urllib.error
import urllib.request
from html.parser import HTMLParser
from typing import Callable, Dict, List, Optional, Tuple

# (주소, 머리말) → (상태 코드, 받은 바이트). 시험에서는 가짜 함수를 넣어요.
Fetch = Callable[[str, Dict[str, str]], Tuple[int, bytes]]

TIMEOUT_SECONDS = 60
SKIP_TAGS = {"script", "style", "head", "title"}
# XBRL이 붙은 문서의 숨은 값(ix:header)은 글이 아니라 빼요.
SKIP_PREFIXES = ("ix:header", "ix:hidden")


def urllib_fetch(url: str, headers: Dict[str, str]) -> Tuple[int, bytes]:
    """주소 하나를 GET으로 받아요.

    Args:
        url: 받을 주소(https)
        headers: 요청 머리말

    Returns:
        (상태 코드, 받은 바이트). HTTP 오류도 예외 없이 상태 코드로 돌려줘요.
    """
    req = urllib.request.Request(url, headers=headers, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT_SECONDS) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()


class Throttle:
    """요청 사이를 띄워요(서비스가 정한 초당 요청 수를 넘지 않게)."""

    def __init__(self, gap_seconds: float, sleep: Callable[[float], None] = time.sleep,
                 clock: Callable[[], float] = time.monotonic):
        self._gap, self._sleep, self._clock = gap_seconds, sleep, clock
        self._last: Optional[float] = None

    def wait(self) -> None:
        now = self._clock()
        if self._last is not None and now - self._last < self._gap:
            self._sleep(self._gap - (now - self._last))
            now = self._clock()
        self._last = now


class _Text(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: List[str] = []
        self._skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in SKIP_TAGS or tag.startswith(SKIP_PREFIXES):
            self._skip += 1
        elif tag in ("p", "div", "br", "tr", "li", "table", "h1", "h2", "h3", "h4"):
            self.parts.append("\n")

    def handle_endtag(self, tag):
        if (tag in SKIP_TAGS or tag.startswith(SKIP_PREFIXES)) and self._skip:
            self._skip -= 1

    def handle_data(self, data):
        if not self._skip:
            self.parts.append(data)


def html_to_text(raw: str) -> str:
    """HTML · XML 글에서 태그를 떼고 빈 줄을 줄여요. 내용은 바꾸지 않아요.

    Args:
        raw: 태그가 섞인 글

    Returns:
        태그를 뗀 글(줄마다 앞뒤 공백을 떼고, 빈 줄은 뺌)
    """
    parser = _Text()
    try:
        parser.feed(raw)
        parser.close()
        text = "".join(parser.parts)
    except Exception:  # 모양이 깨진 문서는 태그만 거칠게 떼요
        text = html.unescape(re.sub(r"<[^>]+>", " ", raw))
    lines = (" ".join(line.split()) for line in text.replace("\xa0", " ").splitlines())
    return "\n".join(line for line in lines if line)


def decode(raw: bytes) -> str:
    """바이트를 글로. UTF-8이 아니면 한국어 옛 인코딩(cp949)으로 읽어요(DART 원문에 섞여 있어요)."""
    for encoding in ("utf-8", "cp949"):
        try:
            return raw.decode(encoding)
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", errors="replace")
