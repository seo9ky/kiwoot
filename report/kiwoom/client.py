# ---
# api_id: au10001
# api_name: 접근토큰 발급
# api_url: /oauth2/token
# menu_path: OAuth 인증 > 접근토큰발급 > 접근토큰 발급(au10001)
# official_example: examples/OAuth 인증/접근토큰발급/create_access_token.py
# checked: 2026-12-06, 키움 공식 저장소 Kiwoom-REST-API 9234fda(2026-12-03 판)의 스펙(kiwoom/_data/kiwoom_api_spec.json)과 대조
# ---
"""둥지 리포트 · 키움 REST API 부르기 (석이 컴퓨터에서만. 키와 IP 등록이 필요해요)

Claude는 이 코드를 쓰기만 하고 실행하지 않아요(루트 CLAUDE.md 3절 2번).

확인한 곳 (12/6)
    - 공식 안내(openapi.kiwoom.com/guide/apiguide): 주소 https://api.kiwoom.com(실전)·https://mockapi.kiwoom.com(모의),
      접근토큰 발급 POST /oauth2/token, 몸통 grant_type=client_credentials·appkey·secretkey,
      응답 token·token_type·expires_dt·return_code·return_msg, 토큰 발급은 초당 5회까지
    - 키움 공식 저장소(Kiwoom-REST-API 9234fda(2026-12-03 판), 12/6 대조): 토큰 au10001의 몸통·응답 칸이 위와 같고,
      TR 호출 머리글 authorization: Bearer <token>·api-id, 연속조회는 응답 머리글 cont-yn='Y'와
      next-key를 다음 요청 머리글로 다시 보냄(공식 런타임 kiwoom/core/client.py와 같음)
    - 키움 공지(12/9 석이가 받음): 2026-12-09부터 국내주식 시세 · 차트 TR(ka10081 일봉, ka20006 지수 일봉,
      ka10001 기본정보 등)이 임시로 초당 3회까지예요. 그래서 기본 간격을 0.4초(초당 2.5회)로 둬요.
      한 컴퓨터에서 키움을 부르는 명령을 두 개 같이 돌리면 합쳐서 한도를 넘으니 하나씩 돌려요.
    - 한도를 넘으면 HTTP 429로 오거나, HTTP 200에 return_msg로 '허용된 요청 개수를 초과' 같은 글이 와요
      (키움은 업무 오류도 200으로 보내요). 둘 다 잠깐 쉬고 다시 해요. 한도 초과의 return_code 값은
      확인하지 못해서 글로만 가려요(추정).

값 (저장소 맨 위 .env. 값은 석이만 넣어요. 이 코드는 값을 화면에 찍지 않아요)
    KIWOOM_APP_KEY, KIWOOM_SECRET_KEY, KIWOOM_MOCK(=1이면 모의투자 주소)
"""
from __future__ import annotations

import json
import os
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from typing import Callable, Dict, Iterator, List, Optional, Tuple

REAL = "https://api.kiwoom.com"
MOCK = "https://mockapi.kiwoom.com"


@dataclass
class Reply:
    status: int
    body: dict
    headers: Dict[str, str]


Transport = Callable[[str, Dict[str, str], bytes], Reply]


def urllib_transport(url: str, headers: Dict[str, str], data: bytes) -> Reply:
    req = urllib.request.Request(url, data=data, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            raw = r.read()
            return Reply(r.status, json.loads(raw) if raw else {}, {k.lower(): v for k, v in r.headers.items()})
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            body = json.loads(raw) if raw else {}
        except ValueError:
            body = {}
        return Reply(e.code, body, {k.lower(): v for k, v in e.headers.items()})


class KiwoomError(RuntimeError):
    pass


# 키움 시세 · 차트 TR 한도 초당 3회(12/9 공지, 임시)보다 조금 느리게
MIN_INTERVAL = 0.4
# 한도를 넘었다는 return_msg의 낱말(추정. 키움 공식 문구를 확인하면 고쳐요)
LIMIT_WORDS = ("허용된 요청", "1700")


def over_limit(reply: Reply) -> bool:
    """키움이 '요청 한도를 넘었다'고 답했는지 봐요.

    Args:
        reply: 키움 응답.

    Returns:
        HTTP 429이거나, 응답 글(return_msg)에 한도 초과 낱말이 있으면 True.
    """
    if reply.status == 429:
        return True
    body = reply.body if isinstance(reply.body, dict) else {}
    if body.get("return_code") in (None, 0, "0"):
        return False
    msg = str(body.get("return_msg", ""))
    return any(w in msg for w in LIMIT_WORDS) or ("요청" in msg and "초과" in msg)


class Kiwoom:
    def __init__(
        self,
        app_key: str,
        secret_key: str,
        mock: bool = False,
        transport: Transport = urllib_transport,
        min_interval: float = MIN_INTERVAL,
        sleep: Callable[[float], None] = time.sleep,
        clock: Callable[[], float] = time.monotonic,
    ):
        self._keys = (app_key, secret_key)
        self.base = MOCK if mock else REAL
        self._send = transport
        self._min_interval = min_interval
        self._sleep = sleep
        self._clock = clock
        self._last = -1e9
        self._token: Optional[str] = None
        self.calls = 0

    @classmethod
    def from_env(cls, **kw) -> "Kiwoom":
        app, secret = os.environ.get("KIWOOM_APP_KEY"), os.environ.get("KIWOOM_SECRET_KEY")
        if not app or not secret:
            raise SystemExit("KIWOOM_APP_KEY·KIWOOM_SECRET_KEY 값이 없어요. 석이가 저장소 맨 위 .env에 넣어요.")
        return cls(app, secret, mock=os.environ.get("KIWOOM_MOCK") == "1", **kw)

    # ── 속도 맞추기 ──
    def _wait_turn(self) -> None:
        gap = self._clock() - self._last
        if gap < self._min_interval:
            self._sleep(self._min_interval - gap)
        self._last = self._clock()

    def _post(self, path: str, headers: Dict[str, str], body: dict) -> Reply:
        data = json.dumps(body).encode("utf-8")
        headers = {"content-type": "application/json;charset=UTF-8", **headers}
        last = "한도 초과"
        for attempt in range(5):
            self._wait_turn()
            try:
                reply = self._send(self.base + path, headers, data)
            except OSError as e:  # 응답 시간 초과·연결 끊김(TimeoutError, URLError 등): 잠깐 쉬고 다시
                self.calls += 1
                last = f"네트워크 오류({type(e).__name__})"
                self._sleep(min(30.0, 2.0 * 2**attempt))
                continue
            self.calls += 1
            if over_limit(reply):
                # 한도는 초 단위라 조금만 쉬어도 풀리지만, 다른 명령이 같이 부르고 있을 수 있어 점점 길게 쉬어요
                last = "한도 초과"
                self._sleep(min(30.0, 2.0 * 2**attempt))
                continue
            return reply
        raise KiwoomError(f"키움 {last}가 5번 계속돼요. 잠시 뒤 다시 돌리면 빈 날짜만 이어 받아요.")

    # ── 토큰 ──
    def token(self) -> str:
        """접근토큰(au10001)을 받아 두고 다시 써요.

        Returns:
            토큰 문자열. 한 번 받으면 이 객체가 사는 동안 다시 받지 않아요.

        Raises:
            KiwoomError: 상태가 200이 아니거나 응답에 token이 없을 때. 메시지에 키는 넣지 않아요.
        """
        if self._token:
            return self._token
        app, secret = self._keys
        reply = self._post("/oauth2/token", {}, {"grant_type": "client_credentials", "appkey": app, "secretkey": secret})
        token = reply.body.get("token")
        if reply.status != 200 or not token:
            # 응답에 키가 섞이지 않게 코드와 안내문만
            raise KiwoomError(f"토큰을 받지 못했어요(상태 {reply.status}, 코드 {reply.body.get('return_code')}, {reply.body.get('return_msg', '')})")
        self._token = token
        return token

    # ── TR 한 번(연속조회 한 쪽) ──
    def call(self, api_id: str, path: str, body: dict, next_key: Optional[str] = None) -> Tuple[dict, Optional[str]]:
        """TR 한 번(연속조회의 한 쪽)을 불러요.

        Args:
            api_id: 키움 API ID. 예: 'ka10081'
            path: 주소 뒤쪽. 예: '/api/dostk/chart'
            body: 요청 몸통(공식 스펙의 요청 칸 이름 그대로)
            next_key: 앞 쪽 응답의 next-key. 있으면 cont-yn='Y'와 함께 보내요

        Returns:
            (응답 몸통, 다음 쪽 next-key). 다음 쪽이 없으면 next-key는 None이에요.

        Raises:
            KiwoomError: 상태가 200이 아니거나 return_code가 0이 아닐 때, 한도 초과·네트워크 오류가 5번 계속될 때.
        """
        headers = {"authorization": f"Bearer {self.token()}", "api-id": api_id}
        if next_key:
            headers.update({"cont-yn": "Y", "next-key": next_key})
        reply = self._post(path, headers, body)
        code = reply.body.get("return_code")
        if reply.status != 200 or (code not in (None, 0, "0")):
            raise KiwoomError(f"{api_id} 실패(상태 {reply.status}, 코드 {code}, {reply.body.get('return_msg', '')})")
        more = reply.headers.get("cont-yn") == "Y" and reply.headers.get("next-key")
        return reply.body, (reply.headers.get("next-key") if more else None)

    def pages(self, api_id: str, path: str, body: dict, max_pages: int = 200) -> Iterator[dict]:
        """연속조회를 끝까지(또는 max_pages까지) 따라가요."""
        key: Optional[str] = None
        for _ in range(max_pages):
            page, key = self.call(api_id, path, body, key)
            yield page
            if not key:
                return


def number(value: object) -> Optional[float]:
    """키움 숫자 문자열 → 수. 앞의 +/− 부호(등락 표시)와 쉼표를 떼요. 빈 값은 None."""
    if value is None:
        return None
    text = str(value).strip().replace(",", "")
    if not text:
        return None
    text = text.lstrip("+-") or "0"
    try:
        return float(text)
    except ValueError:
        return None


def keys_only(obj: object, depth: int = 0) -> object:
    """응답의 모양(칸 이름과 목록 길이)만. 시험 도구(probe)가 값을 찍지 않으려고 써요."""
    if isinstance(obj, dict):
        return {k: keys_only(v, depth + 1) for k, v in obj.items()}
    if isinstance(obj, list):
        return [f"{len(obj)}개", keys_only(obj[0], depth + 1)] if obj else ["0개"]
    return type(obj).__name__
