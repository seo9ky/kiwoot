"""공시 유형 고르기(순수 함수). 기획서 04 '공시 수집 범위'가 기준이에요.

- DART: 보고서 이름(report_nm)에 든 낱말로 정해요. 범위 밖(정기보고서·감사보고서, 지분 공시, 펀드·채권)은 None.
- SEC: 8-K의 항목 번호로 정해요. 범위 밖 항목만 있으면 None.
- 유형은 '무슨 종류의 공시인가'만 말해요. 좋은 소식인지 나쁜 소식인지는 정하지 않아요.
낱말 목록은 팀원이 12/4 수집에 쓴 것(DART데이터.py, SEC8K_미국공시데이터.py)을 바탕으로 기획서 범위에 맞춰 채웠어요(가안).
"""
from __future__ import annotations

import re
from typing import List, Optional, Tuple

# 유형 이름 → 보고서 이름에 들어 있으면 그 유형인 낱말(공백을 뺀 이름과 비교해요). 위에서부터 봐요.
DART_KINDS: Tuple[Tuple[str, Tuple[str, ...]], ...] = (
    ("투자 결정", (
        "신규시설투자", "시설투자",
        "타법인주식및출자증권취득결정", "타법인주식및출자증권양수결정",
        "유형자산취득결정", "유형자산양수결정", "유형자산처분결정", "유형자산양도결정",
    )),
    ("단일판매·공급계약", ("단일판매", "공급계약")),
    ("영업양수도·생산중단·영업정지", ("영업양수결정", "영업양도결정", "영업양수도", "생산중단", "영업정지")),
    ("유상증자", ("유상증자결정", "유무상증자결정")),
    ("자기주식", ("자기주식취득", "자기주식처분", "자기주식소각")),
    ("조회공시 답변·풍문 해명", ("풍문또는보도에대한해명", "해명공시")),
    ("영업(잠정)실적", ("(잠정)실적", "잠정실적")),
)
# 이 낱말이 있으면 범위 밖이에요(정기보고서·감사보고서, 지분 공시, 펀드·채권).
DART_EXCLUDE: Tuple[str, ...] = (
    "사업보고서", "반기보고서", "분기보고서", "감사보고서",
    "대량보유상황보고서", "특정증권등소유상황", "최대주주등소유주식변동",
    "집합투자증권", "채무증권", "자산유동화", "펀드공시", "채권공시",
)
CORRECTION_WORD = "정정"

# 8-K 항목 번호 → 이름
SEC_ITEMS = {
    "1.01": "주요 계약 체결",
    "1.02": "주요 계약 해지",
    "2.01": "자산 인수·매각 완료",
    "2.02": "실적 및 재무상태",
    "2.05": "사업 철수·구조조정",
    "2.06": "자산 손상차손",
    "7.01": "공정공시",
    "8.01": "기타 주요 경영사항",
}
SEC_FORMS = ("8-K", "8-K/A")
SEC_CORRECTION_FORM = "8-K/A"
_ITEM = re.compile(r"\b\d+\.\d{2}\b")


def squeeze(title: object) -> str:
    """보고서 이름에서 공백을 모두 빼요(DART 이름은 띄어쓰기가 들쭉날쭉해요)."""
    return re.sub(r"\s+", "", str(title or ""))


def dart_kind(report_nm: object) -> Optional[Tuple[str, bool]]:
    """DART 보고서 이름 → (유형, 정정 공시인가).

    Args:
        report_nm: DART 목록의 report_nm(예: '[기재정정]단일판매ㆍ공급계약체결')

    Returns:
        범위 안이면 (유형 이름, 정정 여부), 범위 밖이면 None.
    """
    name = squeeze(report_nm)
    if not name or any(word in name for word in DART_EXCLUDE):
        return None
    correction = CORRECTION_WORD in name
    if "조회공시" in name and "답변" in name:
        return "조회공시 답변·풍문 해명", correction
    for kind, words in DART_KINDS:
        if any(word in name for word in words):
            return kind, correction
    return None


def sec_items(items: object) -> List[str]:
    """8-K의 items 칸('7.01,9.01')에서 범위 안 항목 번호만, 작은 것부터."""
    return sorted(set(_ITEM.findall(str(items or ""))) & set(SEC_ITEMS))


def sec_kind(form: object, items: object) -> Optional[Tuple[str, bool]]:
    """SEC 제출 서류 → (유형, 정정 공시인가).

    Args:
        form: 서류 종류('8-K', '8-K/A'만 봐요)
        items: 항목 번호 글(예: '2.02,9.01')

    Returns:
        8-K이고 범위 안 항목이 있으면 (항목 이름을 ' | '로 이은 유형, 8-K/A인가), 아니면 None.
    """
    form = str(form or "").strip().upper()
    if form not in SEC_FORMS:
        return None
    matched = sec_items(items)
    if not matched:
        return None
    return " | ".join(SEC_ITEMS[i] for i in matched), form == SEC_CORRECTION_FORM
