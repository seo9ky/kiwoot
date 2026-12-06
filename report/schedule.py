#!/usr/bin/env python3
"""하루 업데이트(report/update.py)를 맥의 예약 실행(launchd)에 걸고, 보고, 풀어요 (석이 컴퓨터).

평일(월~금) 16:30에 저장소 맨 위에서 `uv run python -m report.update`를 돌려요.
    - 그 시각에 맥이 잠들어 있으면 깨어난 뒤 한 번 돌아요. 다음 날 오전에 깨면 update.py가 어제까지만 받아요(오후 4시 기준).
    - 키움은 IP를 등록한 곳에서만 받으니, 다른 와이파이에 있으면 일봉 받기가 실패해요. 그래도 반응·둥지 단계는 돌아요.
    - 공휴일에도 돌지만 새 일봉이 없어 바뀌는 것이 없어요.
    - 기록: report/data/cache/update.log (저장소에 올리지 않아요). 키 값은 찍히지 않아요.

돌리기(석이)
    uv run python -m report.schedule              무엇을 걸지 보기만(아무것도 바꾸지 않아요)
    uv run python -m report.schedule --install    걸기(다시 걸면 새 설정으로 바꿔요)
    uv run python -m report.schedule --status     걸려 있는지, 마지막 결과
    uv run python -m report.schedule --run-now    지금 한 번 돌리기(시험용)
    uv run python -m report.schedule --uninstall  풀기
설정 파일은 ~/Library/LaunchAgents/com.kiwoot.update.plist 하나예요. 이 저장소 밖에 생겨요.
"""
from __future__ import annotations

import argparse
import os
import plistlib
import shutil
import subprocess
import sys
from pathlib import Path
from typing import List, Optional

ROOT = Path(__file__).resolve().parents[1]
LABEL = "com.kiwoot.update"
PLIST = Path.home() / "Library" / "LaunchAgents" / f"{LABEL}.plist"
LOG = ROOT / "report" / "data" / "cache" / "update.log"
HOUR, MINUTE = 16, 30   # 한국시간. update.py의 기준(16:00)보다 늦게
WEEKDAYS = (1, 2, 3, 4, 5)  # launchd: 0·7=일요일, 1=월요일


def job(repo: Path, uv: str, log: Path, hour: int = HOUR, minute: int = MINUTE) -> dict:
    """launchd 설정 내용을 만들어요.

    Args:
        repo: 저장소 맨 위 폴더(여기서 돌려요)
        uv: uv 실행 파일의 절대 경로(launchd는 PATH가 짧아서)
        log: 출력과 오류를 덧붙여 쓸 파일
        hour, minute: 돌릴 시각(이 맥의 시간대 기준)

    Returns:
        plistlib로 쓸 수 있는 dict.
    """
    return {
        "Label": LABEL,
        "ProgramArguments": [uv, "run", "python", "-m", "report.update"],
        "WorkingDirectory": str(repo),
        "StartCalendarInterval": [{"Weekday": d, "Hour": hour, "Minute": minute} for d in WEEKDAYS],
        "StandardOutPath": str(log),
        "StandardErrorPath": str(log),
        "EnvironmentVariables": {"PATH": f"{Path(uv).parent}:/usr/bin:/bin", "PYTHONUNBUFFERED": "1"},
        "RunAtLoad": False,
    }


def _launchctl(*args: str) -> subprocess.CompletedProcess:
    return subprocess.run(["launchctl", *args], capture_output=True, text=True)


def _target() -> str:
    return f"gui/{os.getuid()}/{LABEL}"


def install(content: dict) -> None:
    PLIST.parent.mkdir(parents=True, exist_ok=True)
    LOG.parent.mkdir(parents=True, exist_ok=True)
    _launchctl("bootout", _target())  # 이미 걸려 있으면 먼저 풀어요(없으면 실패해도 괜찮아요)
    PLIST.write_bytes(plistlib.dumps(content))
    r = _launchctl("bootstrap", f"gui/{os.getuid()}", str(PLIST))
    if r.returncode != 0:
        sys.exit(f"예약을 걸지 못했어요: {r.stderr.strip() or r.stdout.strip()}")
    print(f"걸었어요: 평일 {HOUR:02d}:{MINUTE:02d}. 설정 {PLIST}, 기록 {LOG.relative_to(ROOT)}")


def uninstall() -> None:
    _launchctl("bootout", _target())
    if PLIST.exists():
        PLIST.unlink()
    print("풀었어요.")


def status() -> None:
    r = _launchctl("print", _target())
    if r.returncode != 0:
        print("걸려 있지 않아요.")
        return
    keep = ("state =", "runs =", "last exit code", "pid =")
    for line in r.stdout.splitlines():
        if any(k in line for k in keep):
            print("  " + line.strip())
    if LOG.exists():
        tail = LOG.read_text(encoding="utf-8", errors="replace").splitlines()[-5:]
        print("기록 마지막 5줄:")
        for line in tail:
            print("  " + line)


def main(argv: Optional[List[str]] = None) -> int:
    p = argparse.ArgumentParser(description="하루 업데이트 예약 실행(launchd)")
    g = p.add_mutually_exclusive_group()
    g.add_argument("--install", action="store_true", help="걸기")
    g.add_argument("--uninstall", action="store_true", help="풀기")
    g.add_argument("--status", action="store_true", help="걸려 있는지 보기")
    g.add_argument("--run-now", action="store_true", help="지금 한 번 돌리기")
    a = p.parse_args(argv)

    if sys.platform != "darwin":
        sys.exit("맥(launchd)에서만 써요.")
    if a.uninstall:
        uninstall()
        return 0
    if a.status:
        status()
        return 0
    if a.run_now:
        r = _launchctl("kickstart", _target())
        print("돌렸어요. 기록은 " + str(LOG.relative_to(ROOT)) if r.returncode == 0 else "먼저 --install로 걸어요.")
        return 0 if r.returncode == 0 else 1

    uv = shutil.which("uv")
    if not uv:
        sys.exit("uv를 찾지 못했어요. brew install uv 뒤에 다시 해요.")
    content = job(ROOT, uv, LOG)
    if a.install:
        install(content)
    else:
        print(plistlib.dumps(content).decode())
        print("보기만 했어요. 걸려면 --install")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
