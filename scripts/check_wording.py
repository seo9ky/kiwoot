#!/usr/bin/env python3
"""화면 문구 검사: nest/ 안의 코드에 '쓰지 않기로 한 말'이 있는지 찾아요.

쓰는 법
    python3 scripts/check_wording.py

보는 곳
    nest/ 안의 코드 파일(.ts .tsx .js .jsx .json .html .mdx .css 등). 설명 글(.md)은 보지 않아요.

한 줄만 예외로 두려면
    그 줄에  wording-ok: 이유  를 주석으로 적어요. 예외는 석이에게 먼저 물어요.
"""
from __future__ import annotations

import re
import sys
from pathlib import Path
from typing import List

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _common import ROOT, Problem, print_problems, read_text, rel, repo_files  # noqa: E402

# (보여 줄 낱말, 찾는 모양, 왜 안 쓰는지)
# 낱말을 더하거나 빼는 것은 기획이 바뀌는 일이에요. 석이에게 먼저 물어요.
BANNED = [
    ("예측", r"예측", "키웃키웃은 앞날을 말하지 않아요. '과거 사례', '과거 반응'처럼 있었던 일로 적어요."),
    ("추천", r"추천", "종목이나 매매를 권하는 말로 읽혀요."),
    ("목표가", r"목표가|목표\s*주가", "목표 가격을 말하지 않아요."),
    ("매수 의견", r"매수\s*의견", "매수 의견을 말하지 않아요."),
    ("확률", r"확률", "오를 가능성을 숫자로 말하지 않아요. 건수만 보여 줘요."),
    ("정치인", r"정치인", "화면에서는 '정부', '발언'이라고 써요."),
    ("테마주", r"테마주", "화면에서는 '관련 섹터', '관련 종목'이라고 써요."),
    ("대통령", r"대통령", "화면에서는 '정부', '발언'이라고 써요."),
]

# 이름이 바뀐 것 (12/5에 정함)
RENAMED = [
    ("둥지 내보내기", r"둥지\s*내보내기", "'채팅 정지'로 바뀌었어요."),
    ("접힌 채팅", r"접힌\s*(채팅|글)|채팅\s*접기|글\s*접기", "'가린 채팅'이라고 써요."),
    ("등락률순", r"등락률\s*순", "등락률순 정렬은 두지 않아요(시가총액순, 보유수량순, 보유금액순)."),
]

RULES = [(label, re.compile(pattern), why) for label, pattern, why in BANNED + RENAMED]

SCAN_DIR = "nest"
SUFFIXES = {".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json", ".html", ".mdx", ".css"}
SKIP_NAMES = {"package-lock.json", "pnpm-lock.yaml", "yarn.lock"}
OK_MARK = "wording-ok"


def find_problems(root: Path = ROOT) -> List[Problem]:
    problems: List[Problem] = []
    base = root / SCAN_DIR
    if not base.is_dir():
        return problems
    for path in repo_files(root):
        try:
            path.relative_to(base)
        except ValueError:
            continue
        if path.suffix.lower() not in SUFFIXES or path.name in SKIP_NAMES:
            continue
        text = read_text(path)
        if text is None:
            continue
        for number, line in enumerate(text.splitlines(), 1):
            if OK_MARK in line:
                continue
            for label, pattern, why in RULES:
                if pattern.search(line):
                    problems.append(Problem("문구", f"{rel(path, root)}:{number}", f"'{label}' → {why}"))
    return problems


def main() -> int:
    return print_problems("화면 문구 검사", find_problems())


if __name__ == "__main__":
    sys.exit(main())
