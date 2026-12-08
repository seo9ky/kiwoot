"""메모장에 쓴 둥지 지킴이 문장을 학습·평가 파일(jsonl)로 바꿔요.

평가 문장을 사람이 손으로 쓰기 쉽게 하려고 만들었어요(12/8 석이가 평가 문장을 직접 쓰기로 함).
JSON을 직접 쓰지 않고, 한 줄에 '구분 | 문장'만 적으면 돼요.

글 모양 (한 줄에 하나, # 로 시작하면 메모):
    정상 | 문장
    정상* | 문장                 * 는 헷갈리는 경우(hard)
    incite | 문장
    incite,solicit | 문장        구분이 여럿이면 쉼표로
    abuse@KOLD | 문장            @ 뒤는 공개 데이터 이름. source가 public이 되고 origin에 적혀요

돌리는 법 (저장소 맨 위에서):
    python3 scripts/keeper_text.py 내글.txt --split eval --author seoki
    python3 scripts/keeper_text.py 내글.txt --split eval --author seoki --dry-run   건수만 보기

- 결과는 keeper/data/<split>/<author>-<묶음 번호>.jsonl 에 새 파일로 써요. 있는 파일은 덮어쓰지 않아요.
- 화면에는 건수만 찍어요. 문장은 찍지 않아요.
- 다 쓰면 python3 scripts/check_data.py 로 검사하고, 평가 문장이면 석이가 --freeze-eval 로 고정해요.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter
from pathlib import Path
from typing import List, Tuple

sys.path.insert(0, str(Path(__file__).resolve().parent))

from check_data import LABELS, MAX_CHARS  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
NORMAL = ("정상", "normal", "")
PREFIX = {"train": "tr", "eval": "ev"}


class TextError(ValueError):
    pass


def parse_line(line: str, number: int) -> dict:
    """'구분 | 문장' 한 줄 → {labels, text, hard, origin}. 틀리면 TextError(줄 번호만, 문장은 넣지 않음)."""
    if "|" not in line:
        raise TextError(f"{number}번째 줄: '구분 | 문장' 모양이 아니에요.")
    head, text = line.split("|", 1)
    head, text = head.strip(), text.strip()
    if not text:
        raise TextError(f"{number}번째 줄: 문장이 비었어요.")
    if len(text) > MAX_CHARS:
        raise TextError(f"{number}번째 줄: 문장이 {MAX_CHARS}자를 넘어요.")
    hard = head.endswith("*")
    head = head.rstrip("*").strip()
    origin = ""
    if "@" in head:
        head, origin = (part.strip() for part in head.split("@", 1))
        if not origin:
            raise TextError(f"{number}번째 줄: @ 뒤에 공개 데이터 이름이 없어요.")
    if head in NORMAL:
        labels: List[str] = []
    else:
        labels = sorted({part.strip() for part in re.split(r"[,\s]+", head) if part.strip()})
        wrong = [label for label in labels if label not in LABELS]
        if wrong:
            raise TextError(f"{number}번째 줄: 모르는 구분 {wrong}. 쓸 수 있는 것: 정상, {', '.join(LABELS)}")
    return {"labels": labels, "text": text, "hard": hard, "origin": origin}


def convert(source: str, split: str, author: str, batch: int) -> Tuple[List[dict], Counter]:
    rows, tally = [], Counter()
    for number, raw in enumerate(source.splitlines(), 1):
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        item = parse_line(line, number)
        row = {
            "id": f"{PREFIX[split]}-{author}-{batch:03d}{len(rows) + 1:03d}",
            "text": item["text"],
            "labels": item["labels"],
            "source": "public" if item["origin"] else "written",
            "author": author,
        }
        if item["origin"]:
            row["origin"] = f"{item['origin']} (라이선스 확인 필요)"
        if item["hard"]:
            row["hard"] = True
        rows.append(row)
        for label in item["labels"] or ["정상"]:
            tally[label] += 1
        tally["hard"] += item["hard"]
    return rows, tally


def next_batch(folder: Path, author: str) -> int:
    used = [int(m.group(1)) for p in folder.glob(f"{author}-*.jsonl") if (m := re.fullmatch(rf"{author}-(\d+)\.jsonl", p.name))]
    return max(used, default=0) + 1


def main(argv: List[str] = None) -> int:
    parser = argparse.ArgumentParser(description="메모장 글 → 둥지 지킴이 jsonl")
    parser.add_argument("path", type=Path)
    parser.add_argument("--split", choices=["train", "eval"], required=True)
    parser.add_argument("--author", required=True, help="영문 소문자·숫자. 예: seoki")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args(argv)
    if not re.fullmatch(r"[a-z0-9]+", args.author):
        print("author는 영문 소문자와 숫자로 적어요. 예: seoki")
        return 1
    folder = ROOT / "keeper" / "data" / args.split
    folder.mkdir(parents=True, exist_ok=True)
    batch = next_batch(folder, args.author)
    try:
        rows, tally = convert(args.path.read_text(encoding="utf-8"), args.split, args.author, batch)
    except TextError as e:
        print(f"고칠 곳: {e}")
        return 1
    parts = [f"정상 {tally['정상']}"] + [f"{k} {tally[k]}" for k in LABELS] + [f"헷갈리는 경우 {tally['hard']}"]
    print(f"{len(rows)}줄 · " + " · ".join(parts))
    if args.dry_run:
        print("--dry-run이라 파일을 쓰지 않았어요.")
        return 0
    out = folder / f"{args.author}-{batch:03d}.jsonl"
    if out.exists():
        print(f"{out.relative_to(ROOT)}이 이미 있어요. 덮어쓰지 않아요.")
        return 1
    out.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")
    print(f"썼어요: {out.relative_to(ROOT)}. 다음: python3 scripts/check_data.py")
    return 0


if __name__ == "__main__":
    sys.exit(main())
