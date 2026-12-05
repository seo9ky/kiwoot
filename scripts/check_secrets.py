#!/usr/bin/env python3
"""비밀값 검사: 키·토큰·비밀번호가 저장소에 들어가지 않았는지 찾아요.

쓰는 법
    python3 scripts/check_secrets.py

찾으면
    1) 그 값을 파일에서 지워요.  2) 석이에게 바로 알려요(이미 올라갔다면 키를 새로 발급해야 해요).
    찾은 값은 화면에 앞의 몇 글자만 보여 줘요.

이 검사는 흔한 모양만 잡아요. 통과했다고 비밀값이 없다는 보장은 아니에요.
"""
from __future__ import annotations

import re
import sys
from pathlib import Path
from typing import List

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _common import ROOT, Problem, print_problems, read_text, rel, repo_files  # noqa: E402

PATTERNS = [
    ("Anthropic(Claude) API 키", re.compile(r"sk-ant-[A-Za-z0-9_\-]{20,}")),
    ("sk-로 시작하는 API 키", re.compile(r"\bsk-(?:proj-)?[A-Za-z0-9_\-]{32,}")),
    ("Supabase 비밀 키", re.compile(r"\bsb_secret_[A-Za-z0-9_\-]{16,}")),
    ("JWT 토큰(Supabase 키일 수 있음)", re.compile(r"\beyJ[A-Za-z0-9_\-]{10,}\.eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}")),
    ("Hugging Face 토큰", re.compile(r"\bhf_[A-Za-z0-9]{30,}")),
    ("RunPod API 키", re.compile(r"\brpa_[A-Za-z0-9]{30,}")),
    ("GitHub 토큰", re.compile(r"\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})")),
    ("비밀 키 파일 내용", re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----")),
    ("비밀번호가 든 DB 주소", re.compile(r"postgres(?:ql)?://[^\s:/@]+:[^\s@/]{6,}@")),
    (
        "값이 적힌 키·비밀번호",
        re.compile(
            r"""(?ix)\b(?:app_?key|secret_?key|api_?key|access_?token|auth_?token|password|passwd)\b
                \s*[:=]\s*["']([^"'\s]{16,})["']"""
        ),
    ),
]

# 자리 표시로 쓴 값은 넘어가요 (예: YOUR-PASSWORD, <키>, ${ENV})
PLACEHOLDER = re.compile(r"your|example|sample|dummy|changeme|placeholder|password\]|x{6,}|\*{4,}|<|\$\{|\.\.\.", re.IGNORECASE)

SKIP_NAMES = {"package-lock.json", "pnpm-lock.yaml", "yarn.lock"}
ENV_OK = {".env.example"}


def _mask(value: str) -> str:
    return value[:6] + "…(가림)"


def find_problems(root: Path = ROOT) -> List[Problem]:
    problems: List[Problem] = []
    for path in repo_files(root):
        name = path.name
        if name in SKIP_NAMES:
            continue
        if (name == ".env" or name.startswith(".env.")) and name not in ENV_OK:
            problems.append(Problem("비밀값", rel(path, root), "환경 변수 파일은 저장소에 올리지 않아요. .gitignore를 확인해요."))
            continue
        text = read_text(path)
        if text is None:
            continue
        for number, line in enumerate(text.splitlines(), 1):
            for label, pattern in PATTERNS:
                found = pattern.search(line)
                if not found:
                    continue
                value = found.group(0)
                if PLACEHOLDER.search(value):
                    continue
                problems.append(Problem("비밀값", f"{rel(path, root)}:{number}", f"{label}로 보이는 값: {_mask(value)}"))
                break  # 한 줄에서는 하나만 알려요
    return problems


def main() -> int:
    return print_problems("비밀값 검사", find_problems())


if __name__ == "__main__":
    sys.exit(main())
