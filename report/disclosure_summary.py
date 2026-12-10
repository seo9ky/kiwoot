"""공시 AI 요약: 종목 시트 '관련 공시'에 보일 공시의 제목 · 요약을 Claude API로 받아요(12/8 석이 요청).

- 고르는 공시: 둥지에 나온 종목(nest_signals)마다, 최근 70일 안 공시 가운데 새것 3개(화면은 12/9부터 30일 안 공시를 모두 보이지만, 요약은 비용 때문에 새것만).
  그 가운데 요약이 빈 것만 보내요. 한 번 받은 공시는 다시 보내지 않아요(--redo로 다시).
- 원문: SEC는 8-K 본문과 보도자료 첨부(EX-99), DART는 OpenDART 공시서류원본(document.xml, zip 안의 XML).
  앞부분 2만 4천 자만 보내요. 원문은 DB에 두지 않아요.
- 받는 것: headline(무슨 공시인지, 40자 안) · summary(해요체 2~3문장, 300자 안). 정해 둔 JSON 모양으로만 받고 코드가 다시 봐요.
  숫자(0~9)가 있으면 버려요: 화면에 언어 모델이 만든 숫자를 쓰지 않아요(루트 CLAUDE.md 3절 8번). 숫자는 '원문 보기'에서 봐요.
  화면에 쓰지 않는 말(scripts/check_wording.py)과 판단 · 권유 말(매수 · 전망 · 호재 …)이 있어도 버려요.
  사람 이름은 쓰지 않고 대표이사 · 최대주주처럼 직책 · 관계로만 써요(12/8 석이). 이건 지시로만 지키고 코드로는 못 걸러요.
- 공시는 회사가 낸 사실 기록이라 Claude API로 보내도 돼요(채팅 원문은 보내지 않아요, 3절 7번).
- 화면에는 건수만 찍어요. --dry-run이면 DB에 쓰지 않고 report/data/cache/disclosures/index.html에 미리보기를 남겨요(저장소에 안 올림).
- 키(.env): ANTHROPIC_API_KEY(또는 ant auth login), NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, DART_API_KEY, SEC_USER_AGENT. 실행은 석이.

돌리기:
  uv run python -m report.disclosure_summary --limit 5 --dry-run
  uv run python -m report.disclosure_summary
  uv run python -m report.disclosure_summary --redo 12,15
"""
from __future__ import annotations

import argparse
import asyncio
import datetime as dt
import html
import io
import json
import os
import re
import sys
import time
import urllib.parse
import zipfile
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple

from report.collect.feeds import Fetch, html_text, safe_url, urllib_fetch
from report.common import ROOT, Rest, load_root_env
from scripts.check_wording import BANNED

MODEL = "claude-opus-5-5"
PER_STOCK = 3
WINDOW_DAYS = 70
MAX_CHARS = 24000
SEC_PAUSE = 0.15  # SEC는 초당 10번까지
DART_DOC_URL = "https://opendart.fss.or.kr/api/document.xml"
PREVIEW = ROOT / "report" / "data" / "cache" / "disclosures" / "index.html"

BANNED_RE = [re.compile(pattern) for _, pattern, _ in BANNED]
# 판단 · 권유 · 예측으로 읽히는 말(가안). 사실만 옮기는 칸이라 걸리면 버려요.
# '장내 매수' · '주식 매도' · '주가 안정(회사가 밝힌 목적)'은 공시의 사실이라 막지 않아요(12/8, 처음엔 막아서 99건을 버렸어요).
JUDGE_RE = re.compile(
    r"추천|목표가|전망|호재|악재|기대감|수혜|투자\s*의견|급등|급락"
    r"|(매수|매도)\s*(의견|기회|타이밍|신호|추천)"
    r"|주가\s*(상승|하락|급|오를|내릴|흐름|움직임|영향)"
)
DIGIT_RE = re.compile(r"[0-9０-９]")

SCHEMA = {
    "type": "object",
    "properties": {
        "headline": {"type": "string", "description": "무슨 공시인지 한국어 명사구"},
        "summary": {"type": "string", "description": "공시의 핵심 사실, 해요체 2~3문장"},
    },
    "required": ["headline", "summary"],
    "additionalProperties": False,
}

SYSTEM = """너는 증권 앱의 종목 화면 '관련 공시' 칸에 들어갈 글을 쓴다. 회사가 낸 공시 원문에 적힌 사실만 한국어로 옮긴다.

headline: 무슨 공시인지 한국어 명사구로, 띄어쓰기 포함 25자 안팎. 회사 이름은 넣지 않는다.
  예: "분기 실적 발표", "최고재무책임자 교체", "자기주식 취득 결정", "회사채 발행"
summary: 해요체 2~3문장, 띄어쓰기 포함 180자 안팎. 무엇을 했는지 · 누가(직책) · 무엇이 담겼는지 같은 핵심 사실을 쓴다.
  회사는 '회사'라고 부른다.

반드시 지킬 것:
- 아라비아 숫자(0~9)를 쓰지 않는다. 금액 · 비율 · 날짜 · 수량은 빼고, 무엇이 담겼는지만 말한다.
  예: "매출과 영업이익, 다음 분기 계획이 담겼어요." (숫자는 이용자가 원문에서 본다)
- 주가에 미칠 영향, 좋고 나쁨, 전망, 투자 판단, 추측을 쓰지 않는다. '호재', '악재', '수혜', '기대' 같은 말도 쓰지 않는다.
- 사람 이름을 쓰지 않는다. 대표이사 · 최대주주 · 특별관계자 · 사외이사처럼 직책이나 관계로만 쓴다(headline도 같다).
- 원문에 없는 내용을 더하지 않는다. 느낌표와 감탄을 쓰지 않는다.
- 원문이 대부분 서식 · 첨부 목록뿐이면 어떤 항목의 공시인지만 담담하게 쓴다.
- 다음 말은 쓰지 않는다: """ + ", ".join(label for label, _, _ in BANNED)


# ── 고르기 ─────────────────────────────────────────────────────

def pick(rows: List[dict], per_stock: int = PER_STOCK) -> List[dict]:
    """종목마다 새것부터 per_stock개(화면에 보이는 것) 가운데 요약이 빈 것."""
    by_stock: Dict[str, List[dict]] = defaultdict(list)
    for r in rows:
        by_stock[r["stock_id"]].append(r)
    out = []
    for items in by_stock.values():
        items.sort(key=lambda r: (r["filed_at"], r["id"]), reverse=True)
        out.extend(r for r in items[:per_stock] if not r.get("summary"))
    out.sort(key=lambda r: r["id"])
    return out


def candidates(rest: Rest, now: dt.datetime) -> List[dict]:
    """둥지 종목마다 새 공시 3개를 따로 물어요. 여러 종목을 한 번에 물으면 1,000줄 한도에 잘려
    (PostgREST 기본값, 12/8 첫 실행에서 일부 종목이 빠졌어요) 새것을 놓칠 수 있어요."""
    stocks = sorted({r["stock_id"] for r in rest.select("nest_signals", {"select": "stock_id"})})
    since = (now - dt.timedelta(days=WINDOW_DAYS)).strftime("%Y-%m-%dT%H:%M:%SZ")
    rows: List[dict] = []
    for sid in stocks:
        rows += rest.select("disclosures", {
            "select": "id,source,source_ref,stock_id,company,title,items,url,filed_at,summary",
            "stock_id": f"eq.{sid}",
            "filed_at": f"gte.{since}",
            "order": "filed_at.desc,id.desc",
            "limit": str(PER_STOCK),
        })
    return pick(rows)


def by_ids(rest: Rest, ids: List[int]) -> List[dict]:
    if not ids:
        return []
    return rest.select("disclosures", {
        "select": "id,source,source_ref,stock_id,company,title,items,url,filed_at,summary",
        "id": "in.(" + ",".join(str(i) for i in ids) + ")",
    })


# ── 원문 받기 ───────────────────────────────────────────────────

def sec_text(row: dict, fetch: Fetch, agent: str, pause: float = SEC_PAUSE) -> str:
    """8-K 본문 + 보도자료 첨부(EX-99, 2개까지). 같은 접수 폴더의 index.json으로 첨부를 찾아요."""
    headers = {"User-Agent": agent, "Accept-Encoding": "identity"}
    folder = row["url"].rsplit("/", 1)[0]
    parts = []
    got = fetch(row["url"], headers)
    time.sleep(pause)
    if got.status == 200:
        parts.append(html_text(got.body.decode("utf-8", "replace")))
    idx = fetch(folder + "/index.json", headers)
    time.sleep(pause)
    if idx.status == 200:
        names = [i.get("name", "") for i in ((idx.json() or {}).get("directory") or {}).get("item", [])]
        exhibits = [n for n in names if re.search(r"ex-?99", n, re.I) and n.lower().endswith((".htm", ".html", ".txt"))]
        for name in exhibits[:2]:
            ex = fetch(f"{folder}/{name}", headers)
            time.sleep(pause)
            if ex.status == 200:
                parts.append(html_text(ex.body.decode("utf-8", "replace")))
    if not parts:
        raise RuntimeError(f"SEC 원문을 받지 못했어요({got.status}, {safe_url(row['url'])})")
    return "\n\n".join(parts)


def dart_text(row: dict, fetch: Fetch, key: str) -> str:
    """OpenDART 공시서류원본: zip 안의 XML(본문 · 첨부)을 글자로."""
    url = DART_DOC_URL + "?" + urllib.parse.urlencode({"crtfc_key": key, "rcept_no": row["source_ref"]})
    got = fetch(url, {})
    if got.status != 200:
        raise RuntimeError(f"DART 원문을 받지 못했어요({got.status})")
    try:
        zf = zipfile.ZipFile(io.BytesIO(got.body))
    except zipfile.BadZipFile:
        # zip이 아니면 오류 응답(XML의 status · message)이에요.
        m = re.search(rb"<message>(.*?)</message>", got.body or b"")
        raise RuntimeError("DART 원문 오류: " + (m.group(1).decode("utf-8", "replace") if m else "zip이 아님"))
    parts = []
    for name in sorted(zf.namelist()):
        raw = zf.read(name)
        for enc in ("utf-8", "euc-kr"):
            try:
                parts.append(html_text(raw.decode(enc)))
                break
            except UnicodeDecodeError:
                continue
    return "\n\n".join(p for p in parts if p)


def user_message(row: dict, text: str) -> str:
    items = ", ".join(row.get("items") or [])
    kind = "미국 SEC 8-K" if row["source"] == "sec" else "한국 DART"
    return (f"공시 종류: {kind} · {row['title']}" + (f" (항목 {items})" if items else "") +
            f"\n회사: {row['company']}\n\n원문(앞부분):\n" + text[:MAX_CHARS])


# ── 답 검사 ────────────────────────────────────────────────────

def check_answer(answer: object) -> Tuple[Optional[Tuple[str, str]], str]:
    """(headline, summary) 또는 (None, 버린 까닭)."""
    if not isinstance(answer, dict):
        return None, "모양"
    head = " ".join(str(answer.get("headline") or "").split())
    body = " ".join(str(answer.get("summary") or "").split())
    if not (1 <= len(head) <= 40) or not (20 <= len(body) <= 300):
        return None, "길이"
    both = head + " " + body
    if DIGIT_RE.search(both):
        return None, "숫자"
    if "!" in both or "！" in both:
        return None, "느낌표"
    if any(rx.search(both) for rx in BANNED_RE):
        return None, "쓰지 않는 말"
    if JUDGE_RE.search(both):
        return None, "판단 · 권유 말"
    return (head, body), ""


@dataclass
class Tally:
    ok: int = 0
    no_text: int = 0
    api_errors: int = 0
    refused: int = 0
    dropped: Counter = field(default_factory=Counter)


async def summarize_all(todo: List[Tuple[dict, str]], client, model: str = MODEL, effort: str = "low",
                        concurrency: int = 4) -> Tuple[Dict[int, Tuple[str, str]], Tally]:
    """원문이 붙은 공시들의 요약을 받아요.

    Args:
        todo: (공시 줄, 원문 글) 목록.
        client: messages.create를 가진 비동기 클라이언트(anthropic.AsyncAnthropic 또는 시험용 가짜).
    Returns:
        공시 id → (headline, summary), 건수 묶음.
    """
    system = [{"type": "text", "text": SYSTEM, "cache_control": {"type": "ephemeral"}}]
    gate = asyncio.Semaphore(concurrency)
    out: Dict[int, Tuple[str, str]] = {}
    tally = Tally()

    async def one(row: dict, text: str) -> None:
        async with gate:
            try:
                response = await client.messages.create(
                    model=model,
                    max_tokens=4000,
                    system=system,
                    thinking={"type": "adaptive"},
                    output_config={"effort": effort, "format": {"type": "json_schema", "schema": SCHEMA}},
                    messages=[{"role": "user", "content": user_message(row, text)}],
                )
            except Exception as e:  # 인증 실패는 끝까지 올려요
                if type(e).__name__ in ("AuthenticationError", "PermissionDeniedError"):
                    raise
                tally.api_errors += 1
                print(f"  Claude API 오류 1건 (공시 id {row['id']}, {type(e).__name__})")
                return
        if response.stop_reason == "refusal":
            tally.refused += 1
            return
        if response.stop_reason == "max_tokens":
            tally.dropped["잘림"] += 1
            return
        text_out = next((b.text for b in response.content if b.type == "text"), "")
        try:
            answer = json.loads(text_out)
        except ValueError:
            tally.dropped["JSON 아님"] += 1
            return
        got, why = check_answer(answer)
        if got is None:
            tally.dropped[why] += 1
            return
        out[row["id"]] = got
        tally.ok += 1

    await asyncio.gather(*(one(r, t) for r, t in todo))
    return out, tally


def write_preview(rows: List[dict], got: Dict[int, Tuple[str, str]]) -> None:
    PREVIEW.parent.mkdir(parents=True, exist_ok=True)
    cards = []
    for r in rows:
        if r["id"] not in got:
            continue
        head, body = got[r["id"]]
        cards.append(f"<li><small>{html.escape(r['source'].upper())} · {html.escape(r['company'])} · "
                     f"{html.escape(r['title'])} · {html.escape(str(r['filed_at'])[:10])}</small>"
                     f"<b>{html.escape(head)}</b><p>{html.escape(body)}</p>"
                     f"<a href=\"{html.escape(r['url'])}\">원문 보기</a></li>")
    PREVIEW.write_text("<!doctype html><meta charset=utf-8><title>공시 AI 요약 미리보기</title>"
                       "<style>body{font-family:sans-serif;max-width:440px;margin:24px auto}li{margin:0 0 18px}"
                       "b{display:block;margin:4px 0}p{margin:4px 0;color:#444}small{color:#888}</style>"
                       f"<ul>{''.join(cards)}</ul>", encoding="utf-8")


def main(argv: Optional[List[str]] = None) -> int:
    p = argparse.ArgumentParser(description="공시 AI 요약(Claude API)")
    p.add_argument("--limit", type=int, help="이만큼만")
    p.add_argument("--redo", help="이 공시 id들만 다시(쉼표로)")
    p.add_argument("--model", default=MODEL)
    p.add_argument("--effort", default="low", choices=["low", "medium", "high"])
    p.add_argument("--concurrency", type=int, default=4)
    p.add_argument("--dry-run", action="store_true", help="Claude는 부르지만 DB에 안 쓰고 미리보기 파일만")
    args = p.parse_args(argv)

    try:
        import anthropic
    except ImportError:
        sys.exit("anthropic 패키지가 없어요: 저장소 맨 위에서 uv sync")
    load_root_env()
    rest = Rest.from_env()
    now = dt.datetime.now(dt.timezone.utc)
    rows = by_ids(rest, [int(x) for x in args.redo.split(",") if x.strip()]) if args.redo else candidates(rest, now)
    if args.limit:
        rows = rows[:args.limit]
    print(f"요약할 공시 {len(rows)}건 (SEC {sum(r['source'] == 'sec' for r in rows)} · "
          f"DART {sum(r['source'] == 'dart' for r in rows)}, 모델 {args.model}, effort {args.effort})")
    if not rows:
        return 0

    # 1. 원문 받기(순서대로: SEC는 초당 10번 한도)
    todo, missing = [], 0
    agent = os.environ.get("SEC_USER_AGENT", "")
    dart_key = os.environ.get("DART_API_KEY", "")
    for r in rows:
        try:
            if r["source"] == "sec":
                if not agent:
                    sys.exit("SEC_USER_AGENT 값이 없어요. 관리자가 저장소 맨 위 .env에 넣어요.")
                text = sec_text(r, urllib_fetch, agent)
            else:
                if not dart_key:
                    sys.exit("DART_API_KEY 값이 없어요. 관리자가 저장소 맨 위 .env에 넣어요.")
                text = dart_text(r, urllib_fetch, dart_key)
        except (RuntimeError, OSError) as e:
            missing += 1
            print(f"  원문 못 받음 1건 (공시 id {r['id']}): {e}")
            continue
        if text.strip():
            todo.append((r, text))
        else:
            missing += 1
    print(f"  원문 받음 {len(todo)}건 · 못 받음 {missing}건")

    # 2. 요약 받기
    async def run():
        async with anthropic.AsyncAnthropic() as client:
            return await summarize_all(todo, client, args.model, args.effort, args.concurrency)

    got, tally = asyncio.run(run())
    print(f"  받음 {tally.ok}건 · 버림 {sum(tally.dropped.values())}건 {dict(tally.dropped)}"
          f" · 거절 {tally.refused} · API 오류 {tally.api_errors}")
    if args.dry_run:
        write_preview(rows, got)
        print(f"DB에 쓰지 않았어요(--dry-run). 미리보기: {PREVIEW.relative_to(ROOT)}")
        return 0

    # 3. 쓰기(공시 한 줄씩, id 조건)
    stamp = now.strftime("%Y-%m-%dT%H:%M:%SZ")
    for did, (head, body) in got.items():
        rest.update("disclosures", {"id": f"eq.{did}"},
                    {"headline": head, "summary": body, "summary_model": args.model, "summarized_at": stamp})
    print(f"DB에 썼어요: 공시 {len(got)}건. 버린 것과 오류 난 것은 비어 있어 다음에 다시 해요")
    return 0


if __name__ == "__main__":
    sys.exit(main())
