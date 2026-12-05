"""measure.py의 시험: 토큰 파일 읽기, 결과 파일 쓰기, 토큰이 화면과 파일에 찍히지 않는지.

장난감 모델과 가짜 토크나이저로 판정 함수를 이 프로세스 안에 띄워서 measure.py를 진짜로 돌려요.
돌리는 법 (moderation/serve 폴더에서): python3 -m unittest discover -s tests
"""
from __future__ import annotations

import contextlib
import io
import json
import os
import sys
import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent))

import toy_model  # noqa: E402

import app as keeper_app  # noqa: E402  (app.py는 읽을 때 tokenizers를 부르지 않아요)
import keeper_runtime  # noqa: E402
import measure  # noqa: E402

GOOD = "m" * 24   # 시험용 토큰(진짜 값이 아니에요)
_SAVED = {}


def setUpModule():
    # 다른 시험 파일이 tokenizers 자리를 되돌려 놓았을 수 있어서, 여기서 다시 가짜를 끼워요
    _SAVED["tokenizers"] = sys.modules.get("tokenizers")
    sys.modules["tokenizers"] = toy_model.fake_tokenizers_module()


def tearDownModule():
    if _SAVED.get("tokenizers") is None:
        sys.modules.pop("tokenizers", None)
    else:
        sys.modules["tokenizers"] = _SAVED["tokenizers"]


class MeasureTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from werkzeug.serving import WSGIRequestHandler, make_server

        class QuietHandler(WSGIRequestHandler):   # 요청마다 찍히는 줄을 끄기만 해요
            def log_request(self, *args, **kwargs):
                pass

        cls.tmp = tempfile.TemporaryDirectory()
        cls.folder = Path(cls.tmp.name)
        model_dir = toy_model.write_toy_model_dir(cls.folder / "model")
        cls.env = mock.patch.dict(os.environ, {"KEEPER_MODEL_DIR": str(model_dir), "KEEPER_ENDPOINT_TOKEN": GOOD})
        cls.env.start()
        keeper_runtime.unload()
        cls.server = make_server("127.0.0.1", 0, keeper_app.app, threaded=True, request_handler=QuietHandler)
        cls.url = f"http://127.0.0.1:{cls.server.server_port}"
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.thread.join(timeout=5)
        cls.env.stop()
        keeper_runtime.unload()
        cls.tmp.cleanup()

    def run_measure(self, *extra):
        printed = io.StringIO()
        with mock.patch.object(sys, "argv", ["measure.py", self.url, "--n", "3", *extra]), contextlib.redirect_stdout(printed):
            code = measure.main()
        return code, printed.getvalue()

    def test_token_file_and_json_out(self):
        token_file = self.folder / "token"
        token_file.write_text(GOOD + "\n", encoding="utf-8")
        json_out = self.folder / "summary.json"
        code, printed = self.run_measure("--token-file", str(token_file), "--json-out", str(json_out))
        self.assertEqual(code, 0, printed)
        written = json_out.read_text(encoding="utf-8")
        summary = json.loads(written)
        self.assertEqual(summary["n"], 3)
        self.assertIn("server_total_p95_ms", summary)
        self.assertNotIn(GOOD, printed)
        self.assertNotIn(GOOD, written)

    def test_token_file_comes_before_env(self):
        wrong = "x" * 24
        token_file = self.folder / "wrong"
        token_file.write_text(wrong, encoding="utf-8")
        code, printed = self.run_measure("--token-file", str(token_file))
        self.assertEqual(code, 1)   # 환경 변수의 맞는 토큰이 아니라 파일의 틀린 토큰을 썼다는 뜻
        self.assertNotIn(wrong, printed)

    def test_no_token(self):
        with mock.patch.dict(os.environ, {"KEEPER_ENDPOINT_TOKEN": ""}):
            code, printed = self.run_measure()
        self.assertEqual(code, 2)
        self.assertIn("토큰이 없어요", printed)

    def test_env_token_still_works(self):
        code, printed = self.run_measure()
        self.assertEqual(code, 0, printed)
        self.assertNotIn(GOOD, printed)


if __name__ == "__main__":
    unittest.main()
