"""04 스토리 원 안 그림 시험. Claude를 부르지 않고 가짜 답으로만 해요."""
import asyncio
import json
import unittest
from types import SimpleNamespace

from report.common import Rest
from report.thumbnail import MAX_LEN, SYSTEM, draw_all, pick, read_sectors, sanitize, save, user_message

NS = 'xmlns="http://www.w3.org/2000/svg"'
GOOD = (
    f'<svg {NS} viewBox="0 0 56 56" width="56" height="56">'
    '<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="56" gradientUnits="userSpaceOnUse">'
    '<stop stop-color="#EEF0FF"/><stop offset="1" stop-color="#D9DCFA"/></linearGradient></defs>'
    '<rect width="56" height="56" fill="url(#bg)"/>'
    '<rect x="18" y="18" width="20" height="20" rx="3" fill="#3B3F8F"/>'
    '<path d="M10 28 H18 M38 28 H46" stroke="#6E5CFF" stroke-width="2"/>'
    "</svg>"
)
SECTORS = read_sectors()


class SanitizeTest(unittest.TestCase):
    def test_good_svg_kept_without_size(self):
        svg, why = sanitize(GOOD)
        self.assertEqual(why, "")
        self.assertTrue(svg.startswith("<svg"))
        self.assertIn(NS, svg)
        self.assertNotIn('width="56" height="56">', svg[: svg.index(">") + 1])
        self.assertIn('fill="url(#bg)"', svg)

    def test_no_namespace_is_added(self):
        svg, why = sanitize('<svg viewBox="0 0 56 56"><circle cx="28" cy="28" r="20" fill="#123"/></svg>')
        self.assertEqual(why, "")
        self.assertIn(NS, svg)

    def test_rejects(self):
        bad = {
            "글자": f'<svg {NS} viewBox="0 0 56 56"><text x="1" y="1">AB</text></svg>',
            "스크립트": f'<svg {NS} viewBox="0 0 56 56"><script>1</script></svg>',
            "이미지": f'<svg {NS} viewBox="0 0 56 56"><image href="https://example.com/a.png"/></svg>',
            "use": f'<svg {NS} viewBox="0 0 56 56"><use href="#a"/></svg>',
            "on 속성": f'<svg {NS} viewBox="0 0 56 56" onload="x()"></svg>',
            "style": f'<svg {NS} viewBox="0 0 56 56"><rect style="fill:red" width="1" height="1"/></svg>',
            "바깥 주소": f'<svg {NS} viewBox="0 0 56 56"><rect fill="url(https://e.com/#a)" width="1" height="1"/></svg>',
            "선언": f'<!DOCTYPE svg [<!ENTITY a "b">]><svg {NS} viewBox="0 0 56 56"></svg>',
            "주석": f'<svg {NS} viewBox="0 0 56 56"><!-- hi --></svg>',
            "viewBox": f'<svg {NS} viewBox="0 0 100 100"></svg>',
            "SVG 아님": "<svg",
            "html": f'<div {NS}></div>',
            "foreignObject": f'<svg {NS} viewBox="0 0 56 56"><foreignObject/></svg>',
            "xlink": f'<svg {NS} xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 56 56"><rect xlink:href="#a"/></svg>',
        }
        for name, svg in bad.items():
            with self.subTest(name):
                self.assertIsNone(sanitize(svg)[0])
        self.assertIsNone(sanitize(None)[0])
        self.assertIsNone(sanitize(GOOD[:-6] + "<g/>" * MAX_LEN + "</svg>")[0])


class PromptTest(unittest.TestCase):
    def test_prompt_rules_and_sector_wrapping(self):
        for word in ("글자", "로고", "국기", "얼굴", "viewBox"):
            self.assertIn(word, SYSTEM)
        msg = user_message([SECTORS["N01"]])
        self.assertTrue(msg.startswith("<sectors>") and msg.endswith("</sectors>"))
        self.assertIn(SECTORS["N01"].name, msg)


def fake_client(answers):
    calls = []

    async def create(**kw):
        calls.append(kw)
        stop, text = answers.pop(0)
        return SimpleNamespace(stop_reason=stop, content=[SimpleNamespace(type="text", text=text)])

    return SimpleNamespace(messages=SimpleNamespace(create=create)), calls


class DrawAllTest(unittest.TestCase):
    def test_keeps_only_clean_svgs(self):
        client, calls = fake_client([
            ("end_turn", json.dumps({"svg": GOOD})),
            ("end_turn", json.dumps({"svg": f'<svg {NS} viewBox="0 0 56 56"><text>A</text></svg>'})),
            ("refusal", ""),
            ("end_turn", "not json"),
        ])
        todo = [(i, [SECTORS["N01"]]) for i in (1, 2, 3, 4)]
        out, tally = asyncio.run(draw_all(todo, client, concurrency=1))
        self.assertEqual(list(out), [1])
        self.assertEqual(tally.ok, 1)
        self.assertEqual(tally.refused, 1)
        self.assertEqual(sum(tally.dropped.values()), 2)
        self.assertEqual(calls[0]["output_config"]["format"]["type"], "json_schema")


class DbTest(unittest.TestCase):
    def test_pick_and_save(self):
        sent = []

        def send(method, url, headers, data):
            sent.append((method, url, data))
            if method == "GET":
                return 200, [
                    {"id": 5, "nest_sectors": [{"sector_id": "N02", "sort_no": 1}, {"sector_id": "N01", "sort_no": 0}]},
                    {"id": 6, "nest_sectors": []},
                ]
            return 204, None

        rest = Rest("https://x.supabase.co", "k", send)
        todo = pick(rest, SECTORS, 10, None)
        self.assertEqual([(n, [s.id for s in ss]) for n, ss in todo], [(5, ["N01", "N02"])])
        self.assertIn("thumbnail_svg=is.null", sent[0][1])
        pick(rest, SECTORS, None, [4, 7])
        self.assertIn("id=in.%284%2C7%29", sent[1][1])
        save(rest, {5: "<svg/>"})
        self.assertEqual(sent[2][0], "PATCH")
        self.assertIn("id=eq.5", sent[2][1])


if __name__ == "__main__":
    unittest.main()
