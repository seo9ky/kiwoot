#!/usr/bin/env python3
"""둥지 지킴이 모델 시험의 ①~③(README)을 한 번에 돌려요. 석이 컴퓨터에서 써요.

쓰는 법 (저장소 맨 위 폴더에서. VS Code의 Claude Code에게 시켜도 돼요)
    python3 keeper/serve/run_local_test.py

하는 일
    ① 준비   keeper/.venv(가상 환경)를 만들고 필요한 것을 깔아요. 처음 한 번은 몇 분 걸려요.
    ② 변환   keeper/train/export_onnx.py → keeper/serve/model/ 에 올릴 파일 4개
    ③ 시험   keeper/serve 단위 시험 → 판정 함수를 내 컴퓨터에 띄워 measure.py로 재기
    ④ 기록   keeper/results/keeper-local-<날짜-시각>.md 와 .json

지킬 것
    - 내 컴퓨터 안에서만 쓰는 임시 토큰을 이 스크립트가 만들어 메모리에만 들고 있어요. 화면·파일에 남기지 않아요.
    - 시험 문장은 뜻이 평범한 문장만 써요(measure.py, export_onnx.py 안의 SAMPLES).
    - Vercel에 올리는 일(README ④)은 하지 않아요.

옵션
    --skip-install   설치를 건너뛰어요(이미 깔았을 때)
    --skip-export    변환을 건너뛰고 지금 keeper/serve/model/ 에 있는 파일로 재요
    --model NAME     바탕 모델(기본 beomi/KcELECTRA-small-v2022)이나 학습한 모델 폴더
    --n 100          이어서 보낼 요청 수
    --no-venv        가상 환경을 만들지 않고 지금 파이썬을 그대로 써요

12/6 06:00: 클라우드 환경에서 --no-venv --skip-install --skip-export로 장난감 모델까지만 돌려 봤어요.
설치와 변환 단계는 석이 컴퓨터에서 처음 돌아요.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import platform
import re
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
import venv
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SERVE = ROOT / "keeper" / "serve"
TRAIN = ROOT / "keeper" / "train"
RESULTS = ROOT / "keeper" / "results"
VENV = ROOT / "keeper" / ".venv"  # 맨 위 .venv는 uv(둥지 리포트)가 써요. uv sync가 torch 등을 지우지 않게 따로 둬요(12/6)
MIN_PY = (3, 10)
SERVER_PASS_MS = 150.0   # measure.py와 같은 기준(가안)


def say(text: str = "") -> None:
    print(text, flush=True)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="둥지 지킴이 모델 시험 ①~③을 한 번에 돌려요.")
    parser.add_argument("--skip-install", action="store_true")
    parser.add_argument("--skip-export", action="store_true")
    parser.add_argument("--model", default="beomi/KcELECTRA-small-v2022")
    parser.add_argument("--n", type=int, default=100)
    parser.add_argument("--no-venv", action="store_true")
    return parser.parse_args()


def in_venv() -> bool:
    return sys.prefix != getattr(sys, "base_prefix", sys.prefix)


def venv_python() -> Path:
    return VENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def newer_python():
    for name in ("python3.12", "python3.13", "python3.11", "python3.10", "python3.14"):
        found = shutil.which(name)
        if found:
            return found
    return None


def restart_with(python: str) -> None:
    os.execv(python, [python, str(Path(__file__).resolve()), *sys.argv[1:]])


def run(cmd, cwd: Path, env=None) -> int:
    """화면에 그대로 보이며 돌려요."""
    say("   $ " + " ".join(str(part) for part in cmd))
    return subprocess.run([str(part) for part in cmd], cwd=str(cwd), env=env).returncode


def free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def wait_until_up(url: str, seconds: float = 40.0) -> bool:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    deadline = time.time() + seconds
    while time.time() < deadline:
        try:
            with opener.open(url, timeout=2) as response:
                if response.status == 200:
                    return True
        except OSError:
            time.sleep(0.3)
    return False


def machine_text() -> str:
    parts = [platform.system(), platform.release(), platform.machine()]
    if platform.system() == "Darwin":
        mac = platform.mac_ver()[0]
        if mac:
            parts[1] = "macOS " + mac
        try:
            chip = subprocess.run(["sysctl", "-n", "machdep.cpu.brand_string"], capture_output=True, text=True, timeout=5).stdout.strip()
            if chip:
                parts.append(chip)
        except (OSError, subprocess.SubprocessError):
            pass
    parts.append(f"CPU {os.cpu_count()}개")
    parts.append(f"파이썬 {platform.python_version()}")
    return " · ".join(part for part in parts if part)


def local_server_and_measure(python: str, n: int) -> dict:
    """판정 함수를 내 컴퓨터에 띄우고 measure.py로 재요. 임시 토큰은 이 함수 안에만 있어요."""
    port = free_port()
    url = f"http://127.0.0.1:{port}"
    env = dict(os.environ)
    env["KEEPER_ENDPOINT_TOKEN"] = secrets.token_urlsafe(24)
    env["KEEPER_MODEL_DIR"] = str(SERVE / "model")
    env["NO_PROXY"] = env["no_proxy"] = "127.0.0.1,localhost"
    with tempfile.TemporaryDirectory() as tmp:
        log_path = Path(tmp) / "server.log"
        summary_path = Path(tmp) / "measure.json"
        with open(log_path, "w", encoding="utf-8") as log:
            server = subprocess.Popen(
                [python, "-m", "flask", "--app", "app", "run", "--host", "127.0.0.1", "--port", str(port), "--no-reload", "--no-debugger"],
                cwd=str(SERVE), env=env, stdout=log, stderr=subprocess.STDOUT,
            )
            try:
                if not wait_until_up(url + "/"):
                    tail = log_path.read_text(encoding="utf-8", errors="replace")[-1500:]
                    say("   판정 함수가 뜨지 않았어요. 서버 기록 끝부분:")
                    say(tail)
                    return {"ok": False, "why": "server_not_up"}
                say(f"   판정 함수를 {url} 에 띄웠어요. 재기 시작")
                result = subprocess.run(
                    [python, "measure.py", url, "--n", str(n), "--json-out", str(summary_path)],
                    cwd=str(SERVE), env=env, capture_output=True, text=True, timeout=900,
                )
                say(result.stdout.rstrip())
                if result.returncode != 0:
                    say(result.stderr[-1500:])
                    return {"ok": False, "why": f"measure_exit_{result.returncode}"}
                measured = json.loads(summary_path.read_text(encoding="utf-8"))
                measured["ok"] = True
                return measured
            finally:
                server.terminate()
                try:
                    server.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    server.kill()


def fmt(value, unit: str = "ms") -> str:
    return "—" if value is None else f"{value:.1f}{unit}"


def write_results(record: dict) -> Path:
    RESULTS.mkdir(parents=True, exist_ok=True)
    stamp = dt.datetime.now().strftime("%Y%m%d-%H%M")
    json_path = RESULTS / f"keeper-local-{stamp}.json"
    md_path = RESULTS / f"keeper-local-{stamp}.md"
    json_path.write_text(json.dumps(record, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    info = record.get("export_info") or {}
    check = info.get("check") or {}
    local = info.get("local_ms") or {}
    versions = info.get("versions") or {}
    measured = record.get("measure") or {}
    tests = record.get("tests") or {}
    size_line = "—"
    if info.get("bytes"):
        size_line = f"{info['bytes'] / 1e6:.1f}MB ({'8비트' if info.get('quantized') else '줄이지 않음'}) · 줄이기 전 {info.get('fp32_bytes', 0) / 1e6:.1f}MB"
    p95 = measured.get("server_total_p95_ms")
    rows = [
        ("바탕 모델", f"{info.get('model', '—')} · {'학습됨' if info.get('trained') else '학습 전(점수는 뜻 없음)'}", ""),
        ("올릴 모델 크기", size_line, "50MB 넘으면 저장소에 올리지 않음"),
        ("내보내기 방식", f"{info.get('exporter', '—')} · opset {info.get('opset', '—')}", ""),
        ("원래 모델과 ONNX 차이", str(check.get("torch_vs_onnx_max_diff", "—")), "0.001 미만"),
        ("줄이면서 달라진 점수", str(check.get("int8_vs_fp32_max_score_diff", "—")), "참고"),
        ("토큰 나누기가 같은 문장", str(check.get("same_tokens", "—")), "모두 같아야 함"),
        ("모델만 한 줄(1스레드)", f"가운데 {fmt(local.get('int8_p50') or local.get('fp32_p50'))} · 95번째 {fmt(local.get('int8_p95') or local.get('fp32_p95'))}", "참고"),
        ("단위 시험", tests.get("text", "—"), "모두 통과"),
        ("처음 판정(모델 올리기 / 왕복)", f"{fmt(measured.get('first_load_ms'))} / {fmt(measured.get('first_round_trip_ms'))}", "Vercel에서는 10초 안"),
        ("서버 안 판정 전체", f"가운데 {fmt(measured.get('server_total_p50_ms'))} · 95번째 {fmt(p95)}", f"95번째 {SERVER_PASS_MS:.0f}ms 이하"),
        ("왕복(내 컴퓨터 안)", f"가운데 {fmt(measured.get('round_trip_p50_ms'))} · 95번째 {fmt(measured.get('round_trip_p95_ms'))}", "참고"),
        ("컴퓨터", record.get("machine", "—"), ""),
        ("버전", ", ".join(f"{k} {v}" for k, v in versions.items()) or "—", ""),
    ]
    lines = [
        f"# 둥지 지킴이 모델 시험 결과 — 내 컴퓨터 ({record['finished_at']})",
        "",
        f"한 줄 판단: **{record['verdict']}**",
        "",
        "| 항목 | 결과 | 기준(가안) |",
        "| - | - | - |",
        *[f"| {a} | {b} | {c} |" for a, b, c in rows],
        "",
        "내 컴퓨터에서 잰 값이에요. Vercel의 CPU와 네트워크는 달라서 README ④⑤로 다시 재요.",
        "학습 전 모델이면 점수에는 뜻이 없어요. 크기와 시간만 봐요.",
    ]
    if record.get("problems"):
        lines += ["", "## 막힌 곳", "", *[f"- {item}" for item in record["problems"]]]
    md_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return md_path


def main() -> int:
    args = parse_args()
    os.chdir(ROOT)

    # 파이썬 판과 가상 환경
    if sys.version_info < MIN_PY:
        other = newer_python()
        if other and os.environ.get("KIWOOT_RESTARTED") != "1":
            os.environ["KIWOOT_RESTARTED"] = "1"
            say(f"지금 파이썬({platform.python_version()})이 옛것이라 {other}로 다시 시작해요.")
            restart_with(other)
        say("파이썬 3.10 이상이 필요해요. conda나 python.org에서 3.12를 깔고 다시 해요.")
        return 2
    if not args.no_venv and not in_venv():
        python = venv_python()
        if not python.exists():
            say(f"① 가상 환경 만들기 → {VENV.relative_to(ROOT)}/ (저장소에는 올라가지 않아요)")
            venv.EnvBuilder(with_pip=True).create(str(VENV))
        say("   가상 환경 안에서 다시 시작해요")
        restart_with(str(python))
    python = sys.executable

    started = dt.datetime.now().astimezone()
    record = {"started_at": started.isoformat(timespec="seconds"), "machine": machine_text(), "problems": []}
    say(f"컴퓨터: {record['machine']}")

    # ① 설치
    if args.skip_install:
        say("① 설치는 건너뛰어요(--skip-install)")
    else:
        say("① 필요한 것 깔기 (처음 한 번은 몇 분 걸려요)")
        code = run([python, "-m", "pip", "install", "--disable-pip-version-check",
                    "-r", TRAIN / "requirements.txt", "-r", SERVE / "requirements.txt"], cwd=ROOT)
        if code != 0:
            record["problems"].append(f"설치 실패(종료 코드 {code}). 위의 pip 오류를 봐요")

    # ② 변환
    if args.skip_export:
        say("② 변환은 건너뛰어요(--skip-export). 지금 있는 keeper/serve/model/ 로 재요")
    elif not record["problems"]:
        say("② 모델 바꾸기(export_onnx.py)")
        code = run([python, TRAIN / "export_onnx.py", "--model", args.model], cwd=ROOT)
        if code != 0:
            record["problems"].append(f"변환에서 문제(종료 코드 {code}). 위의 출력을 봐요")
    info_path = SERVE / "model" / "export_info.json"
    if info_path.exists():
        record["export_info"] = json.loads(info_path.read_text(encoding="utf-8"))

    # ③ 시험
    if not (SERVE / "model" / "model.onnx").exists():
        record["problems"].append("keeper/serve/model/model.onnx가 없어서 판정 함수를 띄우지 않았어요")
    else:
        say("③ 판정 함수 단위 시험")
        tests = subprocess.run([python, "-m", "unittest", "discover", "-s", "tests"], cwd=str(SERVE), capture_output=True, text=True)
        ran = re.search(r"Ran (\d+) test", tests.stderr)
        passed = tests.returncode == 0
        record["tests"] = {"ok": passed, "ran": int(ran.group(1)) if ran else None,
                           "text": f"{ran.group(1) if ran else '?'}개 {'통과' if passed else '실패 있음'}"}
        say(f"   {record['tests']['text']}")
        if not passed:
            say(tests.stderr[-2000:])
            record["problems"].append("단위 시험 실패")
        say("   판정 함수를 내 컴퓨터에 띄워 재기")
        record["measure"] = local_server_and_measure(python, args.n)
        if not record["measure"].get("ok"):
            record["problems"].append(f"내 컴퓨터에서 재기 실패({record['measure'].get('why')})")

    # ④ 기록
    p95 = (record.get("measure") or {}).get("server_total_p95_ms")
    if record["problems"]:
        record["verdict"] = "막힌 곳이 있어요(아래 '막힌 곳')"
    elif p95 is not None and p95 <= SERVER_PASS_MS:
        record["verdict"] = f"내 컴퓨터에서는 통과(서버 안 95번째 {p95:.1f}ms ≤ {SERVER_PASS_MS:.0f}ms). 다음은 Vercel(README ④)"
    else:
        record["verdict"] = "기준을 넘었어요. 결과 표를 보고 석이와 정해요"
    record["finished_at"] = dt.datetime.now().astimezone().strftime("%Y-%m-%d %H:%M")
    path = write_results(record)
    say()
    say(f"④ 결과를 썼어요 → {path.relative_to(ROOT)}")
    say(f"   {record['verdict']}")
    return 0 if not record["problems"] else 1


if __name__ == "__main__":
    sys.exit(main())
