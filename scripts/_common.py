"""검사 스크립트들이 같이 쓰는 도구예요. 파이썬 기본 기능만 써요(따로 설치할 것 없음)."""
from __future__ import annotations

import os
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import List, Optional

# 저장소 맨 위 폴더 (이 파일의 한 칸 위)
ROOT = Path(__file__).resolve().parent.parent

# git이 없을 때 훑지 않는 폴더
SKIP_DIRS = {
    ".git", "node_modules", ".next", "out", ".vercel",
    "__pycache__", ".venv", "venv", ".pytest_cache", ".ipynb_checkpoints",
}

MAX_BYTES = 2_000_000  # 이보다 큰 파일은 글로 읽지 않아요


@dataclass
class Problem:
    kind: str          # 어떤 검사인지 (문구, 비밀값, 데이터)
    where: str         # 파일 경로(와 줄 번호)
    message: str       # 무엇이 문제인지. 비밀값이나 문장 원문은 넣지 않아요.
    level: str = "error"   # "error"는 검사 실패, "warn"은 알림만


def repo_files(root: Path = ROOT) -> List[Path]:
    """저장소 안의 파일 목록.

    git 저장소면 git이 아는 파일(올라간 파일 + 새 파일)만 보고, .gitignore로 빼 둔 파일은 보지 않아요.
    git 저장소가 아니면 폴더를 직접 훑어요.
    """
    try:
        done = subprocess.run(
            ["git", "-C", str(root), "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
            capture_output=True,
            check=True,
        )
        names = [n for n in done.stdout.decode("utf-8", "replace").split("\0") if n]
        files = [root / n for n in names]
        return sorted(f for f in files if f.is_file())
    except (OSError, subprocess.CalledProcessError):
        pass

    found: List[Path] = []
    for folder, subfolders, names in os.walk(root):
        subfolders[:] = [d for d in subfolders if d not in SKIP_DIRS]
        for name in names:
            found.append(Path(folder) / name)
    return sorted(found)


def read_text(path: Path) -> Optional[str]:
    """글 파일이면 내용을, 그림·모델 같은 파일이거나 너무 크면 None을 돌려줘요."""
    try:
        if path.stat().st_size > MAX_BYTES:
            return None
        raw = path.read_bytes()
    except OSError:
        return None
    if b"\0" in raw[:8192]:
        return None
    return raw.decode("utf-8", "replace")


def rel(path: Path, root: Path = ROOT) -> str:
    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return path.as_posix()


def print_problems(title: str, problems: List[Problem]) -> int:
    """문제를 화면에 적고, 검사를 실패로 볼지(1) 통과로 볼지(0) 돌려줘요."""
    errors = [p for p in problems if p.level == "error"]
    warns = [p for p in problems if p.level != "error"]
    for p in errors:
        print(f"  [문제] {p.where}  {p.message}")
    for p in warns:
        print(f"  [알림] {p.where}  {p.message}")
    if errors:
        print(f"✗ {title}: 문제 {len(errors)}건" + (f", 알림 {len(warns)}건" if warns else ""))
        return 1
    print(f"✓ {title}: 통과" + (f" (알림 {len(warns)}건)" if warns else ""))
    return 0
