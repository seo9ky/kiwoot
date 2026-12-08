"""검사 도구가 제대로 잡는지 보는 자체 시험이에요.

돌리는 법:  python3 scripts/check_all.py   (또는  python3 -m unittest discover -s scripts/tests)

여기서 쓰는 가짜 키는 실행할 때 글자를 이어 붙여 만들어요. 그래야 이 파일 자체가 비밀값 검사에 걸리지 않아요.
가짜 문장도 뜻 없는 글자예요. 실제 학습·평가 문장을 여기에 옮겨 적지 않아요.
"""
from __future__ import annotations

import contextlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import check_data  # noqa: E402
import check_secrets  # noqa: E402
import check_wording  # noqa: E402


def write(root: Path, name: str, text: str) -> Path:
    path = root / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")
    return path


def row(rid: str, text: str, labels=None, author: str = "m1", source: str = "written", **more) -> str:
    data = {"id": rid, "text": text, "labels": labels or [], "source": source, "author": author}
    data.update(more)
    return json.dumps(data, ensure_ascii=False)


class WordingTest(unittest.TestCase):
    def test_banned_word_in_web_code_is_found(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            write(root, "nest/app/page.tsx", "const title = '내일 주가 " + "예" + "측';\n")
            found = check_wording.find_problems(root)
            self.assertEqual(len(found), 1)
            self.assertIn("nest/app/page.tsx:1", found[0].where)

    def test_ok_mark_docs_and_other_folders_are_skipped(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            word = "추" + "천"
            write(root, "nest/app/a.tsx", f"// {word} 이라는 말은 쓰지 않는다  wording-ok: 규칙 설명\n")
            write(root, "nest/CLAUDE.md", f"{word} 금지\n")
            write(root, "report/notes.py", f"# {word}\n")
            self.assertEqual(check_wording.find_problems(root), [])

    def test_renamed_terms_are_found(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            write(root, "nest/app/chat.tsx", "<p>둥지 " + "내보내기</p>\n<p>등락률" + "순</p>\n")
            self.assertEqual(len(check_wording.find_problems(root)), 2)


class SecretsTest(unittest.TestCase):
    def test_key_shapes_are_found_and_masked(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            fake = "sk-" + "ant-" + "a1B2" * 8
            write(root, "report/run.py", f"client = make('{fake}')\n")
            found = check_secrets.find_problems(root)
            self.assertEqual(len(found), 1)
            self.assertNotIn(fake, found[0].message)

    def test_env_file_is_found_but_example_is_fine(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            write(root, "nest/.env.local", "A=1\n")
            write(root, ".env.example", "ANTHROPIC_API_KEY=\n")
            found = check_secrets.find_problems(root)
            self.assertEqual([p.where for p in found], ["nest/.env.local"])

    def test_db_url_with_password_is_found_placeholder_is_not(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            real = "postgres" + "ql://postgres:" + "Qw3rtyUi0p" + "@db.host:5432/postgres"
            write(root, "docs/a.md", real + "\n")
            write(root, "docs/b.md", "postgres" + "ql://postgres:[YOUR-PASSWORD]@db.host:5432/postgres\n")
            found = check_secrets.find_problems(root)
            self.assertEqual([p.where for p in found], ["docs/a.md:1"])

    def test_plain_code_is_clean(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            write(root, "report/run.py", "import os\napi_key = os.environ['ANTHROPIC_API_KEY']\n")
            self.assertEqual(check_secrets.find_problems(root), [])


class DataTest(unittest.TestCase):
    def errors(self, root: Path):
        problems, _ = check_data.find_problems(root)
        return [p for p in problems if p.level == "error"]

    def test_good_files_pass(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            write(root, "keeper/data/train/m1-001.jsonl",
                  row("tr-m1-0001", "가나다 라마바") + "\n" + row("tr-m1-0002", "사아자 차카타", ["rumor", "incite"], hard=True) + "\n")
            write(root, "keeper/data/eval/m2-001.jsonl", row("ev-m2-0001", "파하 거너더", ["abuse"], author="m2") + "\n")
            self.assertEqual(self.errors(root), [])

    def test_no_data_is_fine(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(self.errors(Path(tmp)), [])

    def test_unknown_label_bad_id_and_broken_json(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            write(root, "keeper/data/train/m1-001.jsonl",
                  row("tr-m1-0001", "가나다", ["spam"]) + "\n" + row("x1", "라마바") + "\n" + "{not json\n")
            self.assertEqual(len(self.errors(root)), 3)

    def test_same_sentence_in_train_and_eval_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            write(root, "keeper/data/train/m1-001.jsonl", row("tr-m1-0001", "가나다 라마바!") + "\n")
            write(root, "keeper/data/eval/m2-001.jsonl", row("ev-m2-0001", "가나다라마바", author="m2") + "\n")
            found = self.errors(root)
            self.assertEqual(len(found), 1)
            self.assertNotIn("가나다", found[0].message)

    def test_same_author_in_train_and_eval_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            write(root, "keeper/data/train/m1-001.jsonl", row("tr-m1-0001", "가나다") + "\n")
            write(root, "keeper/data/eval/m1-001.jsonl", row("ev-m1-0001", "라마바") + "\n")
            self.assertEqual(len(self.errors(root)), 1)

    def test_frozen_eval_must_not_change(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            path = write(root, "keeper/data/eval/m2-001.jsonl", row("ev-m2-0001", "가나다", author="m2") + "\n")
            with contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(check_data.freeze_eval(root), 0)
            self.assertEqual(self.errors(root), [])
            path.write_text(row("ev-m2-0001", "가나다라", author="m2") + "\n", encoding="utf-8")
            self.assertEqual(len(self.errors(root)), 1)

    def test_public_source_needs_origin(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            write(root, "keeper/data/train/m1-001.jsonl", row("tr-m1-0001", "가나다", source="public") + "\n")
            self.assertEqual(len(self.errors(root)), 1)


if __name__ == "__main__":
    unittest.main()


class KeeperTextTest(unittest.TestCase):
    """메모장 글 → jsonl. 문장은 뜻 없는 글자예요."""

    def test_converts_labels_hard_and_public(self):
        import keeper_text
        text = "# 메모\n정상 | 가나다\n정상* | 라마바\nincite,solicit | 사아자\nabuse@KOLD | 차카타\n"
        rows, tally = keeper_text.convert(text, "eval", "seoki", 1)
        self.assertEqual([r["id"] for r in rows], ["ev-seoki-001001", "ev-seoki-001002", "ev-seoki-001003", "ev-seoki-001004"])
        self.assertEqual(rows[2]["labels"], ["incite", "solicit"])
        self.assertTrue(rows[1]["hard"])
        self.assertEqual((rows[3]["source"], rows[0]["source"]), ("public", "written"))
        self.assertEqual((tally["정상"], tally["incite"], tally["hard"]), (2, 1, 1))

    def test_rows_pass_data_check(self):
        import keeper_text
        rows, _ = keeper_text.convert("정상 | 가나다\nrumor | 라마바\n", "eval", "seoki", 1)
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            write(root, "keeper/data/eval/seoki-001.jsonl", "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows))
            problems, _ = check_data.find_problems(root)
            self.assertEqual(problems, [])

    def test_rejects_bad_lines(self):
        import keeper_text
        for bad in ("가나다", "lead | 가나다", "incite | ", "abuse@ | 가나다"):
            with self.assertRaises(keeper_text.TextError):
                keeper_text.convert(bad, "eval", "seoki", 1)
