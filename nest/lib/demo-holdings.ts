// 05-4 · 05-5 보유 정렬(시연용). 실제 계좌의 보유 정보가 아니에요(holdings 테이블은 비어 있어요).
// - 피그마 05-4가 '보유' 태그를 붙인 두 종목과 보유수량순 줄(삼성전자 → SK하이닉스)을 그대로 옮겼어요.
//   종목 이름은 섹터 DB(report/data/reference/stocks.csv)에 있는 이름이고, 둥지 종목과 이름으로 맞춰요.
// - 피그마 메모대로 수량·금액 숫자는 보여 주지 않아요(피그마에도 숫자가 없어요).
// - 보유금액순은 피그마에 줄 세운 화면이 없어 보유수량순과 같은 순서예요.
// - 실제 보유 정보를 쓰려면 가입 동의에 넣어야 해요(준법 검토 필요).
// 시험: room.test.mjs

export type SortKey = "cap" | "qty" | "amount";

export const SORT_KEYS: SortKey[] = ["cap", "qty", "amount"];

export const SORT_LABEL: Record<SortKey, string> = {
  cap: "시가총액순",
  qty: "보유수량순",
  amount: "보유금액순",
};

const HELD_ORDER: Record<Exclude<SortKey, "cap">, readonly string[]> = {
  qty: ["삼성전자", "SK하이닉스"],
  amount: ["삼성전자", "SK하이닉스"],
};

export function isDemoHeld(name: string): boolean {
  return HELD_ORDER.qty.includes(name);
}

// 보유 종목을 위로(시연용 순서), 나머지는 받은 순서(시가총액순) 그대로예요.
export function sortByHolding<T extends { name: string }>(
  rows: T[],
  sort: SortKey,
): T[] {
  if (sort === "cap") return rows;
  const order = HELD_ORDER[sort];
  const rank = (r: T) => {
    const i = order.indexOf(r.name);
    return i < 0 ? order.length : i;
  };
  return rows
    .map((r, i) => ({ r, i }))
    .sort((a, b) => rank(a.r) - rank(b.r) || a.i - b.i)
    .map(({ r }) => r);
}
