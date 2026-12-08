#!/usr/bin/env python3
"""둥지 리포트 · 트루스소셜 수집 파일 넣기: 팀원이 모아 둔 엑셀 파일(truth_social_*.xlsx)을 statements에 넣어요.

X 수집 파일 넣기(x_file.py)와 같은 틀이에요. 같은 글이 X에도 올라와 있으면 따로 들어가고,
하나의 이벤트로 묶는 일은 다음 단계(report/events.py)가 해요.

쓰는 법 (저장소 맨 위에서)
    uv run python report/collect/truth_file.py --dry-run              건수만 보기(키 필요 없음, 원문은 찍지 않음)
    uv run python report/collect/truth_file.py                        넣기(석이. 맨 위 .env의 Supabase 값 필요)
    uv run python report/collect/truth_file.py 파일1.xlsx 파일2.xlsx   파일을 직접 고르기

기본 파일: report/data/raw/truth/*.xlsx (저장소에 올리지 않는 자리)

나누는 기준 (최종 기획서 04, 06. X와 같아요)
    - 2026년 9월 30일(한국시간)까지 → role='base'   근거 계산에 써요
    - 10월 1일부터                     → role='replay' 백테스트 점검과 시연에 써요. 근거 계산에 섞지 않아요
    파일 이름(train/test)이 아니라 게시 시각으로 나눠요.

빼는 것
    - 재게시(retruth). 그 계정 자신의 발언만 넣고, 인용 글은 넣어요
    - 주소를 빼면 글자가 남지 않는 글(사진·영상만 있는 글)
    - 게시물 번호가 없는 줄, 모르는 계정

원문은 고치지 않아요(content_text 그대로). 시각은 파일의 UTC 값을 그대로 써요(DB는 시간대가 붙은 시각으로 두고, 화면이 한국시간으로 보여 줘요).
게시물 번호는 원문 주소에서 먼저 읽어요(엑셀의 큰 숫자는 끝자리가 바뀔 수 있어서).
"""
from __future__ import annotations

import argparse
import datetime as dt
import re
import sys
from collections import Counter
from pathlib import Path
from typing import Callable, Dict, Iterable, List, Optional, Tuple

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from report.collect.x_live import BASE_UNTIL_KST, ROOT, Store, has_words, load_env_file, need  # noqa: E402

# 넣는 계정: 화면 이름(@ 뒤) → statements.actor
HANDLES: Dict[str, str] = {"realDonaldTrump": "us_gov"}
REPOST_TYPES = {"retruth", "reblog", "repost"}
TRUTH_ID = re.compile(r"/(\d+)/?$")


def read_rows(path: Path) -> List[Dict[str, object]]:
    import openpyxl  # 설치: 저장소 맨 위에서 uv sync (pyproject.toml)

    book = openpyxl.load_workbook(path, read_only=True, data_only=True)
    sheet = book.worksheets[0]
    rows = sheet.iter_rows(values_only=True)
    header = [str(h) for h in next(rows)]
    out = [dict(zip(header, r)) for r in rows if any(v is not None for v in r)]
    book.close()
    return out


def as_utc(value: object) -> dt.datetime:
    """파일의 시각(시간대 없는 UTC) → 시간대가 붙은 UTC."""
    if isinstance(value, dt.datetime):
        t = value
    else:
        t = dt.datetime.fromisoformat(str(value).strip().replace("Z", "+00:00"))
    return t.replace(tzinfo=dt.timezone.utc) if t.tzinfo is None else t.astimezone(dt.timezone.utc)


def is_true(value: object) -> bool:
    return value is True or str(value).strip().lower() in ("true", "1")


def to_row(raw: Dict[str, object]) -> Tuple[Optional[dict], str]:
    """엑셀 한 줄 → (statements 한 줄 또는 None, 까닭)."""
    handle = str(raw.get("author_handle") or "")
    actor = HANDLES.get(handle)
    if actor is None:
        return None, "모르는 계정"
    kind = str(raw.get("post_type") or "").strip().lower()
    if is_true(raw.get("is_retruth")) or kind in REPOST_TYPES:
        return None, "재게시"
    text = str(raw.get("content_text") or "")
    if not has_words(text):
        return None, "글자 없음"
    link = str(raw.get("truth_url") or "").strip()
    match = TRUTH_ID.search(link)
    ref = match.group(1) if match else str(raw.get("truth_id") or "").strip()
    if not ref or not ref.isdigit():
        return None, "번호 없음"
    when = raw.get("created_at_utc") or raw.get("created_at_UTC")
    if when is None:
        return None, "시각 없음"
    published = as_utc(when)
    return {
        "source": "truth",
        "source_ref": ref,
        "speaker": f"@{handle}",
        "actor": actor,
        "published_at": published.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "original_text": text,
        "url": link if link.startswith("https://") else None,
        "role": "base" if published < BASE_UNTIL_KST else "replay",
        "collected_at": None,  # 파일로 넣은 것은 수집 지연을 재지 않아요
        "time_precision": "time",
    }, kind or "종류 없음"


def build(paths: Iterable[Path], read: Callable[[Path], List[Dict[str, object]]] = read_rows) -> Tuple[List[dict], Counter]:
    """파일들 → (넣을 줄(게시 시각 순서), 건수 집계). read를 바꿔 끼우면 엑셀 없이 시험할 수 있어요."""
    rows: Dict[str, dict] = {}
    tally: Counter = Counter()
    for path in paths:
        for raw in read(path):
            row, why = to_row(raw)
            if row is None:
                tally[(str(raw.get("author_handle")), "뺌", why)] += 1
                continue
            if row["source_ref"] in rows:
                tally[(row["speaker"], "뺌", "겹침")] += 1
                continue
            rows[row["source_ref"]] = row
            tally[(row["speaker"], row["role"], why)] += 1
    return sorted(rows.values(), key=lambda r: r["published_at"]), tally


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="트루스소셜 수집 파일 넣기")
    parser.add_argument("files", nargs="*", type=Path)
    parser.add_argument("--dry-run", action="store_true", help="넣지 않고 건수만")
    args = parser.parse_args(argv)

    files = args.files or sorted((ROOT / "report" / "data" / "raw" / "truth").glob("*.xlsx"))
    if not files:
        sys.exit("파일이 없어요. report/data/raw/truth/ 에 엑셀 파일을 두어요.")
    rows, tally = build(files)

    print(f"파일 {len(files)}개 → 넣을 발언 {len(rows)}개")
    for (who, role, why), n in sorted(tally.items()):
        print(f"  {who:20s} {role:7s} {why:8s} {n}")
    if rows:
        print(f"  기간: {rows[0]['published_at']} ~ {rows[-1]['published_at']} (UTC)")
    if args.dry_run:
        return 0

    load_env_file(ROOT / ".env")
    store = Store(need("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL"), need("SUPABASE_SECRET_KEY"))
    added = 0
    for start in range(0, len(rows), 500):
        added += store.insert(rows[start:start + 500])
    print(f"넣었어요: 새로 {added}개 (이미 있던 {len(rows) - added}개는 그대로)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
