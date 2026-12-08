"""임베딩 시험. 모델을 올리지 않고 가짜 인코더로만 해요."""
import unittest

from report.embed import DIM, EMBED_MODEL, MAX_CHARS, embed_rows, embed_text, text_hash, todo, vector_literal


class FakeEncoder:
    def __init__(self, dim=DIM):
        self.dim, self.calls = dim, []

    def encode(self, texts):
        self.calls.append(list(texts))
        return [[0.5] * self.dim for _ in texts]


class EmbedTest(unittest.TestCase):
    def test_text_is_title_and_korean_head(self):
        row = {"id": 1, "title": "시험 제목", "korean_text": "가" * 5000, "original_text": "test"}
        text = embed_text(row)
        self.assertTrue(text.startswith("시험 제목\n가"))
        self.assertEqual(len(text), len("시험 제목\n") + MAX_CHARS)
        self.assertEqual(embed_text({"id": 2, "title": None, "korean_text": None, "original_text": " 원문 "}), "원문")

    def test_todo_skips_same_hash_and_empty(self):
        rows = [{"id": 2, "title": "나", "korean_text": "글"}, {"id": 1, "title": "가", "korean_text": "글"},
                {"id": 3, "title": "", "korean_text": ""}]
        have = {1: text_hash(EMBED_MODEL, "가\n글"), 2: "예전 지문"}
        self.assertEqual([r["id"] for r, _, _ in todo(rows, have)], [2])

    def test_rows_and_vector_shape(self):
        enc = FakeEncoder()
        items = todo([{"id": i, "title": "제목", "korean_text": f"글 {i}"} for i in range(1, 4)], {})
        out = embed_rows(items, enc, batch=2)
        self.assertEqual([len(c) for c in enc.calls], [2, 1])
        self.assertEqual([r["statement_id"] for r in out], [1, 2, 3])
        self.assertEqual(out[0]["model"], EMBED_MODEL)
        self.assertTrue(out[0]["embedding"].startswith("[0.500000,") and out[0]["embedding"].endswith("]"))
        self.assertEqual(vector_literal([1, -0.25]), "[1.000000,-0.250000]")

    def test_wrong_dimension_stops(self):
        with self.assertRaises(RuntimeError):
            embed_rows(todo([{"id": 1, "title": "제목", "korean_text": "글"}], {}), FakeEncoder(dim=8))


if __name__ == "__main__":
    unittest.main()
