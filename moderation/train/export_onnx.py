#!/usr/bin/env python3
"""둥지 지킴이 모델을 Vercel에서 돌릴 수 있는 모양(ONNX)으로 내보내요.

쓰는 법 (석이 컴퓨터에서, 저장소 맨 위 폴더에서)
    python3 moderation/serve/run_local_test.py                        # 설치·내보내기·시험을 한 번에 (권해요)
    python3 moderation/train/export_onnx.py                           # 내보내기만: 학습 전의 작은 모델로 크기·속도 시험
    python3 moderation/train/export_onnx.py --model 경로/학습한-모델    # 학습한 모델 내보내기

하는 일
    1) 모델과 토크나이저를 받아요(처음에는 Hugging Face에서 내려받아요)
    2) ONNX로 내보내요            → moderation/models/export/model.fp32.onnx
    3) 가볍게 줄여요(8비트 양자화)  → moderation/models/export/model.int8.onnx
    4) 원래 모델과 값이 같은지 보고, 한 줄 판정 시간을 재요(CPU 1개 기준)
    5) Vercel에 올릴 파일을 moderation/serve/model/ 에 써요
       model.onnx, tokenizer.json, labels.json, export_info.json
    6) 저장한 토크나이저가 원래 토크나이저와 똑같이 나누는지, 판정 코드로 한 번 돌려 봐요

학습 전의 모델(--model을 주지 않았을 때)은 분류하는 부분이 비어 있어서 점수가 뜻이 없어요.
크기와 속도를 재는 데만 써요. export_info.json의 "trained"가 false로 적혀요.

버전에 따라 달라지는 곳 (12/6 05:40에 문서로 확인)
    - transformers는 pytorch_model.bin을 읽을 때 torch 2.6 이상을 요구해요. 바탕 모델이 .bin만 있어서
      requirements.txt를 torch>=2.6으로 올렸어요.
    - torch 2.9부터 torch.onnx.export의 기본이 dynamo=True예요. torch 2.15 문서에도 옛 방식(dynamo=False)은
      아직 있어요. 여기서는 옛 방식을 먼저 쓰고, 안 되면 새 방식(onnx, onnxscript 필요)으로 다시 해요.
    - transformers 5는 토크나이저의 Rust 쪽 본체를 _tokenizer로 보여 줘요. backend_tokenizer와 둘 다 찾아봐요.
    - 모델 출력이 버전마다 튜플이거나 객체일 수 있어서, logits 하나만 내놓는 껍데기로 감싸 내보내요.

12/6 06:00 기준으로 이 파일은 PyTorch가 있는 곳에서 끝까지 돌려 보지 못했어요(작성한 환경에 PyTorch가 없었어요).
처음 돌릴 때 오류가 나면 moderation/serve/README.md의 '안 될 때'를 봐요.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import shutil
import statistics
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_MODEL = "beomi/KcELECTRA-small-v2022"   # MIT. 작은 모델부터 시작해요(12/6)
DEFAULT_LABELS = "solicit,rumor,incite,abuse"    # scripts/check_data.py의 LABELS와 같은 순서
INPUTS = ("input_ids", "attention_mask", "token_type_ids")   # keeper_runtime.py가 넣는 이름과 같아요

# 뜻이 평범한 시험 문장이에요. 실제 채팅이나 학습·평가 문장을 넣지 않아요.
SAMPLES = [
    "오늘 장 어떻게 보세요?",
    "저는 조금 더 지켜보려고요.",
    "점심 먹고 다시 올게요",
    "공시 올라온 거 보셨어요? 생각보다 내용이 길던데 다 읽어 보신 분 있나요",
    "어제 발표 내용을 다시 읽어 봤는데 지난번이랑 크게 달라진 건 없어 보여요. 다들 어떻게 보셨는지 궁금합니다. 저는 일단 기다려 보려고요.",
]


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="둥지 지킴이 모델을 ONNX로 내보내요.")
    parser.add_argument("--model", default=DEFAULT_MODEL, help="Hugging Face 모델 이름이나 학습한 모델 폴더")
    parser.add_argument("--out", default=str(ROOT / "moderation" / "serve" / "model"), help="Vercel에 올릴 파일을 쓸 폴더")
    parser.add_argument("--work", default=str(ROOT / "moderation" / "models" / "export"), help="중간 파일을 둘 폴더(저장소에 올라가지 않아요)")
    parser.add_argument("--labels", default=DEFAULT_LABELS, help="구분 이름(쉼표로)")
    parser.add_argument("--max-len", type=int, default=64, help="채팅 한 줄을 자르는 길이(토큰)")
    parser.add_argument("--opset", type=int, default=17, help="옛 방식(dynamo=False)으로 내보낼 때의 ONNX 판")
    parser.add_argument("--float", action="store_true", help="줄이지 않은 모델(fp32)을 올릴 파일로 써요")
    parser.add_argument("--runs", type=int, default=200, help="시간을 잴 때 돌리는 횟수")
    return parser.parse_args()


def mb(path: Path) -> float:
    return path.stat().st_size / 1_000_000


def percentile(values, q: float) -> float:
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, max(0, round(q * (len(ordered) - 1))))]


def backend_of(tokenizer):
    """transformers 4와 5에서 Rust 쪽 토크나이저(tokenizers.Tokenizer)를 찾아요. 없으면 None."""
    for name in ("backend_tokenizer", "_tokenizer"):
        backend = getattr(tokenizer, name, None)
        if backend is not None and hasattr(backend, "save") and hasattr(backend, "encode"):
            return backend
    return None


def load_model(auto_model, name: str, labels):
    """분류 모델을 올려요. 주의 계산은 기본형(eager)으로 해요(내보내기가 가장 잘 되는 모양)."""
    kwargs = dict(num_labels=len(labels), problem_type="multi_label_classification", output_loading_info=True)
    try:
        return auto_model.from_pretrained(name, attn_implementation="eager", **kwargs)
    except TypeError:   # attn_implementation을 모르는 옛 버전
        return auto_model.from_pretrained(name, **kwargs)


def missing_keys(loading) -> list:
    if isinstance(loading, dict):
        return list(loading.get("missing_keys") or [])
    return list(getattr(loading, "missing_keys", None) or [])


def make_wrapper(torch, inner):
    """모델 출력이 버전마다 달라도 logits 하나만 내놓게 감싸요."""

    class LogitsOnly(torch.nn.Module):
        def __init__(self, model):
            super().__init__()
            self.model = model

        def forward(self, input_ids, attention_mask, token_type_ids):
            out = self.model(input_ids=input_ids, attention_mask=attention_mask, token_type_ids=token_type_ids)
            return out[0] if isinstance(out, (tuple, list)) else out.logits

    wrapper = LogitsOnly(inner)
    wrapper.eval()
    return wrapper


def encode(tokenizer, torch, text: str, max_len: int):
    """한 문장을 모델 입력 세 개로 바꿔요(없는 칸은 채워요)."""
    enc = tokenizer(text, return_tensors="pt", truncation=True, max_length=max_len)
    ids = enc["input_ids"]
    mask = enc.get("attention_mask")
    types = enc.get("token_type_ids")
    if mask is None:
        mask = torch.ones_like(ids)
    if types is None:
        types = torch.zeros_like(ids)
    return ids, mask, types


def export_onnx(torch, wrapper, example, path: Path, opset: int):
    """옛 방식(dynamo=False)을 먼저 쓰고, 안 되면 새 방식(dynamo=True)으로 내보내요. (쓴 방식, 판)을 돌려줘요."""
    problems = []
    dynamic_axes = {name: {0: "batch", 1: "tokens"} for name in INPUTS}
    dynamic_axes["logits"] = {0: "batch"}
    old_style = dict(
        input_names=list(INPUTS),
        output_names=["logits"],
        dynamic_axes=dynamic_axes,
        opset_version=opset,
        do_constant_folding=True,
    )
    with torch.no_grad():
        try:
            try:
                torch.onnx.export(wrapper, example, str(path), dynamo=False, **old_style)
            except TypeError as error:
                if "dynamo" not in str(error):
                    raise
                torch.onnx.export(wrapper, example, str(path), **old_style)   # dynamo 인자가 없는 옛 torch
            return "torchscript", opset
        except Exception as error:   # 옛 방식이 없어졌거나 이 모델에서 안 될 때
            problems.append(f"옛 방식(dynamo=False): {type(error).__name__}: {str(error)[:300]}")
            print("   옛 방식으로 안 돼서 새 방식(dynamo=True)으로 다시 해요")
        try:
            torch.onnx.export(
                wrapper,
                example,
                str(path),
                dynamo=True,
                input_names=list(INPUTS),
                output_names=["logits"],
                dynamic_shapes=tuple({0: "batch", 1: "tokens"} for _ in INPUTS),
                external_data=False,   # 가중치를 파일 하나에 담아요(66MB라 2GB 한도와 멀어요)
            )
            return "dynamo", None
        except Exception as error:
            problems.append(f"새 방식(dynamo=True): {type(error).__name__}: {str(error)[:300]}")
    raise RuntimeError("ONNX로 내보내지 못했어요.\n   " + "\n   ".join(problems))


def make_session(path: Path):
    import onnxruntime as ort

    options = ort.SessionOptions()
    options.intra_op_num_threads = 1   # Vercel 함수의 CPU 1개에 맞춰 재요
    options.inter_op_num_threads = 1
    return ort.InferenceSession(str(path), sess_options=options, providers=["CPUExecutionProvider"])


def run_onnx(session, feeds_list):
    names = [item.name for item in session.get_inputs()]
    return [session.run(None, {name: feeds[name] for name in names})[0][0] for feeds in feeds_list]


def time_onnx(session, feeds_list, runs: int):
    names = [item.name for item in session.get_inputs()]
    for feeds in feeds_list:   # 몸풀기
        session.run(None, {name: feeds[name] for name in names})
    spent = []
    for index in range(runs):
        feeds = feeds_list[index % len(feeds_list)]
        started = time.perf_counter()
        session.run(None, {name: feeds[name] for name in names})
        spent.append((time.perf_counter() - started) * 1000)
    return statistics.median(spent), percentile(spent, 0.95)


def main() -> int:
    args = parse_args()
    labels = [item.strip() for item in args.labels.split(",") if item.strip()]
    out, work = Path(args.out), Path(args.work)
    work.mkdir(parents=True, exist_ok=True)
    out.mkdir(parents=True, exist_ok=True)

    try:
        import numpy as np
        import onnxruntime
        import tokenizers
        import torch
        import transformers
        from transformers import AutoModelForSequenceClassification, AutoTokenizer
    except ImportError as error:
        print(f"필요한 것이 깔려 있지 않아요: {error.name}. 먼저  pip install -r moderation/train/requirements.txt")
        return 2

    # 1) 모델과 토크나이저
    print(f"① 모델 받기: {args.model}")
    tokenizer = AutoTokenizer.from_pretrained(args.model)
    backend = backend_of(tokenizer)
    if backend is None:
        print("이 모델의 토크나이저에서 tokenizer.json을 만들 수 없어요(Rust 쪽 본체가 없어요). 다른 바탕 모델을 고르거나 석이에게 알려요.")
        return 1
    try:
        model, loading = load_model(AutoModelForSequenceClassification, args.model, labels)
    except (RuntimeError, ValueError, OSError) as error:
        text = str(error)
        print("모델을 올리지 못했어요.")
        if "torch.load" in text or "v2.6" in text:
            print("   torch가 2.6보다 옛것이에요.  pip install -U 'torch>=2.6'  뒤에 다시 해요.")
        else:
            print("   학습한 모델이면 구분 수와 --labels의 수가 같은지 확인해요.")
        print(f"   ({type(error).__name__}: {text[:300]})")
        return 1
    missing = missing_keys(loading)
    trained = not missing
    model.config.id2label = {index: label for index, label in enumerate(labels)}
    model.config.label2id = {label: index for index, label in enumerate(labels)}
    model.eval()
    wrapper = make_wrapper(torch, model)
    params = sum(p.numel() for p in model.parameters())
    print(f"   파라미터 {params / 1e6:.1f}M · 학습된 모델인가: {'예' if trained else '아니요(분류하는 부분이 비어 있음. 크기·속도 시험용)'}")
    print(f"   torch {torch.__version__} · transformers {transformers.__version__} · onnxruntime {onnxruntime.__version__}")

    # 2) ONNX로 내보내기 (예시 입력은 2줄: 줄 수가 1이면 새 방식이 줄 수를 1로 굳혀 버릴 수 있어요)
    one = encode(tokenizer, torch, SAMPLES[3], args.max_len)
    example = tuple(tensor.repeat(2, 1) for tensor in one)
    fp32 = work / "model.fp32.onnx"
    print(f"② ONNX로 내보내기 → {fp32}")
    started = time.perf_counter()
    exporter, opset = export_onnx(torch, wrapper, example, fp32, args.opset)
    print(f"   {exporter} 방식으로 내보냈어요 ({time.perf_counter() - started:.0f}초)")

    # 3) 가볍게 줄이기
    int8 = work / "model.int8.onnx"
    if args.float:
        print("③ 줄이기는 건너뛰어요(--float)")
    else:
        print(f"③ 8비트로 줄이기 → {int8}")
        from onnxruntime.quantization import QuantType, quantize_dynamic

        quantize_dynamic(str(fp32), str(int8), weight_type=QuantType.QInt8)

    # 4) 값이 같은지, 얼마나 빠른지
    print("④ 확인하고 재기")
    feeds_list, torch_logits = [], []
    with torch.no_grad():
        for text in SAMPLES:
            tensors = encode(tokenizer, torch, text, args.max_len)
            torch_logits.append(wrapper(*tensors)[0].numpy())
            feeds_list.append({name: tensor.numpy().astype(np.int64) for name, tensor in zip(INPUTS, tensors)})

    def sigmoid(x):
        return 1.0 / (1.0 + np.exp(-np.asarray(x, dtype=np.float64)))

    session_fp32 = make_session(fp32)
    onnx_logits = run_onnx(session_fp32, feeds_list)
    diff_export = max(float(np.max(np.abs(a - b))) for a, b in zip(torch_logits, onnx_logits))
    p50_fp32, p95_fp32 = time_onnx(session_fp32, feeds_list, args.runs)
    print(f"   원래 모델과 ONNX의 차이(가장 큰 값): {diff_export:.6f}  {'← 같아요' if diff_export < 1e-3 else '← 커요. 석이에게 알려요'}")
    print(f"   줄이기 전: {mb(fp32):6.1f}MB · 모델만 한 줄에 가운데 {p50_fp32:.1f}ms, 95번째 {p95_fp32:.1f}ms")

    diff_quant = None
    p50_int8 = p95_int8 = None
    if not args.float:
        session_int8 = make_session(int8)
        int8_logits = run_onnx(session_int8, feeds_list)
        diff_quant = max(float(np.max(np.abs(sigmoid(a) - sigmoid(b)))) for a, b in zip(onnx_logits, int8_logits))
        p50_int8, p95_int8 = time_onnx(session_int8, feeds_list, args.runs)
        print(f"   줄인 뒤   : {mb(int8):6.1f}MB · 모델만 한 줄에 가운데 {p50_int8:.1f}ms, 95번째 {p95_int8:.1f}ms")
        print(f"   줄이면서 달라진 점수(가장 큰 차이, 0~1 가운데): {diff_quant:.4f}")

    # 5) Vercel에 올릴 파일 쓰기
    chosen = fp32 if args.float else int8
    shutil.copyfile(chosen, out / "model.onnx")
    backend.save(str(out / "tokenizer.json"))
    (out / "labels.json").write_text(json.dumps(labels, ensure_ascii=False) + "\n", encoding="utf-8")

    # 6-1) 저장한 tokenizer.json이 원래 토크나이저와 똑같이 나누는지 (판정 함수와 같은 설정으로)
    saved = tokenizers.Tokenizer.from_file(str(out / "tokenizer.json"))
    saved.enable_truncation(max_length=args.max_len)
    saved.no_padding()
    same_tokens = sum(
        list(saved.encode(text).ids) == [int(i) for i in tokenizer(text, truncation=True, max_length=args.max_len)["input_ids"]]
        for text in SAMPLES
    )
    print(f"   토큰 나누기: 시험 문장 {len(SAMPLES)}개 중 {same_tokens}개가 원래와 같아요"
          + ("" if same_tokens == len(SAMPLES) else "  ← 달라요. 석이에게 알려요"))

    info = {
        "model": args.model if not Path(args.model).exists() else Path(args.model).name,
        "trained": trained,
        "quantized": not args.float,
        "max_len": args.max_len,
        "labels": labels,
        "exporter": exporter,
        "opset": opset,
        "params_m": round(params / 1e6, 1),
        "bytes": (out / "model.onnx").stat().st_size,
        "fp32_bytes": fp32.stat().st_size,
        "exported_at": dt.datetime.now().astimezone().isoformat(timespec="seconds"),
        "versions": {
            "torch": torch.__version__,
            "transformers": transformers.__version__,
            "tokenizers": tokenizers.__version__,
            "onnxruntime": onnxruntime.__version__,
        },
        "check": {
            "torch_vs_onnx_max_diff": round(diff_export, 6),
            "int8_vs_fp32_max_score_diff": None if diff_quant is None else round(diff_quant, 4),
            "same_tokens": f"{same_tokens}/{len(SAMPLES)}",
        },
        "local_ms": {
            "fp32_p50": round(p50_fp32, 2),
            "fp32_p95": round(p95_fp32, 2),
            "int8_p50": None if p50_int8 is None else round(p50_int8, 2),
            "int8_p95": None if p95_int8 is None else round(p95_int8, 2),
        },
    }
    (out / "export_info.json").write_text(json.dumps(info, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"⑤ 올릴 파일을 썼어요 → {out}")
    for name in ("model.onnx", "tokenizer.json", "labels.json", "export_info.json"):
        print(f"   {name:<18} {mb(out / name):7.2f}MB")

    # 6-2) Vercel에서 도는 코드 그대로 한 번 돌려 보기
    print("⑥ 판정 코드(moderation/serve/keeper_runtime.py)로 돌려 보기")
    sys.path.insert(0, str(ROOT / "moderation" / "serve"))
    os.environ["KEEPER_MODEL_DIR"] = str(out)
    try:
        import keeper_runtime

        keeper_runtime.unload()
        first = keeper_runtime.judge(SAMPLES[0])
        totals = [keeper_runtime.judge(SAMPLES[i % len(SAMPLES)])["ms"]["total"] for i in range(args.runs)]
        print(f"   모델 올리기 {first['ms']['load']:.0f}ms · 한 줄 판정(토크나이저 포함) 가운데 {statistics.median(totals):.1f}ms, 95번째 {percentile(totals, 0.95):.1f}ms")
    except Exception as error:   # 여기서 막혀도 파일은 이미 써 뒀어요
        print(f"   돌려 보지 못했어요: {type(error).__name__}: {str(error)[:200]}")

    print()
    print("다음: moderation/serve/README.md의 ③(내 컴퓨터에서 띄워 보기)부터 이어서 해요.")
    print("내 컴퓨터에서 잰 시간은 참고용이에요. Vercel의 CPU는 다르니 올린 뒤에 다시 재요.")
    return 0 if same_tokens == len(SAMPLES) and diff_export < 1e-3 else 1


if __name__ == "__main__":
    sys.exit(main())
