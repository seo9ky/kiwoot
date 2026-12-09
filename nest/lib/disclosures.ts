// 05-1 종목 시트 '관련 공시'(12/8 석이 요청). DB 함수 stock_disclosures()가 준 줄을 화면 모양으로 바꿔요.
// 공시는 회사가 낸 사실 기록이에요. 신호 · 투표와 서로 읽지 않아요.
// AI 요약(headline · summary)은 report/disclosure_summary.py가 숫자 없이 받아 둔 글이에요. 비어 있으면 아래 항목 이름으로 대신해요.

export type Disclosure = {
  id: number;
  source: "sec" | "dart";
  form: string; // SEC 양식(8-K · 8-K/A), DART는 보고서명
  items: string[];
  filedAt: string;
  url: string;
  headline: string; // AI 제목, 없으면 항목 이름 · 보고서명
  summary: string | null; // AI 요약
};

// SEC Form 8-K 항목 이름(SEC Form 8-K 일반 지침의 항목 목록을 우리말로 옮김. 옮긴 말은 가안).
export const SEC_ITEMS: Record<string, string> = {
  "1.01": "중요 계약 체결",
  "1.02": "중요 계약 해지",
  "1.03": "파산 · 회생 절차",
  "1.04": "광산 안전 관련 통지",
  "1.05": "중요 사이버보안 사고",
  "2.01": "자산 인수 · 처분 완료",
  "2.02": "실적 발표",
  "2.03": "직접 금융 채무 발생",
  "2.04": "채무 조기 상환 사유 발생",
  "2.05": "사업 정리 · 구조조정 비용",
  "2.06": "중요 손상차손",
  "3.01": "상장 유지 기준 미달 · 상장 이전",
  "3.02": "미등록 지분증권 판매",
  "3.03": "증권 보유자 권리 변경",
  "4.01": "회계감사인 변경",
  "4.02": "이전 재무제표 정정 필요",
  "5.01": "지배권 변경",
  "5.02": "이사 · 임원 변경",
  "5.03": "정관 · 회계연도 변경",
  "5.04": "퇴직연금 거래 일시 정지",
  "5.05": "윤리강령 변경 · 면제",
  "5.06": "셸 회사 지위 변경",
  "5.07": "주주총회 표결 결과",
  "5.08": "주주 제안 이사 후보",
  "6.01": "자산유동화증권 정보",
  "6.02": "자산유동화증권 수탁자 변경",
  "6.03": "자산유동화증권 신용보강 변경",
  "6.04": "자산유동화증권 지급 불이행",
  "6.05": "자산유동화증권 공시",
  "7.01": "공정공시(Regulation FD)",
  "8.01": "기타 중요 사항",
  "9.01": "재무제표 · 첨부 서류",
};

// 8-K의 항목 이름들. 9.01(첨부 목록)은 다른 항목이 있으면 빼요(거의 모든 8-K에 붙어서).
export function secItemNames(items: string[]): string[] {
  const main = items.length > 1 ? items.filter((i) => i !== "9.01") : items;
  return main.map((i) => SEC_ITEMS[i] ?? `항목 ${i}`);
}

// 보고서명 앞의 [기재정정] 같은 꼬리표는 그대로 둬요(사실이라서). 띄어쓰기만 하나로.
function oneSpace(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

// "2026.11.17" (서울 날짜)
export function filedDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}.${get("month")}.${get("day")}`;
}

// 머리 아래 작은 줄은 날짜와 양식 두 조각이에요(12/9 석이 요청: 긴 DART 보고서명 때문에 날짜가 잘려서).
// 날짜를 앞에 두고 늘 다 보이게, 양식은 남은 자리에서 잘려요.
// date: "2026.11.17 접수", form: "8-K · Item 2.02, 9.01" / "주요사항보고서(자기주식취득결정)"
export function disclosureMeta(d: Disclosure): { date: string; form: string } {
  const date = filedDate(d.filedAt);
  const form =
    d.source === "sec"
      ? [d.form, d.items.length ? `Item ${d.items.join(", ")}` : ""]
          .filter(Boolean)
          .join(" · ")
      : d.form;
  return { date: date ? `${date} 접수` : "", form };
}

type Raw = {
  id: number | string;
  source: string;
  title: string | null;
  items: string[] | null;
  filed_at: string;
  url: string;
  headline: string | null;
  summary: string | null;
};

export function toDisclosures(data: unknown): Disclosure[] {
  if (!Array.isArray(data)) return [];
  const out: Disclosure[] = [];
  for (const r of data as Raw[]) {
    if (!r || (r.source !== "sec" && r.source !== "dart")) continue;
    if (typeof r.url !== "string" || !r.url.startsWith("https://")) continue;
    const items = Array.isArray(r.items) ? r.items.filter(Boolean) : [];
    const title = oneSpace(r.title ?? "");
    // SEC 제목은 "8-K Item 2.02, 9.01" 모양이라 양식만 떼어 써요.
    const form = r.source === "sec" ? (title.split(" Item ")[0] || "8-K") : title;
    const fallback =
      r.source === "sec" ? secItemNames(items).join(" · ") || form : title;
    out.push({
      id: Number(r.id),
      source: r.source,
      form,
      items,
      filedAt: r.filed_at,
      url: r.url,
      headline: oneSpace(r.headline ?? "") || fallback,
      summary: r.summary ? oneSpace(r.summary) : null,
    });
  }
  return out;
}
