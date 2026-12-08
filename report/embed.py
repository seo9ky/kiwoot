"""발언 임베딩: 분류된 발언을 BGE-M3로 벡터로 바꿔 DB(statement_embeddings, pgvector)에 넣어요.

기획서 05 ③ 유사 발언 검색의 1단계 준비예요. 과거 발언은 한 번 미리 넣어 두고, 새 발언은 생길 때마다 더해요.
둘 다 같은 명령이에요: 임베딩이 없거나 글이 바뀐 발언만 골라서 해요.

    uv sync --group similar                          처음 한 번(무거운 패키지: torch 등)
    uv run python -m report.embed --dry-run          몇 건 남았는지만(모델을 올리지 않아요)
    uv run --group similar python -m report.embed --limit 50
    uv run --group similar python -m report.embed    남은 것 모두

무엇을 넣나
    - 섹터가 하나라도 붙은 발언만(섹터가 없는 발언은 비슷한 발언 찾기에 쓰이지 않아요).
    - 넣는 글: 제목 + 한국어 글(번역. 한국 발언은 원문) 앞 2,000자. 한국·미국 발언을 같은 말로 견주려는 것이에요.
    - 모델은 우리 컴퓨터에서 돌아요(BAAI/bge-m3, 1024차원, 처음 한 번 약 2GB 내려받음). 발언을 밖으로 보내지 않아요.
화면에는 건수만 찍어요. 키: 맨 위 .env의 Supabase 값. 실행은 석이.
"""
from __future__ import annotations

import argparse
import hashlib
import sys
from typing import Dict, List, Optional, Protocol, Sequence, Tuple

from report.common import Rest, load_root_env

EMBED_MODEL = "BAAI/bge-m3"
DIM = 1024
MAX_CHARS = 2000
BATCH = 16


class Encoder(Protocol):
    def encode(self, texts: Sequence[str]) -> List[List[float]]: ...


class BgeEncoder:
    """BGE-M3(sentence-transformers). 길이 1로 맞춘 벡터를 돌려줘요."""

    def __init__(self, model: str = EMBED_MODEL):
        try:
            from sentence_transformers import SentenceTransformer
        except ImportError:
            sys.exit("sentence-transformers가 없어요: 저장소 맨 위에서 uv sync --group similar")
        self._model = SentenceTransformer(model)

    def encode(self, texts: Sequence[str]) -> List[List[float]]:
        vectors = self._model.encode(list(texts), batch_size=BATCH, normalize_embeddings=True, show_progress_bar=False)
        return [[float(x) for x in v] for v in vectors]


def embed_text(row: dict) -> str:
    """임베딩에 넣는 글: 제목 + 한국어 글(없으면 원문) 앞부분."""
    body = (row.get("korean_text") or row.get("original_text") or "").strip()
    title = (row.get("title") or "").strip()
    return (title + "\n" + body[:MAX_CHARS]).strip()


def text_hash(model: str, text: str) -> str:
    return hashlib.sha256(f"{model}\n{text}".encode("utf-8")).hexdigest()[:16]


def vector_literal(vector: Sequence[float]) -> str:
    """pgvector가 읽는 글 모양 '[0.1,0.2,…]'."""
    return "[" + ",".join(f"{x:.6f}" for x in vector) + "]"


def todo(rows: Sequence[dict], have: Dict[int, str], model: str = EMBED_MODEL) -> List[Tuple[dict, str, str]]:
    """임베딩이 없거나 글이 바뀐 발언. (발언, 넣을 글, 지문)의 목록을 id 순서로 돌려줘요."""
    out = []
    for r in sorted(rows, key=lambda x: x["id"]):
        text = embed_text(r)
        if not text:
            continue
        h = text_hash(model, text)
        if have.get(r["id"]) != h:
            out.append((r, text, h))
    return out


def embed_rows(items: Sequence[Tuple[dict, str, str]], encoder: Encoder, model: str = EMBED_MODEL,
               batch: int = BATCH) -> List[dict]:
    """statement_embeddings에 넣을 줄. 차원이 다르면 멈춰요."""
    out: List[dict] = []
    for i in range(0, len(items), batch):
        part = items[i:i + batch]
        vectors = encoder.encode([text for _, text, _ in part])
        if len(vectors) != len(part):
            raise RuntimeError("임베딩 수가 보낸 글 수와 달라요")
        for (row, _, h), v in zip(part, vectors):
            if len(v) != DIM:
                raise RuntimeError(f"임베딩 차원이 {DIM}이 아니에요({len(v)}). 모델 이름을 확인해요")
            out.append({"statement_id": row["id"], "model": model, "text_hash": h, "embedding": vector_literal(v)})
    return out


# ── DB ───────────────────────────────────────────────────────────

def load(rest: Rest) -> Tuple[List[dict], Dict[int, str]]:
    """섹터가 붙은 분류된 발언과, 이미 있는 임베딩의 지문."""
    from report.build import select_all

    with_sector = {p["statement_id"] for p in select_all(
        rest, "statement_sectors", {"select": "statement_id"}, key="statement_id,sector_id")}
    rows = [r for r in select_all(rest, "statements", {
        "select": "id,title,korean_text,original_text", "topic": "not.is.null"}) if r["id"] in with_sector]
    have = {e["statement_id"]: e["text_hash"] for e in select_all(
        rest, "statement_embeddings", {"select": "statement_id,text_hash", "model": f"eq.{EMBED_MODEL}"},
        key="statement_id")}
    return rows, have


def main(argv: Optional[List[str]] = None) -> int:
    p = argparse.ArgumentParser(description="발언 임베딩(BGE-M3) → statement_embeddings")
    p.add_argument("--limit", type=int, help="이만큼만")
    p.add_argument("--dry-run", action="store_true", help="남은 건수만(모델을 올리지 않아요)")
    args = p.parse_args(argv)

    load_root_env()
    rest = Rest.from_env()
    rows, have = load(rest)
    items = todo(rows, have)
    print(f"섹터가 붙은 발언 {len(rows)}건 · 임베딩 있음 {len(have)}건 · 새로 넣을 것 {len(items)}건")
    if args.limit:
        items = items[: args.limit]
    if args.dry_run or not items:
        return 0
    encoder = BgeEncoder()
    done = 0
    for i in range(0, len(items), 200):  # 200건마다 DB에 써서, 중간에 끊겨도 이어서 해요
        out = embed_rows(items[i:i + 200], encoder)
        rest.upsert("statement_embeddings", out, on_conflict="statement_id", chunk=100)
        done += len(out)
        print(f"  {done} / {len(items)}")
    print(f"DB에 썼어요: {done}건 (모델 {EMBED_MODEL})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
