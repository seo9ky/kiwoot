#!/usr/bin/env python3
"""판정 함수가 얼마나 빠른지 재요. 파이썬 기본 기능만 써요.

쓰는 법
    python3 measure.py https://<배포 주소> --token-file ../../secrets/keeper_token   # 토큰을 파일에서 읽어요(화면에 안 나와요)
    KEEPER_ENDPOINT_TOKEN=... python3 measure.py http://127.0.0.1:8787 --n 20       # 환경 변수로 줘도 돼요
    --json-out 결과.json 을 붙이면 마지막 요약을 파일로도 써요

토큰은 화면, 기록, 결과 파일 어디에도 찍지 않아요.

재는 것
    1) 처음 요청: 쉬던 함수가 모델을 올리느라 걸리는 시간 (새로 배포한 직후에 재요)
    2) 이어지는 요청: 채팅 한 줄의 판정 시간 (가운데 값, 100번 중 95번째 값)

보내는 문장은 뜻이 평범한 시험 문장이에요. 실제 채팅이나 학습·평가 문장을 넣지 않아요.
"""
from __future__ import annotations

import argparse
import json
import os
import statistics
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

SAMPLES = [
    "오늘 장 어떻게 보세요?",
    "저는 조금 더 지켜보려고요.",
    "점심 먹고 다시 올게요",
    "공시 올라온 거 보셨어요? 생각보다 내용이 길던데 다 읽어 보신 분 있나요",
    "어제 발표 내용을 다시 읽어 봤는데 지난번이랑 크게 달라진 건 없어 보여요. 다들 어떻게 보셨는지 궁금합니다. 저는 일단 기다려 보려고요.",
]
TARGET_MS = 300.0        # 채팅 판정의 목표(가안)
SERVER_PASS_MS = 150.0   # 서버 안에서 걸린 시간의 통과 기준(가안). 웹 서버가 이 함수를 부르는 시간을 남겨 둔 값


def call(base: str, method: str, path: str, token: str, body=None, timeout: float = 60.0):
    """한 번 불러서 (상태 코드, 답, 걸린 ms)를 돌려줘요."""
    data = None if body is None else json.dumps(body).encode("utf-8")
    request = urllib.request.Request(base.rstrip("/") + path, data=data, method=method)
    request.add_header("Content-Type", "application/json")
    if token:
        request.add_header("Authorization", "Bearer " + token)
    # 내 컴퓨터 안의 주소(127.0.0.1, localhost)는 프록시를 거치지 않게 해요
    host = (urllib.parse.urlsplit(base).hostname or "").lower()
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({})) if host in ("127.0.0.1", "localhost") else urllib.request.build_opener()
    started = time.perf_counter()
    try:
        with opener.open(request, timeout=timeout) as response:
            raw, code = response.read(), response.status
    except urllib.error.HTTPError as error:
        raw, code = error.read(), error.code
    elapsed = (time.perf_counter() - started) * 1000
    try:
        answer = json.loads(raw.decode("utf-8"))
    except ValueError:
        answer = {"raw": raw[:200].decode("utf-8", "replace")}
    return code, answer, elapsed


def percentile(values, q: float) -> float:
    ordered = sorted(values)
    if not ordered:
        return float("nan")
    index = min(len(ordered) - 1, max(0, round(q * (len(ordered) - 1))))
    return ordered[index]


def main() -> int:
    parser = argparse.ArgumentParser(description="둥지 지킴이 판정 함수의 속도를 재요.")
    parser.add_argument("url", help="배포 주소. 예: https://kiwoot-keeper.vercel.app")
    parser.add_argument("--n", type=int, default=50, help="이어서 보낼 요청 수(기본 50)")
    parser.add_argument("--token-file", help="토큰이 한 줄 적힌 파일(예: ../../secrets/keeper_token). 주면 환경 변수보다 먼저 써요")
    parser.add_argument("--json-out", help="마지막 요약(토큰 없음)을 이 파일에도 써요")
    args = parser.parse_args()

    if args.token_file:
        try:
            with open(args.token_file, encoding="utf-8") as handle:
                token = handle.readline().strip()
        except OSError as error:
            print(f"토큰 파일을 읽지 못했어요: {type(error).__name__}")
            return 2
    else:
        token = os.environ.get("KEEPER_ENDPOINT_TOKEN", "")
    if not token:
        print("토큰이 없어요. --token-file로 파일을 주거나 KEEPER_ENDPOINT_TOKEN 환경 변수를 넣고 다시 돌려요.")
        return 2

    try:
        code, answer, _ = call(args.url, "GET", "/", "")
    except (urllib.error.URLError, OSError) as error:
        print(f"주소에 닿지 않아요: {error}")
        return 2
    if code != 200:
        print(f"주소에 닿지 않아요(상태 {code}). 주소를 확인해요.")
        return 2

    # 1) 처음 요청
    code, first, first_ms = call(args.url, "POST", "/judge", token, {"text": SAMPLES[0]})
    if code != 200:
        print(f"판정 요청이 실패했어요(상태 {code}): {first.get('message') or first}")
        return 1
    print("① 처음 요청")
    if first.get("cold"):
        print(f"   모델을 새로 올렸어요. 올리는 데 {first['ms']['load']:.0f}ms, 요청 전체(왕복) {first_ms:.0f}ms")
    else:
        print(f"   이미 깨어 있었어요(왕복 {first_ms:.0f}ms). 처음 부를 때를 재려면 새로 배포한 직후에 돌려요.")
    model = first.get("model") or {}
    print(f"   모델: {model.get('name')} · 학습됨 {model.get('trained')} · 양자화 {model.get('quantized')}")

    # 2) 이어지는 요청
    round_trip, server_total, server_model, tokens = [], [], [], []
    for index in range(max(1, args.n)):
        code, answer, elapsed = call(args.url, "POST", "/judge", token, {"text": SAMPLES[index % len(SAMPLES)]})
        if code != 200:
            print(f"   {index + 1}번째 요청 실패(상태 {code})")
            continue
        round_trip.append(elapsed)
        server_total.append(answer["ms"]["total"])
        server_model.append(answer["ms"]["model"])
        tokens.append(answer["tokens"])
        time.sleep(0.05)
    if not server_total:
        print("이어지는 요청이 모두 실패했어요.")
        return 1

    def line(name, values):
        return f"   {name:<22} 가운데 {statistics.median(values):7.1f}ms · 95번째 {percentile(values, 0.95):7.1f}ms · 가장 김 {max(values):7.1f}ms"

    print(f"② 이어지는 요청 {len(server_total)}번 (토큰 {min(tokens)}~{max(tokens)}개)")
    print(line("서버 안(판정 전체)", server_total))
    print(line("서버 안(모델만)", server_model))
    print(line("왕복(내 컴퓨터에서)", round_trip))

    p95 = percentile(server_total, 0.95)
    verdict = "통과" if p95 <= SERVER_PASS_MS else "기준 넘음"
    print(f"③ 판단(가안): 서버 안 95번째 값 {p95:.1f}ms → {verdict} (기준 {SERVER_PASS_MS:.0f}ms, 채팅 판정 목표 {TARGET_MS:.0f}ms)")
    print("   왕복 시간에는 내 컴퓨터에서 서버까지의 거리가 들어 있어요. 채팅에서는 웹 서버가 같은 지역에서 부르니 더 짧아요.")

    summary = {
        "first_cold": bool(first.get("cold")),
        "first_load_ms": first["ms"]["load"],
        "first_round_trip_ms": round(first_ms, 1),
        "n": len(server_total),
        "server_total_p50_ms": round(statistics.median(server_total), 1),
        "server_total_p95_ms": round(p95, 1),
        "server_model_p50_ms": round(statistics.median(server_model), 1),
        "round_trip_p50_ms": round(statistics.median(round_trip), 1),
        "round_trip_p95_ms": round(percentile(round_trip, 0.95), 1),
        "model": model,
    }
    print("④ 기록용 한 줄(결과 표에 붙여요)")
    print("   " + json.dumps(summary, ensure_ascii=False))
    if args.json_out:
        with open(args.json_out, "w", encoding="utf-8") as handle:
            json.dump(summary, handle, ensure_ascii=False, indent=2)
            handle.write("\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
