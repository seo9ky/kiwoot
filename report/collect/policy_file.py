#!/usr/bin/env python3
"""둥지 리포트 · 정책 자료 수집 파일 넣기: 팀원이 모아 둔 정책 자료 엑셀을 statements에 넣어요.

파일은 두 가지이고, 머리 칸으로 알아봐요.
    - 한국 정책브리핑(policy_news_*.xlsx): 머리에 NewsItemId가 있어요 → source='policy_kr'
    - 미국 GovInfo 대통령 문서(govinfo_cpd_*.xlsx): 머리에 packageId가 있어요 → source='policy_us'

쓰는 법 (저장소 맨 위에서)
    uv run python report/collect/policy_file.py --dry-run              건수만 보기(키 필요 없음, 원문은 찍지 않음)
    uv run python report/collect/policy_file.py                        넣기(석이. 맨 위 .env의 Supabase 값 필요)
    uv run python report/collect/policy_file.py 파일1.xlsx 파일2.xlsx   파일을 직접 고르기

기본 파일: report/data/raw/policy/*.xlsx (저장소에 올리지 않는 자리)

시각 (기획서 04 전처리 '시각을 한국시간으로 통일': DB에는 시간대가 붙은 시각 하나로 넣어요)
    - 한국: ApproveDate('MM/DD/YYYY HH:MM:SS', 한국시간)를 UTC로 바꿔 넣어요. 없으면 ModifyDate. time_precision='time'
    - 미국: dateIssued는 날짜만 있어요. 그날 미국 동부(America/New_York) 정오로 넣고 time_precision='date'로 표시해요.
      코드로 정한 해석이에요(가안): 미국 낮의 발언은 한국 종목 기준으로 다음 거래일이 기준일이 되고, 동부 정오로 두면 그렇게 돼요.

나누는 기준 (X와 같아요)
    - 2026년 9월 30일(한국시간)까지 → role='base', 10월 1일부터 → role='replay'

빼는 것
    - 번호·시각·글이 없는 줄, 같은 번호가 겹친 줄
    - 미국: 본문을 받지 못한 줄(downloadStatus가 success가 아니거나 content가 빔)

원문은 고치지 않아요. 제목 · 부제 · 본문을 빈 줄로 이어 붙여요(부제의 <br> 같은 태그만 빼요).
엑셀 칸 길이 때문에 나뉜 본문(content_part2 …)은 순서대로 다시 이어 붙여요.
글이 20만 자를 넘으면 20만 자에서 자르고 건수를 알려 줘요. 분류에 보낼 때 줄이는 것은 분류 단계가 해요.
"""
from __future__ import annotations

import argparse
import datetime as dt
import html
import re
import sys
from collections import Counter
from pathlib import Path
from typing import Callable, Dict, Iterable, List, Optional, Tuple
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from report.collect.x_live import BASE_UNTIL_KST, KST, ROOT, Store, load_env_file, need  # noqa: E402

MAX_CHARS = 200_000
US_EAST = "America/New_York"
US_NOON = dt.time(12, 0)
US_SPEAKER = "White House"
KR_TIME = "%m/%d/%Y %H:%M:%S"
_TAG = re.compile(r"<[^>]+>")
_PART = re.compile(r"^content_part(\d+)$")


def read_rows(path: Path) -> List[Dict[str, object]]:
    import openpyxl  # 설치: 저장소 맨 위에서 uv sync (pyproject.toml)

    book = openpyxl.load_workbook(path, read_only=True, data_only=True)
    sheet = book.worksheets[0]
    rows = sheet.iter_rows(values_only=True)
    header = [str(h) for h in next(rows)]
    out = [dict(zip(header, r)) for r in rows if any(v is not None for v in r)]
    book.close()
    return out


def kind_of(raw: Dict[str, object]) -> Optional[str]:
    """머리 칸으로 파일 종류를 알아봐요."""
    if "NewsItemId" in raw:
        return "policy_kr"
    if "packageId" in raw:
        return "policy_us"
    return None


def text_of(value: object) -> str:
    return "" if value is None else str(value).strip()


def plain(value: object) -> str:
    """부제의 <br> 같은 태그를 빼고 HTML 기호를 되돌려요. 글 내용은 바꾸지 않아요."""
    return " ".join(html.unescape(_TAG.sub(" ", text_of(value))).split())


def https_only(value: object) -> Optional[str]:
    link = text_of(value)
    return link if link.startswith("https://") else None


def iso_utc(t: dt.datetime) -> str:
    return t.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def kr_time(value: object) -> Optional[dt.datetime]:
    """'MM/DD/YYYY HH:MM:SS'(한국시간) → 시간대가 붙은 시각. 읽지 못하면 None."""
    if isinstance(value, dt.datetime):
        return value.replace(tzinfo=KST) if value.tzinfo is None else value
    try:
        return dt.datetime.strptime(text_of(value), KR_TIME).replace(tzinfo=KST)
    except ValueError:
        return None


def us_noon(value: object) -> Optional[dt.datetime]:
    """날짜만 있는 값 → 그날 미국 동부 정오(서머타임은 시간대 자료가 맞춰요). 읽지 못하면 None."""
    if isinstance(value, dt.datetime):
        day = value.date()
    elif isinstance(value, dt.date):
        day = value
    else:
        try:
            day = dt.date.fromisoformat(text_of(value)[:10])
        except ValueError:
            return None
    return dt.datetime.combine(day, US_NOON, tzinfo=ZoneInfo(US_EAST))


def join_parts(*parts: str) -> str:
    return "\n\n".join(p for p in parts if p)


def us_content(raw: Dict[str, object]) -> str:
    """content와 content_part2 …를 번호 순서대로 이어 붙여요(엑셀에 넣느라 나눈 것을 되돌려요)."""
    extra = sorted((int(m.group(1)), key) for key in raw if (m := _PART.match(str(key))))
    pieces = [raw.get("content")] + [raw.get(key) for _, key in extra]
    return "".join(str(p) for p in pieces if p is not None).strip()


def _row(source: str, ref: str, speaker: Optional[str], actor: str, published: dt.datetime, text: str,
         url: Optional[str], precision: str) -> dict:
    return {
        "source": source,
        "source_ref": ref,
        "speaker": speaker,
        "actor": actor,
        "published_at": iso_utc(published),
        "original_text": text[:MAX_CHARS],
        "url": url,
        "role": "base" if published < BASE_UNTIL_KST else "replay",
        "collected_at": None,  # 파일로 넣은 것은 수집 지연을 재지 않아요
        "time_precision": precision,
    }


def to_row_kr(raw: Dict[str, object]) -> Tuple[Optional[dict], str]:
    ref = text_of(raw.get("NewsItemId"))
    if not ref:
        return None, "번호 없음"
    published = kr_time(raw.get("ApproveDate")) or kr_time(raw.get("ModifyDate"))
    if published is None:
        return None, "시각 없음"
    title, body = text_of(raw.get("Title")), text_of(raw.get("DataContents"))
    if not title and not body:
        return None, "글자 없음"
    text = join_parts(title, plain(raw.get("SubTitle1")), body)
    row = _row("policy_kr", ref, text_of(raw.get("MinisterCode")) or None, "kr_gov", published, text,
               https_only(raw.get("OriginalUrl")), "time")
    return row, "잘림" if len(text) > MAX_CHARS else "넣음"


def to_row_us(raw: Dict[str, object]) -> Tuple[Optional[dict], str]:
    ref = text_of(raw.get("packageId"))
    if not ref:
        return None, "번호 없음"
    if text_of(raw.get("downloadStatus")) != "success":
        return None, "본문 못 받음"
    body = us_content(raw)
    if not body:
        return None, "본문 없음"
    published = us_noon(raw.get("dateIssued"))
    if published is None:
        return None, "날짜 없음"
    text = join_parts(text_of(raw.get("title")), body)
    url = https_only(raw.get("originalUrl")) or https_only(raw.get("detailsLink"))
    row = _row("policy_us", ref, US_SPEAKER, "us_gov", published, text, url, "date")
    return row, "잘림" if len(text) > MAX_CHARS else "넣음"


def to_row(raw: Dict[str, object]) -> Tuple[Optional[dict], str]:
    """엑셀 한 줄 → (statements 한 줄 또는 None, 까닭). 넣는 줄의 까닭은 '넣음' 또는 '잘림'(20만 자에서 자름)."""
    kind = kind_of(raw)
    if kind == "policy_kr":
        return to_row_kr(raw)
    if kind == "policy_us":
        return to_row_us(raw)
    return None, "모르는 파일"


def build(paths: Iterable[Path], read: Callable[[Path], List[Dict[str, object]]] = read_rows) -> Tuple[List[dict], Counter]:
    """파일들 → (넣을 줄(게시 시각 순서), 건수 집계). read를 바꿔 끼우면 엑셀 없이 시험할 수 있어요."""
    rows: Dict[Tuple[str, str], dict] = {}
    tally: Counter = Counter()
    for path in paths:
        for raw in read(path):
            row, why = to_row(raw)
            if row is None:
                tally[(kind_of(raw) or "?", "뺌", why)] += 1
                continue
            key = (row["source"], row["source_ref"])
            if key in rows:
                tally[(row["source"], "뺌", "겹침")] += 1
                continue
            rows[key] = row
            tally[(row["source"], row["role"], why)] += 1
    return sorted(rows.values(), key=lambda r: (r["published_at"], r["source"], r["source_ref"])), tally


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="정책 자료 수집 파일 넣기")
    parser.add_argument("files", nargs="*", type=Path)
    parser.add_argument("--dry-run", action="store_true", help="넣지 않고 건수만")
    args = parser.parse_args(argv)

    files = args.files or sorted((ROOT / "report" / "data" / "raw" / "policy").glob("*.xlsx"))
    if not files:
        sys.exit("파일이 없어요. report/data/raw/policy/ 에 엑셀 파일을 두어요.")
    rows, tally = build(files)

    print(f"파일 {len(files)}개 → 넣을 발언 {len(rows)}개")
    for (source, role, why), n in sorted(tally.items()):
        print(f"  {source:10s} {role:7s} {why:8s} {n}")
    cut = sum(n for (_, role, why), n in tally.items() if role != "뺌" and why == "잘림")
    print(f"  {MAX_CHARS:,}자에서 자른 글 {cut}개")
    if rows:
        print(f"  기간: {rows[0]['published_at']} ~ {rows[-1]['published_at']} (UTC)")
    if args.dry_run:
        return 0

    load_env_file(ROOT / ".env")
    store = Store(need("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL"), need("SUPABASE_SECRET_KEY"))
    added = 0
    for start in range(0, len(rows), 200):  # 글이 길어서 조금씩 넣어요
        added += store.insert(rows[start:start + 200])
    print(f"넣었어요: 새로 {added}개 (이미 있던 {len(rows) - added}개는 그대로)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
