"""둥지 지킴이 판정: 모델과 토크나이저를 올리고 채팅 한 줄을 판정해요.

웹 프레임워크와 무관한 부분이에요. app.py가 이것을 불러 써요.
돌릴 때 필요한 것은 onnxruntime, tokenizers, numpy뿐이에요. torch와 transformers는 쓰지 않아요.

지킬 것
- 채팅 원문을 기록(로그)에 남기지 않아요. 돌려주는 값에도 넣지 않아요.
- 지금은 2단계(분류 모델)만 있어요. 0단계(전처리)와 1단계(규칙)는 시제품의 파이썬 코드를 옮겨 judge() 앞에 붙여요.
"""
from __future__ import annotations

import json
import os
import threading
import time
from pathlib import Path
from typing import Any, Dict, List

os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")

MAX_LEN = 64             # 채팅 한 줄을 자르는 길이(토큰). export_info.json에 값이 있으면 그것을 써요
MAX_CHARS = 500          # 이보다 긴 글은 받지 않아요
DEFAULT_THRESHOLD = 0.5  # 시험용 값이에요. 구분마다의 문턱값은 학습 뒤에 model/thresholds.json으로 정해요

_lock = threading.Lock()
_state: Dict[str, Any] = {}   # 한 번 올린 모델을 다음 요청에서 다시 써요


class ModelNotReady(RuntimeError):
    """모델 파일이 없거나 올릴 수 없을 때."""


def model_dir() -> Path:
    """모델 파일이 있는 폴더. 환경 변수 KEEPER_MODEL_DIR로 바꿀 수 있어요(시험할 때)."""
    custom = os.environ.get("KEEPER_MODEL_DIR")
    return Path(custom) if custom else Path(__file__).resolve().parent / "model"


def _read_json(path: Path, default: Any) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def is_loaded() -> bool:
    return _state.get("session") is not None


def unload() -> None:
    """올려 둔 모델을 내려요(시험할 때만 써요)."""
    with _lock:
        _state.clear()


def load() -> Dict[str, Any]:
    """모델과 토크나이저를 올려요. 이미 올라가 있으면 그대로 돌려줘요."""
    if is_loaded():
        return _state
    with _lock:
        if is_loaded():
            return _state
        started = time.perf_counter()
        folder = model_dir()
        model_path = folder / "model.onnx"
        tokenizer_path = folder / "tokenizer.json"
        if not model_path.is_file() or not tokenizer_path.is_file():
            raise ModelNotReady(
                "model/model.onnx 또는 model/tokenizer.json이 없어요. moderation/train/export_onnx.py를 먼저 돌려요."
            )

        # 무거운 것은 여기서 불러요. 처음 부를 때 걸리는 시간에 이것까지 들어가게 하려는 것이에요.
        import onnxruntime as ort
        from tokenizers import Tokenizer

        info = _read_json(folder / "export_info.json", {})
        labels = _read_json(folder / "labels.json", None) or info.get("labels") or []
        max_len = int(info.get("max_len") or MAX_LEN)

        options = ort.SessionOptions()
        options.intra_op_num_threads = 1   # Vercel 무료 요금제는 CPU가 하나예요
        options.inter_op_num_threads = 1
        session = ort.InferenceSession(str(model_path), sess_options=options, providers=["CPUExecutionProvider"])

        tokenizer = Tokenizer.from_file(str(tokenizer_path))
        tokenizer.enable_truncation(max_length=max_len)
        tokenizer.no_padding()

        _state.update(
            session=session,
            tokenizer=tokenizer,
            input_names=[item.name for item in session.get_inputs()],
            labels=list(labels),
            thresholds=_read_json(folder / "thresholds.json", {}),
            info=info,
            max_len=max_len,
            model_bytes=model_path.stat().st_size,
            load_ms=round((time.perf_counter() - started) * 1000, 1),
            loaded_at=time.time(),
            calls=0,
        )
        return _state


def judge(text: str) -> Dict[str, Any]:
    """채팅 한 줄을 판정해요. 구분마다 0~1 사이의 점수를 돌려줘요."""
    import numpy as np

    t0 = time.perf_counter()
    was_loaded = is_loaded()
    state = load()
    t1 = time.perf_counter()

    encoding = state["tokenizer"].encode(text)
    names = state["input_names"]
    feeds = {}
    if "input_ids" in names:
        feeds["input_ids"] = np.asarray([encoding.ids], dtype=np.int64)
    if "attention_mask" in names:
        feeds["attention_mask"] = np.asarray([encoding.attention_mask], dtype=np.int64)
    if "token_type_ids" in names:
        feeds["token_type_ids"] = np.asarray([encoding.type_ids], dtype=np.int64)
    t2 = time.perf_counter()

    logits = state["session"].run(None, feeds)[0][0]
    t3 = time.perf_counter()

    values = 1.0 / (1.0 + np.exp(-np.asarray(logits, dtype=np.float64)))
    labels: List[str] = state["labels"] or [f"label_{i}" for i in range(len(values))]
    scores = {label: round(float(value), 4) for label, value in zip(labels, values)}
    thresholds = state["thresholds"] or {}
    flags = [label for label, score in scores.items() if score >= float(thresholds.get(label, DEFAULT_THRESHOLD))]
    state["calls"] += 1
    t4 = time.perf_counter()

    return {
        "scores": scores,
        "flags": flags,
        "tokens": len(encoding.ids),
        "cold": not was_loaded,   # 이번 요청에서 모델을 새로 올렸는지
        "ms": {
            "load": 0.0 if was_loaded else round((t1 - t0) * 1000, 2),
            "tokenize": round((t2 - t1) * 1000, 2),
            "model": round((t3 - t2) * 1000, 2),
            "total": round((t4 - t0) * 1000, 2),
        },
    }


def status() -> Dict[str, Any]:
    """모델이 올라가 있는지와 모델 정보. 모델을 올리지는 않아요."""
    folder = model_dir()
    info = _state.get("info") if is_loaded() else _read_json(folder / "export_info.json", {})
    info = info or {}
    return {
        "loaded": is_loaded(),
        "files": (folder / "model.onnx").is_file() and (folder / "tokenizer.json").is_file(),
        "load_ms": _state.get("load_ms"),
        "calls": _state.get("calls", 0),
        "model": {
            "name": info.get("model"),
            "trained": bool(info.get("trained", False)),
            "quantized": bool(info.get("quantized", False)),
            "bytes": _state.get("model_bytes") or info.get("bytes"),
            "max_len": _state.get("max_len") or info.get("max_len") or MAX_LEN,
            "labels": _state.get("labels") or info.get("labels") or [],
        },
    }
