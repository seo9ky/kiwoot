"""판정 함수의 시험. 장난감 모델과 가짜 토크나이저로 돌려요(진짜 모델이 없어도 됨).

돌리는 법 (moderation/serve 폴더에서. flask, onnxruntime, numpy가 있어야 해요)
    python3 -m unittest discover -s tests

여기서 보는 것: 토큰 확인, 입력 확인, 모델에 값이 제대로 들어가고 점수가 맞게 나오는지,
처음 부를 때와 그 뒤의 표시, 답과 기록에 원문이 들어가지 않는지.
진짜 토크나이저와 진짜 모델, Vercel 배포는 여기서 보지 않아요.
"""
from __future__ import annotations

import math
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent))

import toy_model  # noqa: E402

# tokenizers 자리에 가짜를 끼워요. 시험 파일을 읽을 때 한 번만 해요.
# (시험마다 sys.modules를 되돌리면 numpy와 onnxruntime이 다시 불려 와서 깨져요.)
_REAL_TOKENIZERS = sys.modules.get("tokenizers")
sys.modules["tokenizers"] = toy_model.fake_tokenizers_module()

import app as keeper_app  # noqa: E402
import keeper_runtime  # noqa: E402


def tearDownModule():
    if _REAL_TOKENIZERS is None:
        sys.modules.pop("tokenizers", None)
    else:
        sys.modules["tokenizers"] = _REAL_TOKENIZERS


TEXT = "오늘 장 어떻게 보세요?"
GOOD = "t" * 24  # 시험용 토큰(진짜 값이 아니에요)


def expected_scores(text: str, max_len: int = 64):
    ids = toy_model.char_ids(text, max_len)
    rows = [toy_model.embedding_row(i) for i in ids]
    means = [sum(row[j] for row in rows) / len(rows) for j in range(toy_model.LABELS)]
    return [1.0 / (1.0 + math.exp(-m)) for m in means]


class KeeperAppTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.model_dir = toy_model.write_toy_model_dir(Path(self.tmp.name) / "model")
        patch = mock.patch.dict(os.environ, {"KEEPER_MODEL_DIR": str(self.model_dir), "KEEPER_ENDPOINT_TOKEN": GOOD})
        patch.start()
        self.addCleanup(patch.stop)
        self.addCleanup(self.tmp.cleanup)

        keeper_runtime.unload()
        self.addCleanup(keeper_runtime.unload)
        self.runtime = keeper_runtime
        self.client = keeper_app.app.test_client()
        self.auth = {"Authorization": "Bearer " + GOOD}

    def test_root_is_open_and_says_nothing_sensitive(self):
        answer = self.client.get("/")
        self.assertEqual(answer.status_code, 200)
        self.assertEqual(answer.get_json(), {"service": "kiwoot-keeper", "ok": True})

    def test_wrong_or_missing_token_is_refused(self):
        self.assertEqual(self.client.post("/judge", json={"text": TEXT}).status_code, 401)
        self.assertEqual(self.client.post("/judge", json={"text": TEXT}, headers={"Authorization": "Bearer nope"}).status_code, 401)
        self.assertEqual(self.client.get("/health").status_code, 401)
        self.assertFalse(self.runtime.is_loaded())

    def test_server_without_token_refuses_everything(self):
        with mock.patch.dict(os.environ, {"KEEPER_ENDPOINT_TOKEN": ""}):
            self.assertEqual(self.client.post("/judge", json={"text": TEXT}, headers=self.auth).status_code, 503)

    def test_scores_match_hand_calculation(self):
        answer = self.client.post("/judge", json={"text": TEXT}, headers=self.auth)
        self.assertEqual(answer.status_code, 200)
        body = answer.get_json()
        labels = ["solicit", "rumor", "incite", "abuse"]   # 모델이 내는 순서(labels.json)
        self.assertEqual(sorted(body["scores"]), sorted(labels))
        for label, want in zip(labels, expected_scores(TEXT)):
            self.assertAlmostEqual(body["scores"][label], want, places=3)
        self.assertEqual(body["tokens"], len(TEXT) + 2)
        self.assertEqual(sorted(body["flags"]), sorted(k for k, v in body["scores"].items() if v >= 0.5))
        self.assertEqual(body["model"], {"name": "toy", "trained": False, "quantized": False})

    def test_first_call_is_cold_then_warm(self):
        first = self.client.post("/judge", json={"text": TEXT}, headers=self.auth).get_json()
        second = self.client.post("/judge", json={"text": TEXT}, headers=self.auth).get_json()
        self.assertTrue(first["cold"])
        self.assertGreater(first["ms"]["load"], 0)
        self.assertFalse(second["cold"])
        self.assertEqual(second["ms"]["load"], 0.0)
        self.assertEqual(set(second["ms"]), {"load", "tokenize", "model", "total"})

    def test_long_text_is_cut_to_max_len(self):
        text = "가" * 300
        body = self.client.post("/judge", json={"text": text}, headers=self.auth).get_json()
        self.assertEqual(body["tokens"], 64)

    def test_bad_input(self):
        for payload in ({}, {"text": ""}, {"text": "   "}, {"text": 123}, ["text"]):
            self.assertEqual(self.client.post("/judge", json=payload, headers=self.auth).status_code, 400, payload)
        self.assertEqual(self.client.post("/judge", data="not json", headers=self.auth).status_code, 400)
        too_long = "가" * (self.runtime.MAX_CHARS + 1)
        self.assertEqual(self.client.post("/judge", json={"text": too_long}, headers=self.auth).status_code, 400)

    def test_answer_does_not_echo_the_text(self):
        answer = self.client.post("/judge", json={"text": TEXT}, headers=self.auth)
        self.assertNotIn(TEXT, answer.get_data(as_text=True))

    def test_warm_and_health(self):
        before = self.client.get("/health", headers=self.auth).get_json()
        self.assertFalse(before["loaded"])
        self.assertTrue(before["files"])
        warmed = self.client.post("/warm", headers=self.auth).get_json()
        self.assertTrue(warmed["cold"])
        self.assertTrue(warmed["loaded"])
        again = self.client.post("/warm", headers=self.auth).get_json()
        self.assertFalse(again["cold"])
        after = self.client.get("/health", headers=self.auth).get_json()
        self.assertTrue(after["loaded"])
        self.assertEqual(after["model"]["labels"], ["solicit", "rumor", "incite", "abuse"])

    def test_missing_model_gives_clear_error(self):
        (self.model_dir / "model.onnx").unlink()
        answer = self.client.post("/judge", json={"text": TEXT}, headers=self.auth)
        self.assertEqual(answer.status_code, 503)
        self.assertEqual(answer.get_json()["error"], "model_not_ready")


if __name__ == "__main__":
    unittest.main()
