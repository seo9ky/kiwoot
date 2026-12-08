"""공시 유형 고르기 시험. 보고서 이름은 DART에서 흔한 꼴을 본뜬 것이에요(회사 이름 없음)."""
import unittest

from report.disclosure.kinds import dart_kind, sec_items, sec_kind


class DartKindTest(unittest.TestCase):
    def test_in_scope(self):
        cases = {
            "신규시설투자등": "투자 결정",
            "타법인주식및출자증권취득결정": "투자 결정",
            "유형자산양도결정": "투자 결정",
            "단일판매ㆍ공급계약체결": "단일판매·공급계약",
            "단일판매ㆍ공급계약해지": "단일판매·공급계약",
            "영업양도결정": "영업양수도·생산중단·영업정지",
            "생산중단": "영업양수도·생산중단·영업정지",
            "주요사항보고서(유상증자결정)": "유상증자",
            "주요사항보고서(자기주식취득결정)": "자기주식",
            "자기주식처분결과보고서": "자기주식",
            "조회공시요구(풍문또는보도)에대한답변(미확정)": "조회공시 답변·풍문 해명",
            "풍문또는보도에대한해명": "조회공시 답변·풍문 해명",
            "연결재무제표기준영업(잠정)실적(공정공시)": "영업(잠정)실적",
        }
        for name, kind in cases.items():
            self.assertEqual(dart_kind(name), (kind, False), name)

    def test_spaces_and_correction(self):
        self.assertEqual(dart_kind("[기재정정]단일판매ㆍ공급계약체결              "), ("단일판매·공급계약", True))
        self.assertEqual(dart_kind("단일판매 ㆍ 공급계약 체결"), ("단일판매·공급계약", False))

    def test_out_of_scope(self):
        for name in ["사업보고서 (2025.12)", "분기보고서", "감사보고서제출", "주식등의대량보유상황보고서(일반)",
                     "임원ㆍ주요주주특정증권등소유상황보고서", "증권발행실적보고서", "주주총회소집결의", "", None]:
            self.assertIsNone(dart_kind(name), name)

    def test_excluded_word_wins(self):
        self.assertIsNone(dart_kind("투자설명서(채무증권)"))


class SecKindTest(unittest.TestCase):
    def test_items(self):
        self.assertEqual(sec_items("7.01,9.01"), ["7.01"])
        self.assertEqual(sec_items("2.02, 1.01"), ["1.01", "2.02"])
        self.assertEqual(sec_items(None), [])

    def test_kind(self):
        self.assertEqual(sec_kind("8-K", "2.02,9.01"), ("실적 및 재무상태", False))
        self.assertEqual(sec_kind("8-K/A", "1.01,1.02"), ("주요 계약 체결 | 주요 계약 해지", True))

    def test_none(self):
        self.assertIsNone(sec_kind("8-K", "5.02,9.01"))   # 범위 밖 항목만
        self.assertIsNone(sec_kind("10-Q", "2.02"))        # 8-K가 아님
        self.assertIsNone(sec_kind("4", ""))


if __name__ == "__main__":
    unittest.main()
