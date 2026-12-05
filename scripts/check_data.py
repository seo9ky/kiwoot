#!/usr/bin/env python3
"""둥지 지킴이 데이터 검사: 학습·평가 문장 파일의 모양과 약속을 확인해요.

쓰는 법
    python3 scripts/check_data.py                 검사
    python3 scripts/check_data.py --freeze-eval   평가 문장을 '고정'해요(석이만. 한 번만)

보는 곳
    moderation/data/train/*.jsonl   학습 문장
    moderation/data/eval/*.jsonl    평가 문장
    moderation/data/eval.lock       평가 문장을 고정한 표시

확인하는 약속 (자세한 것은 moderation/LABELING.md)
    - 한 줄에 문장 하나(JSON). 칸: id, text, labels, source, author
    - id는 겹치지 않고, 학습은 tr-, 평가는 ev-로 시작
    - 같은 문장이 학습과 평가에 함께 있으면 안 돼요
    - 평가 문장을 만든 사람은 학습 문장을 만들지 않아요
    - 평가 문장은 고정한 뒤에 바꾸지 않아요

이 검사는 문장 원문을 화면에 적지 않아요. id와 줄 번호만 적어요.
"""
from __future__ import annotations

import datetime as _dt
import hashlib
import json
import re
import sys
import unicodedata
from collections import Counter
from pathlib import Path
from typing import Dict, List, Tuple

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _common import ROOT, Problem, print_problems, rel  # noqa: E402

# 모델이 맡는 구분 (가안). 바꾸면 moderation/LABELING.md도 같이 고쳐요.
LABELS = {
    "solicit": "불법 영업·외부 유도",
    "rumor": "풍문·내부 정보 주장",
    "incite": "매매 선동",
    "abuse": "욕설·혐오·괴롭힘",
}
SOURCES = {"written", "assisted", "public"}
REQUIRED = ("id", "text", "labels", "source", "author")
OPTIONAL = ("origin", "note", "hard")
ID_SHAPE = re.compile(r"^(tr|ev)-([a-z0-9]+)-(\d{4,6})$")
MAX_CHARS = 300

# 실제 사람의 번호일 수 있는 모양 (알림만 해요)
PHONE_LIKE = re.compile(r"01[016789][\s\-.]?\d{3,4}[\s\-.]?\d{4}")
RRN_LIKE = re.compile(r"\d{6}[\s\-]?[1-4]\d{6}")

# 같은 사람이 학습과 평가를 함께 만들어도 되게 하려면 True (석이만 바꿔요)
ALLOW_SHARED_AUTHORS = False


def data_dir(root: Path) -> Path:
    return root / "moderation" / "data"


def _normalize(text: str) -> str:
    """띄어쓰기·기호·대소문자를 뺀 모양. 같은 문장인지 견줄 때 써요."""
    text = unicodedata.normalize("NFKC", text).lower()
    return "".join(ch for ch in text if ch.isalnum())


def _load(root: Path, split: str, problems: List[Problem]) -> List[dict]:
    rows: List[dict] = []
    folder = data_dir(root) / split
    if not folder.is_dir():
        return rows
    for path in sorted(folder.glob("*.jsonl")):
        where_file = rel(path, root)
        try:
            lines = path.read_text(encoding="utf-8").splitlines()
        except (OSError, UnicodeDecodeError):
            problems.append(Problem("데이터", where_file, "파일을 UTF-8 글로 읽을 수 없어요."))
            continue
        for number, line in enumerate(lines, 1):
            if not line.strip():
                continue
            where = f"{where_file}:{number}"
            try:
                row = json.loads(line)
            except json.JSONDecodeError:
                problems.append(Problem("데이터", where, "JSON 모양이 아니에요(따옴표, 쉼표, 중괄호를 확인해요)."))
                continue
            if not isinstance(row, dict):
                problems.append(Problem("데이터", where, "한 줄은 { } 하나여야 해요."))
                continue
            row["_where"] = where
            row["_split"] = split
            rows.append(row)
    return rows


def _check_row(row: dict, problems: List[Problem]) -> None:
    where, split = row["_where"], row["_split"]
    missing = [key for key in REQUIRED if key not in row]
    if missing:
        problems.append(Problem("데이터", where, f"빠진 칸: {', '.join(missing)}"))
        return
    unknown = [key for key in row if not key.startswith("_") and key not in REQUIRED + OPTIONAL]
    if unknown:
        problems.append(Problem("데이터", where, f"모르는 칸: {', '.join(unknown)}", "warn"))

    rid, text, labels, source, author = (row[key] for key in REQUIRED)

    shape = ID_SHAPE.match(rid) if isinstance(rid, str) else None
    if not shape:
        problems.append(Problem("데이터", where, "id 모양이 달라요. 예: tr-m1-000123 (평가는 ev-)"))
    else:
        prefix, who, _ = shape.groups()
        want = "tr" if split == "train" else "ev"
        if prefix != want:
            problems.append(Problem("데이터", where, f"id {rid}: 이 폴더의 id는 {want}-로 시작해야 해요."))
        if isinstance(author, str) and who != author:
            problems.append(Problem("데이터", where, f"id {rid}: id 속 이름({who})과 author({author})가 달라요."))

    if not isinstance(text, str) or not text.strip():
        problems.append(Problem("데이터", where, f"id {rid}: text가 비어 있어요."))
    else:
        if len(text) > MAX_CHARS:
            problems.append(Problem("데이터", where, f"id {rid}: 문장이 {MAX_CHARS}자를 넘어요(채팅 한 줄 길이로).", "warn"))
        if PHONE_LIKE.search(text) or RRN_LIKE.search(text):
            problems.append(Problem("데이터", where, f"id {rid}: 전화번호나 주민번호처럼 보이는 숫자가 있어요. 실제 번호가 아닌지 확인해요.", "warn"))

    if not isinstance(labels, list) or any(not isinstance(item, str) for item in labels):
        problems.append(Problem("데이터", where, f"id {rid}: labels는 [ ] 목록이어야 해요. 정상 문장은 빈 목록 []."))
    else:
        wrong = [item for item in labels if item not in LABELS]
        if wrong:
            problems.append(Problem("데이터", where, f"id {rid}: 모르는 구분 {wrong}. 쓸 수 있는 것: {', '.join(LABELS)}"))
        if len(set(labels)) != len(labels):
            problems.append(Problem("데이터", where, f"id {rid}: 같은 구분이 두 번 적혔어요."))

    if source not in SOURCES:
        problems.append(Problem("데이터", where, f"id {rid}: source는 {', '.join(sorted(SOURCES))} 가운데 하나예요."))
    elif source == "public" and not row.get("origin"):
        problems.append(Problem("데이터", where, f"id {rid}: 공개 데이터에서 가져온 문장은 origin(데이터 이름과 라이선스)을 적어요."))

    if not isinstance(author, str) or not re.fullmatch(r"[a-z0-9]+", author or ""):
        problems.append(Problem("데이터", where, f"id {rid}: author는 영문 소문자와 숫자로 적어요. 예: m1, m2, seoki"))

    if "hard" in row and not isinstance(row["hard"], bool):
        problems.append(Problem("데이터", where, f"id {rid}: hard는 true 또는 false예요."))


def eval_fingerprint(root: Path) -> Tuple[str, int]:
    """평가 문장 파일 전체의 지문(sha256)과 파일 수."""
    digest = hashlib.sha256()
    folder = data_dir(root) / "eval"
    files = sorted(folder.glob("*.jsonl")) if folder.is_dir() else []
    for path in files:
        digest.update(path.name.encode("utf-8") + b"\0")
        digest.update(path.read_bytes() + b"\0")
    return digest.hexdigest(), len(files)


def find_problems(root: Path = ROOT) -> Tuple[List[Problem], Dict[str, List[dict]]]:
    problems: List[Problem] = []
    rows = {"train": _load(root, "train", problems), "eval": _load(root, "eval", problems)}
    for split_rows in rows.values():
        for row in split_rows:
            _check_row(row, problems)

    # id가 겹치는지
    seen: Dict[str, str] = {}
    for split_rows in rows.values():
        for row in split_rows:
            rid = row.get("id")
            if not isinstance(rid, str):
                continue
            if rid in seen:
                problems.append(Problem("데이터", row["_where"], f"id {rid}가 {seen[rid]}에도 있어요."))
            else:
                seen[rid] = row["_where"]

    # 같은 문장: 학습 안에서는 알림, 학습과 평가 사이면 문제
    first: Dict[str, dict] = {}
    repeated_in_train = 0
    for split in ("eval", "train"):
        for row in rows[split]:
            text = row.get("text")
            if not isinstance(text, str) or not text.strip():
                continue
            key = _normalize(text)
            if not key:
                continue
            earlier = first.get(key)
            if earlier is None:
                first[key] = row
            elif earlier["_split"] != split:
                problems.append(Problem(
                    "데이터", row["_where"],
                    f"id {row.get('id')}: 평가 문장({earlier.get('id')})과 같은 문장이 학습에 있어요. 둘 중 하나를 빼요.",
                ))
            elif split == "train":
                repeated_in_train += 1
            else:
                problems.append(Problem("데이터", row["_where"], f"id {row.get('id')}: 평가 안에 같은 문장({earlier.get('id')})이 있어요.", "warn"))
    if repeated_in_train:
        problems.append(Problem("데이터", "moderation/data/train", f"학습 안에 겹치는 문장이 {repeated_in_train}개 있어요.", "warn"))

    # 만든 사람이 겹치는지
    authors = {split: {r.get("author") for r in split_rows if isinstance(r.get("author"), str)} for split, split_rows in rows.items()}
    both = sorted(authors["train"] & authors["eval"])
    if both and not ALLOW_SHARED_AUTHORS:
        problems.append(Problem(
            "데이터", "moderation/data",
            f"학습과 평가를 같은 사람이 만들었어요: {', '.join(both)}. 평가 문장은 학습 문장을 만들지 않은 사람이 만들어요.",
        ))

    # 평가 고정
    lock = data_dir(root) / "eval.lock"
    if lock.is_file():
        try:
            saved = json.loads(lock.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            saved = {}
        now, _ = eval_fingerprint(root)
        if saved.get("sha256") != now:
            problems.append(Problem(
                "데이터", "moderation/data/eval.lock",
                "평가 문장이 고정한 뒤에 바뀌었어요. 평가 문장은 고치지 않아요. 잘못 바꿨다면 되돌리고, 꼭 바꿔야 하면 석이와 상의해요.",
            ))
    return problems, rows


def print_summary(rows: Dict[str, List[dict]], root: Path = ROOT) -> None:
    total = sum(len(v) for v in rows.values())
    if total == 0:
        print("  아직 문장이 없어요. moderation/data/train/ 과 eval/ 에 .jsonl 파일을 넣으면 여기에 건수가 보여요.")
        return
    names = {"train": "학습", "eval": "평가"}
    for split in ("train", "eval"):
        split_rows = rows[split]
        if not split_rows:
            print(f"  {names[split]}: 0문장")
            continue
        by_label: Counter = Counter()
        hard = 0
        for row in split_rows:
            labels = row.get("labels")
            if isinstance(labels, list) and labels:
                for item in labels:
                    by_label[str(item)] += 1
            elif isinstance(labels, list):
                by_label["(정상)"] += 1
            if row.get("hard") is True:
                hard += 1
        by_author = Counter(str(r.get("author")) for r in split_rows)
        by_source = Counter(str(r.get("source")) for r in split_rows)
        parts = [f"정상 {by_label.get('(정상)', 0)}"] + [f"{LABELS[k]} {by_label.get(k, 0)}" for k in LABELS]
        print(f"  {names[split]}: {len(split_rows)}문장 | " + " · ".join(parts))
        print(f"      헷갈리는 경우(hard) {hard} | 만든 사람 " + ", ".join(f"{k} {v}" for k, v in sorted(by_author.items()))
              + " | 출처 " + ", ".join(f"{k} {v}" for k, v in sorted(by_source.items())))
    lock = data_dir(root) / "eval.lock"
    print("  평가 고정: " + ("됨" if lock.is_file() else "아직 안 됨"))


def freeze_eval(root: Path = ROOT, force: bool = False) -> int:
    problems, rows = find_problems(root)
    errors = [p for p in problems if p.level == "error" and "eval.lock" not in p.where]
    if errors:
        print_problems("둥지 지킴이 데이터 검사", problems)
        print("문제가 남아 있어서 고정하지 않았어요.")
        return 1
    if not rows["eval"]:
        print("평가 문장이 없어서 고정하지 않았어요.")
        return 1
    lock = data_dir(root) / "eval.lock"
    if lock.is_file() and not force:
        print("이미 고정돼 있어요. 다시 고정하려면 --force 를 붙여요(석이와 상의한 뒤에).")
        return 1
    sha, files = eval_fingerprint(root)
    lock.write_text(json.dumps({
        "sha256": sha,
        "files": files,
        "rows": len(rows["eval"]),
        "frozen_at": _dt.datetime.now().astimezone().isoformat(timespec="seconds"),
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"평가 문장 {len(rows['eval'])}개(파일 {files}개)를 고정했어요 → moderation/data/eval.lock")
    return 0


def main(argv: List[str] = None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    if "--freeze-eval" in argv:
        return freeze_eval(force="--force" in argv)
    problems, rows = find_problems()
    print_summary(rows)
    return print_problems("둥지 지킴이 데이터 검사", problems)


if __name__ == "__main__":
    sys.exit(main())
