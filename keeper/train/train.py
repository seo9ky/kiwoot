#!/usr/bin/env python3
"""둥지 지킴이 2단계 모델을 학습해요(여러 라벨 분류: solicit, rumor, incite, abuse).

쓰는 법 (석이 컴퓨터나 GPU 노트북에서, 저장소 맨 위 폴더에서)
    pip install -r keeper/train/requirements.txt
    python3 keeper/train/train.py                 # 학습만
    python3 keeper/train/train.py --export        # 학습하고 Vercel에 올릴 파일까지(keeper/serve/model/)

하는 일
    1) 학습 문장을 읽어요: keeper/data/train/*.jsonl (모양은 keeper/LABELING.md 4절)
       평가 문장(keeper/data/eval/)은 읽지 않아요. 평가는 마지막에 한 번만, 따로 해요.
    2) 학습 문장의 일부(기본 10%)를 '검증 몫'으로 떼어 둬요. 같은 문장(띄어쓰기·대소문자만 다른 것 포함)은
       한쪽에만 들어가요. 검증 몫으로 학습을 멈출 때와 문턱값을 정해요.
    3) 바탕 모델(기본 beomi/KcELECTRA-small-v2022, MIT)을 미세 조정해요.
       구분마다 정답 문장이 적으면 손실에 무게를 더 줘요(pos_weight).
    4) 구분마다 문턱값을 검증 몫에서 정해요(가안, 고도화 페이지 4절):
       - solicit: 놓치지 않는 쪽. 검증 몫에서 놓친 비율이 10% 이하인 가장 높은 문턱값
       - rumor, incite, abuse: 잘못 막지 않는 쪽. 정밀도에 무게를 둔 F0.5가 가장 높은 문턱값
    5) 학습한 모델을 keeper/models/trained/ 에 저장해요(저장소에 올라가지 않아요).
       학습 기록(건수와 점수만, 문장 없음)을 keeper/results/train-<시각>.json 에 남겨요.
    6) --export 를 주면 keeper/train/export_onnx.py 로 ONNX로 내보내고, 문턱값을
       keeper/serve/model/thresholds.json 에 써요. 판정 함수(keeper_runtime.py)가 이 파일을 읽어요.

지킬 것
    - 문장을 화면에 찍거나 결과 파일에 쓰지 않아요. 건수와 id만 써요(keeper/CLAUDE.md).
    - 검증 몫의 점수는 '학습 문장에서 떼어 낸 몫의 점수'예요. 발표용 숫자는 평가 문장으로 따로 재요.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import math
import random
import re
import subprocess
import sys
import time
import unicodedata
from collections import Counter
from pathlib import Path
from typing import Dict, List, Sequence, Tuple

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_MODEL = "beomi/KcELECTRA-small-v2022"
LABELS = ["solicit", "rumor", "incite", "abuse"]   # export_onnx.py, scripts/check_data.py와 같은 순서
RECALL_FIRST = {"solicit"}                         # 놓치지 않는 쪽으로 문턱값을 정하는 구분
RECALL_TARGET = 0.90
F_BETA = 0.5                                       # 나머지 구분: 정밀도에 무게


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="둥지 지킴이 2단계 모델을 학습해요.")
    p.add_argument("--data", default=str(ROOT / "keeper" / "data" / "train"), help="학습 문장 폴더(*.jsonl)")
    p.add_argument("--base", default=DEFAULT_MODEL, help="바탕 모델 이름이나 폴더")
    p.add_argument("--out", default=str(ROOT / "keeper" / "models" / "trained"), help="학습한 모델을 저장할 폴더")
    p.add_argument("--results", default=str(ROOT / "keeper" / "results"), help="학습 기록을 남길 폴더")
    p.add_argument("--epochs", type=int, default=4)
    p.add_argument("--batch", type=int, default=32)
    p.add_argument("--lr", type=float, default=5e-5)
    p.add_argument("--max-len", type=int, default=64, help="export_onnx.py의 --max-len과 같아야 해요")
    p.add_argument("--val-ratio", type=float, default=0.1)
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--export", action="store_true", help="학습 뒤 ONNX로 내보내고 문턱값까지 keeper/serve/model/에 써요")
    p.add_argument("--serve-dir", default=str(ROOT / "keeper" / "serve" / "model"))
    return p.parse_args()


# ── 데이터 ────────────────────────────────────────────────────

def same_key(text: str) -> str:
    """같은 문장인지 볼 때 쓰는 모양(scripts/check_data.py와 같은 생각: 띄어쓰기·대소문자 무시)."""
    text = unicodedata.normalize("NFKC", text).lower()
    return re.sub(r"\s+", "", text)


def load_rows(folder: Path) -> List[dict]:
    if "eval" in folder.resolve().parts:
        raise SystemExit("평가 폴더는 학습에 쓰지 않아요. --data 를 확인해요.")
    rows: List[dict] = []
    files = sorted(folder.glob("*.jsonl"))
    if not files:
        raise SystemExit(f"학습 문장이 없어요: {folder}/*.jsonl  (모양은 keeper/LABELING.md 4절)")
    for path in files:
        for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
            if not line.strip():
                continue
            try:
                row = json.loads(line)
            except ValueError:
                raise SystemExit(f"{path.name} {number}번째 줄이 JSON이 아니에요. python3 scripts/check_data.py 로 먼저 봐요.")
            labels = row.get("labels")
            if not isinstance(row.get("text"), str) or not isinstance(labels, list):
                raise SystemExit(f"{path.name} {number}번째 줄에 text 또는 labels가 없어요. python3 scripts/check_data.py 로 먼저 봐요.")
            unknown = [label for label in labels if label not in LABELS]
            if unknown:
                raise SystemExit(f"{path.name} id {row.get('id')}: 모르는 구분 {unknown}")
            rows.append({"id": row.get("id"), "text": row["text"], "labels": sorted(set(labels))})
    return rows


def split_rows(rows: List[dict], ratio: float, seed: int) -> Tuple[List[dict], List[dict]]:
    """같은 문장 묶음 단위로, 라벨 모양마다 비슷한 비율로 검증 몫을 떼어요."""
    groups: Dict[str, List[dict]] = {}
    for row in rows:
        groups.setdefault(same_key(row["text"]), []).append(row)
    by_signature: Dict[str, List[List[dict]]] = {}
    for members in groups.values():
        signature = ",".join(members[0]["labels"]) or "(정상)"
        by_signature.setdefault(signature, []).append(members)
    rng = random.Random(seed)
    train, val = [], []
    for signature in sorted(by_signature):
        bucket = by_signature[signature]
        rng.shuffle(bucket)
        take = int(round(len(bucket) * ratio))
        if len(bucket) >= 5 and take == 0:
            take = 1
        for index, members in enumerate(bucket):
            (val if index < take else train).extend(members)
    return train, val


def label_matrix(rows: Sequence[dict]) -> List[List[float]]:
    return [[1.0 if label in row["labels"] else 0.0 for label in LABELS] for row in rows]


def count_table(rows: Sequence[dict]) -> Dict[str, int]:
    counts = Counter()
    for row in rows:
        if not row["labels"]:
            counts["(정상)"] += 1
        for label in row["labels"]:
            counts[label] += 1
    return {key: counts.get(key, 0) for key in ["(정상)", *LABELS]}


# ── 점수와 문턱값 ─────────────────────────────────────────────

def confusion(scores: Sequence[float], truth: Sequence[float], threshold: float) -> Tuple[int, int, int, int]:
    tp = fp = fn = tn = 0
    for s, t in zip(scores, truth):
        predicted = s >= threshold
        if predicted and t:
            tp += 1
        elif predicted and not t:
            fp += 1
        elif not predicted and t:
            fn += 1
        else:
            tn += 1
    return tp, fp, fn, tn


def f_beta(tp: int, fp: int, fn: int, beta: float) -> float:
    if tp == 0:
        return 0.0
    precision, recall = tp / (tp + fp), tp / (tp + fn)
    b2 = beta * beta
    return (1 + b2) * precision * recall / (b2 * precision + recall)


def pick_threshold(label: str, scores: Sequence[float], truth: Sequence[float]) -> float:
    grid = [round(0.05 * i, 2) for i in range(1, 20)]
    positives = sum(truth)
    if positives == 0:
        return 0.5
    if label in RECALL_FIRST:
        ok = []
        for t in grid:
            tp, _, fn, _ = confusion(scores, truth, t)
            if tp / positives >= RECALL_TARGET:
                ok.append(t)
        if ok:
            return max(ok)
    # 높은 문턱값부터 봐요: 점수가 같으면 덜 막는 쪽(높은 문턱값)을 골라요
    best_t, best = 0.5, 0.0
    for t in reversed(grid):
        tp, fp, fn, _ = confusion(scores, truth, t)
        value = f_beta(tp, fp, fn, F_BETA if label not in RECALL_FIRST else 1.0)
        if value > best:
            best_t, best = t, value
    return best_t   # 어느 문턱값에서도 맞힌 것이 없으면 0.5(덜 배운 구분이 정상 글을 막지 않게)


def report(scores: List[List[float]], truth: List[List[float]], thresholds: Dict[str, float]) -> Dict[str, dict]:
    """구분마다 놓친 비율과, 정상 글을 잘못 막은 비율(이 구분으로)."""
    out = {}
    normal = [i for i, row in enumerate(truth) if not any(row)]
    for k, label in enumerate(LABELS):
        column = [row[k] for row in scores]
        actual = [row[k] for row in truth]
        tp, fp, fn, tn = confusion(column, actual, thresholds[label])
        wrong_on_normal = sum(1 for i in normal if column[i] >= thresholds[label])
        out[label] = {
            "threshold": thresholds[label],
            "positives": int(sum(actual)),
            "missed": fn,
            "miss_rate": round(fn / (tp + fn), 4) if tp + fn else None,
            "false_alarm_on_normal": wrong_on_normal,
            "false_alarm_rate_on_normal": round(wrong_on_normal / len(normal), 4) if normal else None,
            "precision": round(tp / (tp + fp), 4) if tp + fp else None,
        }
    return out


# ── 학습 ─────────────────────────────────────────────────────

def main() -> int:
    args = parse_args()
    try:
        import numpy as np
        import torch
        from transformers import AutoModelForSequenceClassification, AutoTokenizer
    except ImportError as error:
        print(f"필요한 것이 깔려 있지 않아요: {error.name}. 먼저  pip install -r keeper/train/requirements.txt")
        return 2

    random.seed(args.seed)
    np.random.seed(args.seed)
    torch.manual_seed(args.seed)

    rows = load_rows(Path(args.data))
    train_rows, val_rows = split_rows(rows, args.val_ratio, args.seed)
    print(f"① 학습 문장 {len(rows)}개 → 학습 몫 {len(train_rows)} · 검증 몫 {len(val_rows)}")
    print(f"   학습 몫 건수 {count_table(train_rows)}")
    print(f"   검증 몫 건수 {count_table(val_rows)}")
    if not val_rows:
        print("   검증 몫이 비었어요. 문장을 더 넣거나 --val-ratio 를 키워요.")
        return 1

    device = "cuda" if torch.cuda.is_available() else ("mps" if torch.backends.mps.is_available() else "cpu")
    print(f"② 바탕 모델 {args.base} · 장치 {device}")
    tokenizer = AutoTokenizer.from_pretrained(args.base)
    model = AutoModelForSequenceClassification.from_pretrained(
        args.base,
        num_labels=len(LABELS),
        problem_type="multi_label_classification",
        id2label={i: label for i, label in enumerate(LABELS)},
        label2id={label: i for i, label in enumerate(LABELS)},
    )
    model.to(device)

    def batches(data: Sequence[dict], shuffle: bool):
        order = list(range(len(data)))
        if shuffle:
            random.shuffle(order)
        for start in range(0, len(order), args.batch):
            chunk = [data[i] for i in order[start:start + args.batch]]
            enc = tokenizer([r["text"] for r in chunk], truncation=True, max_length=args.max_len,
                            padding=True, return_tensors="pt")
            enc = {key: value.to(device) for key, value in enc.items()}
            labels = torch.tensor(label_matrix(chunk), dtype=torch.float32, device=device)
            yield enc, labels

    # 정답 문장이 적은 구분에 무게를 더 줘요(너무 커지지 않게 1~10 사이)
    train_truth = label_matrix(train_rows)
    pos = [sum(row[k] for row in train_truth) for k in range(len(LABELS))]
    neg = [len(train_truth) - p for p in pos]
    pos_weight = torch.tensor([min(10.0, max(1.0, n / p)) if p else 1.0 for p, n in zip(pos, neg)],
                              dtype=torch.float32, device=device)
    loss_fn = torch.nn.BCEWithLogitsLoss(pos_weight=pos_weight)

    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=0.01)
    steps = args.epochs * math.ceil(len(train_rows) / args.batch)
    warmup = max(1, int(steps * 0.1))
    scheduler = torch.optim.lr_scheduler.LambdaLR(
        optimizer, lambda step: min(1.0, (step + 1) / warmup) * max(0.0, (steps - step) / max(1, steps - warmup)))

    def predict(data: Sequence[dict]) -> List[List[float]]:
        model.eval()
        out: List[List[float]] = []
        with torch.no_grad():
            for enc, _ in batches(data, shuffle=False):
                logits = model(**enc).logits
                out.extend(torch.sigmoid(logits).cpu().tolist())
        return out

    val_truth = label_matrix(val_rows)
    best_score, best_state, best_epoch = -1.0, None, 0
    history = []
    started = time.perf_counter()
    print(f"③ 학습: {args.epochs}바퀴 · 한 번에 {args.batch}문장 · 학습률 {args.lr}")
    for epoch in range(1, args.epochs + 1):
        model.train()
        total, count = 0.0, 0
        for enc, labels in batches(train_rows, shuffle=True):
            logits = model(**enc).logits
            loss = loss_fn(logits, labels)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
            scheduler.step()
            optimizer.zero_grad()
            total += float(loss) * labels.shape[0]
            count += labels.shape[0]
        val_scores = predict(val_rows)
        f1s = []
        for k in range(len(LABELS)):
            tp, fp, fn, _ = confusion([r[k] for r in val_scores], [r[k] for r in val_truth], 0.5)
            if tp + fn:
                f1s.append(f_beta(tp, fp, fn, 1.0))
        macro = sum(f1s) / len(f1s) if f1s else 0.0
        history.append({"epoch": epoch, "train_loss": round(total / max(1, count), 4), "val_macro_f1@0.5": round(macro, 4)})
        print(f"   {epoch}바퀴: 손실 {total / max(1, count):.4f} · 검증 몫 F1(문턱 0.5, 구분 평균) {macro:.3f}")
        if macro > best_score:
            best_score, best_epoch = macro, epoch
            best_state = {key: value.detach().cpu().clone() for key, value in model.state_dict().items()}

    if best_state is not None:
        model.load_state_dict(best_state)
    print(f"   가장 좋았던 {best_epoch}바퀴의 모델을 써요 ({time.perf_counter() - started:.0f}초)")

    # 문턱값
    val_scores = predict(val_rows)
    thresholds = {label: pick_threshold(label, [r[k] for r in val_scores], [r[k] for r in val_truth])
                  for k, label in enumerate(LABELS)}
    val_report = report(val_scores, val_truth, thresholds)
    print("④ 문턱값과 검증 몫의 결과 (학습 문장에서 떼어 낸 몫이에요. 발표용 숫자가 아니에요)")
    for label in LABELS:
        r = val_report[label]
        miss = "-" if r["miss_rate"] is None else f"{r['miss_rate'] * 100:.1f}%"
        alarm = "-" if r["false_alarm_rate_on_normal"] is None else f"{r['false_alarm_rate_on_normal'] * 100:.1f}%"
        print(f"   {label:<8} 문턱 {r['threshold']:.2f} · 정답 {r['positives']:>4} · 놓침 {miss:>6} · 정상을 잘못 막음 {alarm:>6}")

    # 저장
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    model.to("cpu")
    model.save_pretrained(out)
    tokenizer.save_pretrained(out)
    (out / "thresholds.json").write_text(json.dumps(thresholds, indent=2) + "\n", encoding="utf-8")
    print(f"⑤ 모델 저장 → {out}")

    stamp = dt.datetime.now().strftime("%Y%m%d-%H%M")
    record = {
        "kind": "train",
        "at": dt.datetime.now().astimezone().isoformat(timespec="seconds"),
        "base": args.base,
        "device": device,
        "settings": {k: getattr(args, k) for k in ("epochs", "batch", "lr", "max_len", "val_ratio", "seed")},
        "counts": {"all": len(rows), "train": count_table(train_rows), "val": count_table(val_rows)},
        "pos_weight": [round(float(x), 3) for x in pos_weight.cpu().tolist()],
        "history": history,
        "best_epoch": best_epoch,
        "thresholds": thresholds,
        "threshold_rule": {"recall_first": sorted(RECALL_FIRST), "recall_target": RECALL_TARGET, "f_beta_others": F_BETA},
        "val_report": val_report,
        "note": "검증 몫은 학습 문장에서 떼어 낸 것이에요. 발표용 숫자는 고정한 평가 문장으로 따로 재요.",
    }
    results = Path(args.results)
    results.mkdir(parents=True, exist_ok=True)
    record_path = results / f"train-{stamp}.json"
    record_path.write_text(json.dumps(record, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"   학습 기록 → {record_path.relative_to(ROOT) if record_path.is_relative_to(ROOT) else record_path}")

    if not args.export:
        print()
        print("다음: 내보내려면  python3 keeper/train/train.py --export  또는")
        print(f"      python3 keeper/train/export_onnx.py --model {out}  뒤에 thresholds.json을 keeper/serve/model/로 복사해요.")
        return 0

    print("⑥ ONNX로 내보내기 (keeper/train/export_onnx.py)")
    done = subprocess.run(
        [sys.executable, str(ROOT / "keeper" / "train" / "export_onnx.py"),
         "--model", str(out), "--out", args.serve_dir, "--max-len", str(args.max_len),
         "--labels", ",".join(LABELS)],
        check=False,
    )
    if done.returncode != 0:
        print("   내보내기가 끝까지 되지 않았어요. 위의 메시지를 봐요.")
        return done.returncode
    serve = Path(args.serve_dir)
    (serve / "thresholds.json").write_text(json.dumps(thresholds, indent=2) + "\n", encoding="utf-8")
    print(f"   문턱값 → {serve / 'thresholds.json'}")
    print()
    print("다음: keeper/serve/README.md 의 순서대로 kiwoot-keeper에 다시 배포하고,")
    print("      실제로 가리게 하려면 웹(kiwoot-nest)의 KEEPER_MODEL_ACTS=on (석이가 정해요).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
