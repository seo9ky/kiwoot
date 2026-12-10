// 03 주식 탭 '내계좌'의 보유종목(12/10 석이 요청). 지어낸 계좌예요(루트 CLAUDE.md 3절 8번: 영웅문S# 기존 영역이라
// 화면에 표시는 두지 않고 이 주석과 docs/decisions.md에 남겨요). 키웃키웃의 건수 · 신호와는 이어지지 않아요.
// 05-4 · 05-5 둥지의 보유 정렬(lib/demo-holdings.ts)과 같은 보유 종목(삼성전자 · SK하이닉스)이에요.
// - 종목 id · 이름 · 코드는 섹터 DB 파일(report/data/reference/stocks.csv)의 줄 그대로예요.
// - 수량 · 평균 단가 · 환율은 지어낸 값이에요. 현재가는 국내 종목이면 키움 현재가(DB live_quotes), 못 읽으면 아래 값이에요.
// - 평가금액 · 평가손익은 이 표로 계산해요: 평가금액 = 수량 × 현재가, 평가손익 = 수량 × (현재가 − 평균 단가).
//   해외 종목은 달러로 계산한 뒤 USD_KRW를 곱해 원으로 보여요.
// 이 파일은 import가 없어요(node 시험이 그대로 읽어요). 시험: lib/demo-account.test.mjs

export type Holding = {
  stockId: string;
  name: string;
  code: string;
  market: "kr" | "us";
  qty: number;
  avg: number; // 평균 단가(국내 원, 해외 달러)
  price: number; // 현재가를 못 읽었을 때 쓰는 값(국내 원, 해외 달러)
};

// 지어낸 환율(원/달러)
export const USD_KRW = 1320;

// 12/10 동동 요청: 수량 · 평균 단가를 딱 떨어지지 않는 값으로 바꿨어요(여러 번 나눠 산 계좌처럼 보이게. 여전히 지어낸 값).
export const DEMO_HOLDINGS: readonly Holding[] = [
  { stockId: "K0002", name: "삼성전자", code: "005930", market: "kr", qty: 47, avg: 178437, price: 186900 },
  { stockId: "K0001", name: "SK하이닉스", code: "000660", market: "kr", qty: 7, avg: 1152286, price: 1268000 },
  // 12/10 동동 요청: LG씨엔에스를 더했어요(수량 · 평균 단가는 지어낸 값, 현재가를 못 읽을 때 값은 03 화면의 시연용 값과 같아요).
  // 둥지의 보유 정렬(lib/demo-holdings.ts)에는 넣지 않았어요.
  { stockId: "K0039", name: "LG씨엔에스", code: "064400", market: "kr", qty: 23, avg: 84217, price: 90800 },
  { stockId: "U0001", name: "엔비디아", code: "NVDA", market: "us", qty: 31, avg: 118.47, price: 131.24 },
  // 12/10 동동 요청: 테슬라를 더했어요(수량 · 평균 단가 · 현재가는 지어낸 값).
  { stockId: "U0278", name: "테슬라", code: "TSLA", market: "us", qty: 12, avg: 398.23, price: 421.06 },
  // 12/10 동동 요청: 팔란티어 테크를 더했어요(수량 · 평균 단가 · 현재가는 지어낸 값).
  { stockId: "U0550", name: "팔란티어 테크", code: "PLTR", market: "us", qty: 37, avg: 142.38, price: 156.83 },
];

export type HoldingRow = Holding & {
  now: number; // 쓴 현재가
  value: number; // 평가금액(원)
  pnl: number; // 평가손익(원)
  pnlPct: number; // 수익률(%)
};

/** 보유종목 한 줄을 계산해요. livePrice가 있으면(국내 키움 현재가) 그 값을 써요. */
export function holdingRow(h: Holding, livePrice?: number): HoldingRow {
  const now = livePrice && livePrice > 0 ? livePrice : h.price;
  const fx = h.market === "us" ? USD_KRW : 1;
  const value = Math.round(h.qty * now * fx);
  const pnl = Math.round(h.qty * (now - h.avg) * fx);
  const pnlPct = ((now - h.avg) / h.avg) * 100;
  return { ...h, now, value, pnl, pnlPct };
}

/** 시장(국내 · 해외)의 보유종목 줄과 합계 */
export function holdingsFor(market: "kr" | "us", live: Map<string, number> = new Map()) {
  const rows = DEMO_HOLDINGS.filter((h) => h.market === market).map((h) => holdingRow(h, live.get(h.stockId)));
  return {
    rows,
    value: rows.reduce((s, r) => s + r.value, 0),
    pnl: rows.reduce((s, r) => s + r.pnl, 0),
  };
}

/** 1353000 → '+1,353,000원', -5 → '-5원', 0 → '0원' */
export function wonText(n: number, signed = false): string {
  const body = `${Math.abs(n).toLocaleString("ko-KR")}원`;
  if (!signed || n === 0) return n < 0 ? `-${body}` : body;
  return `${n > 0 ? "+" : "-"}${body}`;
}

/** 달러 글(12/10 동동 요청, 해외 화면의 '달러' 보기): 3937.2 → '$3,937.20', 부호를 붙이면 '+$382.20' · '-$5.00' */
export function usdText(n: number, signed = false): string {
  const body = `$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (body === "$0.00") return body;
  if (!signed) return n < 0 ? `-${body}` : body;
  return `${n > 0 ? "+" : "-"}${body}`;
}

/** 해외 보유종목 한 줄의 달러 평가금액 · 평가손익(환율을 곱하기 전 값) */
export function usdOf(r: HoldingRow): { value: number; pnl: number } {
  return { value: r.qty * r.now, pnl: r.qty * (r.now - r.avg) };
}

/** 4.76 → '+4.76%' */
export function pctText(p: number): string {
  const f = Math.abs(p).toFixed(2);
  if (f === "0.00") return "0.00%";
  return `${p > 0 ? "+" : "-"}${f}%`;
}
