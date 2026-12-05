"""시험용 장난감 모델과 가짜 토크나이저.

진짜 모델 없이 판정 함수의 길(입력 넣기 → 모델 돌리기 → 점수 만들기)을 시험하려고 만든 것이에요.
- 장난감 모델: 입력과 출력의 이름·모양이 진짜와 같아요(input_ids, attention_mask, token_type_ids → logits 4칸).
  계산은 '글자 번호마다 정해 둔 숫자 4개의 평균'이라, 시험에서 손으로 같은 값을 계산해 견줄 수 있어요.
- onnx 패키지 없이 ONNX 파일을 직접 써요(프로토버프의 가장 단순한 쓰기만 구현).
- 가짜 토크나이저: 글자 하나를 번호 하나로 바꿔요. tokenizers 패키지 자리에 끼워 써요.
"""
from __future__ import annotations

import struct
import types
from pathlib import Path
from typing import List

VOCAB = 100
LABELS = 4
FLOAT, INT64 = 1, 7  # ONNX의 자료형 번호


# ── 프로토버프 쓰기 (필요한 만큼만) ──
def _varint(value: int) -> bytes:
    out = bytearray()
    while True:
        byte = value & 0x7F
        value >>= 7
        if value:
            out.append(byte | 0x80)
        else:
            out.append(byte)
            return bytes(out)


def _int(field: int, value: int) -> bytes:
    return _varint(field << 3) + _varint(value)


def _bytes(field: int, data: bytes) -> bytes:
    return _varint((field << 3) | 2) + _varint(len(data)) + data


def _str(field: int, text: str) -> bytes:
    return _bytes(field, text.encode("utf-8"))


# ── ONNX 조각 ──
def _tensor(name: str, dims: List[int], data_type: int, raw: bytes) -> bytes:
    return b"".join(_int(1, d) for d in dims) + _int(2, data_type) + _str(8, name) + _bytes(9, raw)


def _value_info(name: str, elem_type: int, dims: List[object]) -> bytes:
    shape = b"".join(_bytes(1, _str(2, d) if isinstance(d, str) else _int(1, d)) for d in dims)
    tensor_type = _int(1, elem_type) + _bytes(2, shape)
    return _str(1, name) + _bytes(2, _bytes(1, tensor_type))


def _attr_int(name: str, value: int) -> bytes:
    return _str(1, name) + _int(3, value) + _int(20, 2)          # type INT


def _attr_ints(name: str, values: List[int]) -> bytes:
    return _str(1, name) + b"".join(_int(8, v) for v in values) + _int(20, 7)  # type INTS


def _node(op: str, inputs: List[str], outputs: List[str], attrs: List[bytes] = ()) -> bytes:
    return (
        b"".join(_str(1, i) for i in inputs)
        + b"".join(_str(2, o) for o in outputs)
        + _str(4, op)
        + b"".join(_bytes(5, a) for a in attrs)
    )


def embedding_row(token_id: int) -> List[float]:
    """글자 번호마다 정해 둔 숫자 4개. 시험에서 같은 식으로 기대값을 계산해요."""
    return [(((token_id * 7 + j * 3) % 11) - 5) / 5.0 for j in range(LABELS)]


def build_toy_model() -> bytes:
    table = b"".join(struct.pack("<4f", *embedding_row(i)) for i in range(VOCAB))
    initializers = [
        _tensor("E", [VOCAB, LABELS], FLOAT, table),
        _tensor("zero", [], FLOAT, struct.pack("<f", 0.0)),
    ]
    nodes = [
        _node("Gather", ["E", "input_ids"], ["emb"]),
        _node("ReduceMean", ["emb"], ["pooled"], [_attr_ints("axes", [1]), _attr_int("keepdims", 0)]),
        # 아래 네 줄은 attention_mask와 token_type_ids도 '쓰이는 입력'으로 만들려는 것이에요(결과에는 0을 더해요)
        _node("Add", ["attention_mask", "token_type_ids"], ["m"]),
        _node("Cast", ["m"], ["mf"], [_attr_int("to", FLOAT)]),
        _node("ReduceMean", ["mf"], ["mm"], [_attr_ints("axes", [1]), _attr_int("keepdims", 1)]),
        _node("Mul", ["mm", "zero"], ["z"]),
        _node("Add", ["pooled", "z"], ["logits"]),
    ]
    graph = (
        b"".join(_bytes(1, n) for n in nodes)
        + _str(2, "toy_keeper")
        + b"".join(_bytes(5, t) for t in initializers)
        + b"".join(_bytes(11, _value_info(n, INT64, ["batch", "tokens"])) for n in ("input_ids", "attention_mask", "token_type_ids"))
        + _bytes(12, _value_info("logits", FLOAT, ["batch", LABELS]))
    )
    opset = _str(1, "") + _int(2, 13)
    return _int(1, 8) + _str(2, "kiwoot-toy") + _bytes(7, graph) + _bytes(8, opset)


def write_toy_model_dir(folder: Path, labels=("solicit", "rumor", "incite", "abuse"), max_len: int = 64) -> Path:
    """장난감 모델 폴더를 만들어요(model.onnx, tokenizer.json, labels.json, export_info.json)."""
    import json

    folder.mkdir(parents=True, exist_ok=True)
    (folder / "model.onnx").write_bytes(build_toy_model())
    (folder / "tokenizer.json").write_text(json.dumps({"toy": True}), encoding="utf-8")
    (folder / "labels.json").write_text(json.dumps(list(labels)), encoding="utf-8")
    (folder / "export_info.json").write_text(
        json.dumps({"model": "toy", "trained": False, "quantized": False, "max_len": max_len, "labels": list(labels)}),
        encoding="utf-8",
    )
    return folder


# ── 가짜 토크나이저 ──
CLS, SEP = 0, 1


def char_ids(text: str, max_len: int = 64) -> List[int]:
    body = [(ord(ch) % (VOCAB - 2)) + 2 for ch in text][: max(0, max_len - 2)]
    return [CLS] + body + [SEP]


class _Encoding:
    def __init__(self, ids: List[int]):
        self.ids = ids
        self.attention_mask = [1] * len(ids)
        self.type_ids = [0] * len(ids)


class FakeTokenizer:
    def __init__(self):
        self.max_len = 64

    @classmethod
    def from_file(cls, path: str) -> "FakeTokenizer":
        return cls()

    def enable_truncation(self, max_length: int) -> None:
        self.max_len = max_length

    def no_padding(self) -> None:
        pass

    def encode(self, text: str) -> _Encoding:
        return _Encoding(char_ids(text, self.max_len))


def fake_tokenizers_module() -> types.ModuleType:
    """tokenizers 패키지 자리에 끼울 가짜 모듈."""
    module = types.ModuleType("tokenizers")
    module.Tokenizer = FakeTokenizer
    return module
