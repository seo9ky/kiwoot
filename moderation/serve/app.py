"""둥지 지킴이 판정 함수 (Vercel에 올리는 작은 Flask 앱).

    POST /judge   {"text": "채팅 한 줄"}   →  구분마다의 점수와 걸린 시간
    POST /warm                            →  모델을 미리 올려요(시연 전에 한 번)
    GET  /health                          →  모델이 올라가 있는지(올리지는 않음)
    GET  /                                →  살아 있는지만

'/'를 뺀 주소는 토큰(환경 변수 KEEPER_ENDPOINT_TOKEN)이 맞을 때만 답해요.
    Authorization: Bearer <토큰>

채팅 원문은 기록(로그)에 남기지 않고, 답에도 넣지 않아요.
"""
from __future__ import annotations

import hmac
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # 같은 폴더의 keeper_runtime을 찾게

from flask import Flask, jsonify, request  # noqa: E402

import keeper_runtime as runtime  # noqa: E402

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 16 * 1024  # 요청 본문은 16KB까지
app.json.ensure_ascii = False

STARTED_AT = time.time()


def _token_problem():
    """토큰이 맞으면 None, 아니면 (답, 상태 코드)."""
    expected = os.environ.get("KEEPER_ENDPOINT_TOKEN", "")
    if not expected:
        return jsonify(error="token_not_set", message="서버에 KEEPER_ENDPOINT_TOKEN이 설정돼 있지 않아요."), 503
    given = request.headers.get("Authorization", "")
    if given[:7].lower() == "bearer ":
        given = given[7:]
    if not hmac.compare_digest(given.strip().encode("utf-8"), expected.encode("utf-8")):
        return jsonify(error="unauthorized", message="토큰이 맞지 않아요."), 401
    return None


@app.get("/")
def root():
    return jsonify(service="kiwoot-keeper", ok=True)


@app.get("/health")
def health():
    problem = _token_problem()
    if problem:
        return problem
    return jsonify(ok=True, uptime_s=round(time.time() - STARTED_AT, 1), **runtime.status())


@app.post("/warm")
def warm():
    problem = _token_problem()
    if problem:
        return problem
    was_loaded = runtime.is_loaded()
    try:
        runtime.load()
    except runtime.ModelNotReady as error:
        return jsonify(error="model_not_ready", message=str(error)), 503
    answer = runtime.status()   # load_ms(모델을 올리는 데 걸린 시간)가 들어 있어요
    answer.update(ok=True, cold=not was_loaded)
    return jsonify(answer)


@app.post("/judge")
def judge():
    problem = _token_problem()
    if problem:
        return problem
    body = request.get_json(silent=True)
    text = body.get("text") if isinstance(body, dict) else None
    if not isinstance(text, str) or not text.strip():
        return jsonify(error="bad_request", message='{"text": "채팅 한 줄"} 모양으로 보내요.'), 400
    if len(text) > runtime.MAX_CHARS:
        return jsonify(error="too_long", message=f"글은 {runtime.MAX_CHARS}자까지 받아요."), 400
    try:
        result = runtime.judge(text)
    except runtime.ModelNotReady as error:
        return jsonify(error="model_not_ready", message=str(error)), 503
    except Exception as error:  # 원문이 기록에 남지 않게, 오류의 종류만 적어요
        app.logger.error("judge failed: %s", type(error).__name__)
        return jsonify(error="judge_failed", message="판정하지 못했어요."), 500
    info = runtime.status()["model"]
    result["model"] = {"name": info["name"], "trained": info["trained"], "quantized": info["quantized"]}
    return jsonify(result)
