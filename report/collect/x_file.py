#!/usr/bin/env python3
"""둥지 리포트 · X 수집 파일 넣기: 팀원이 X API로 모아 둔 엑셀 파일을 statements에 넣어요.

실시간 수집기(x_live.py)와 같은 모양으로 넣어서, 나중에 실시간으로 들어온 발언과 섞여도 같게 다뤄요.

쓰는 법 (저장소 맨 위에서)
    python3 report/collect/x_file.py --dry-run              건수만 보기(키 필요 없음, 원문은 찍지 않음)
    python3 report/collect/x_file.py                        넣기(석이. 맨 위 .env의 Supabase 값 필요)
    python3 report/collect/x_file.py 파일1.xlsx 파일2.xlsx   파일을 직접 고르기

기본 파일: report/data/raw/x/*.xlsx (저장소에 올리지 않는 자리)

나누는 기준 (최종 기획서 04, 06)
    - 2026년 9월 30일(한국시간)까지 → role='base'   근거 계산에 써요
    - 10월 1일부터                     → role='replay' 백테스트 점검과 시연에 써요. 근거 계산에 섞지 않아요
    파일 이름(train/test)이 아니라 게시 시각으로 나눠요.

빼는 것 (실시간 수집기와 같아요)
    - 재게시(리트윗)와 답글. 그 계정 자신의 발언만 넣고, 인용 글은 넣어요
    - 주소를 빼면 글자가 남지 않는 글(사진·영상만 있는 글)
    - 모르는 계정

원문은 고치지 않아요(full_text 그대로). 게시물 번호는 원문 주소에서 읽어요(엑셀의 큰 숫자는 끝자리가 바뀔 수 있어서).
"""
from __future__ import annotations

import argparse
import html
import datetime as dt
import re
import sys
from collections import Counter
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Tuple

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from report.collect.x_live import ACCOUNTS, ROOT, Account, Store, load_env_file, need  # noqa: E402

KST = dt.timezone(dt.timedelta(hours=9))
BASE_UNTIL_KST = dt.datetime(2026, 10, 1, 0, 0, tzinfo=KST)  # 이 시각 전은 근거(base), 뒤는 점검·시연(replay)
KEEP_TYPES = {"원글", "인용글"}
URL = re.compile(r"https?://\S+")
STATUS = re.compile(r"/status/(\d+)")


def read_rows(path: Path) -> List[Dict[str, object]]:
    import openpyxl  # 설치: pip install openpyxl (report/requirements.txt)

    book = openpyxl.load_workbook(path, read_only=True, data_only=True)
    sheet = book.worksheets[0]
    rows = sheet.iter_rows(values_only=True)
    header = [str(h) for h in next(rows)]
    out = [dict(zip(header, r)) for r in rows if any(v is not None for v in r)]
    book.close()
    return out


def as_utc(value: object) -> dt.datetime:
    if isinstance(value, dt.datetime):
        t = value
    else:
        t = dt.datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    return t.replace(tzinfo=dt.timezone.utc) if t.tzinfo is None else t.astimezone(dt.timezone.utc)


def has_words(text: str) -> bool:
    return bool(URL.sub("", text).strip())


def to_row(raw: Dict[str, object], accounts: Dict[str, Account]) -> Tuple[Optional[dict], str]:
    """엑셀 한 줄 → (statements 한 줄 또는 None, 까닭)."""
    account = accounts.get(str(raw.get("username") or ""))
    if account is None:
        return None, "모르는 계정"
    kind = str(raw.get("post_type") or "")
    if kind not in KEEP_TYPES:
        return None, kind or "종류 없음"
    text = str(raw.get("full_text") or raw.get("text") or "")
    if not has_words(text):
        return None, "글자 없음"
    match = STATUS.search(str(raw.get("original_url") or ""))
    if not match:
        return None, "주소 없음"
    published = as_utc(raw["created_at_UTC"])
    return {
        "source": "x",
        "source_ref": match.group(1),
        "speaker": f"@{account.handle}",
        "actor": account.actor,
        "published_at": published.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "original_text": html.unescape(text),  # X의 &lt; &amp; 를 되돌려요
        "url": f"https://x.com/{account.handle}/status/{match.group(1)}",
        "role": "base" if published < BASE_UNTIL_KST else "replay",
        "collected_at": None,  # 파일로 넣은 것은 수집 지연을 재지 않아요
    }, kind


def build(paths: Iterable[Path], accounts: Tuple[Account, ...] = ACCOUNTS) -> Tuple[List[dict], Counter]:
    by_handle = {a.handle: a for a in accounts}
    rows: Dict[str, dict] = {}
    tally: Counter = Counter()
    for path in paths:
        for raw in read_rows(path):
            row, why = to_row(raw, by_handle)
            if row is None:
                tally[(str(raw.get("username")), "뺌", why)] += 1
                continue
            if row["source_ref"] in rows:
                tally[(row["speaker"], "뺌", "겹침")] += 1
                continue
            rows[row["source_ref"]] = row
            tally[(row["speaker"], row["role"], why)] += 1
    return sorted(rows.values(), key=lambda r: r["published_at"]), tally


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="X 수집 파일 넣기")
    parser.add_argument("files", nargs="*", type=Path)
    parser.add_argument("--dry-run", action="store_true", help="넣지 않고 건수만")
    args = parser.parse_args(argv)

    files = args.files or sorted((ROOT / "report" / "data" / "raw" / "x").glob("*.xlsx"))
    if not files:
        sys.exit("파일이 없어요. report/data/raw/x/ 에 엑셀 파일을 두어요.")
    rows, tally = build(files)

    print(f"파일 {len(files)}개 → 넣을 발언 {len(rows)}개")
    for (who, role, why), n in sorted(tally.items()):
        print(f"  {who:20s} {role:7s} {why:6s} {n}")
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
