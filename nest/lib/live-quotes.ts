// 03 · 04 영웅문S# 영역의 현재가 · 등락률(12/10 석이 요청).
// 키움은 석이가 IP를 등록한 컴퓨터에서만 불러요. 그 컴퓨터의 report/kiwoom/quotes.py가 몇 초마다 현재가를 받아
// DB live_quotes(DB 변경 40번)에 넣고, 화면은 live_quotes_krx()로 읽어요(components/community/host-room-data.ts).
// 현재가는 키움 값 그대로(천 단위 쉼표), 등락률은 DB가 KRX 직전 종가(prices_daily) 기준으로 계산한 값이에요(DB 변경 51번, 12/11 석이 요청).
// 키움 등락률은 기준가가 KRX 종가와 달라(NXT 값으로 추정) 쓰지 않아요. 실시간 채널로 받은 현재가만은 DB가 준
// 직전 종가(base)로 같은 식(현재가 ÷ 직전 종가 − 1, 소수 둘째 자리)을 써요(newerQuotes).
// 못 읽은 종목(미국 종목 · 수집기가 꺼져 있음)은 lib/demo-community.ts의 값 그대로예요.
// 이 파일은 import가 없어요(node 시험이 그대로 읽어요).

/** base: DB가 고른 KRX 직전 종가(live_quotes_krx의 base_close). 모르면 없음. */
export type Quote = { price: number; pct: number | null; at: string; base?: number };

/** live_quotes() 줄 → 종목 id마다 값. 모양이 틀린 줄은 빼요. */
export function toQuotes(rows: unknown): Map<string, Quote> {
  const out = new Map<string, Quote>();
  if (!Array.isArray(rows)) return out;
  for (const r of rows as Record<string, unknown>[]) {
    const id = typeof r?.stock_id === "string" ? r.stock_id : null;
    const price = Number(r?.price);
    if (!id || !Number.isFinite(price) || price <= 0) continue;
    const pct = r.change_pct === null || r.change_pct === undefined ? null : Number(r.change_pct);
    const base = r.base_close === null || r.base_close === undefined ? NaN : Number(r.base_close);
    const q: Quote = {
      price,
      pct: pct !== null && Number.isFinite(pct) ? pct : null,
      at: typeof r.quoted_at === "string" ? r.quoted_at : "",
    };
    if (Number.isFinite(base) && base > 0) q.base = base;
    out.set(id, q);
  }
  return out;
}

/** 205500 → '205,500' */
export function priceText(price: number): string {
  return Math.round(price).toLocaleString("ko-KR");
}

/** 2.24 → '+2.24%', -1.1 → '-1.10%', 0 → '0.00%' */
export function rateText(pct: number): string {
  const fixed = Math.abs(pct).toFixed(2);
  if (fixed === "0.00") return "0.00%";
  return `${pct > 0 ? "+" : "-"}${fixed}%`;
}

/**
 * 화면 줄의 price · rate(· up)를 받은 값으로 바꿔요. 값이 없으면 줄 그대로.
 * price 글의 끝이 '원'이면 그대로 붙여요(04 방 · 03 '지금 이 순간'은 '원'이 있고, 실시간조회순위 표는 없어요).
 * 등락률을 못 받았으면 rate는 두고 price만 바꿔요.
 */
export function withQuote<T extends { price: string; rate: string; up?: boolean }>(row: T, q: Quote | undefined): T {
  if (!q) return row;
  const unit = row.price.endsWith("원") ? "원" : "";
  const next = { ...row, price: priceText(q.price) + unit };
  if (q.pct === null) return next;
  const rate = rateText(q.pct);
  return "up" in row ? { ...next, rate, up: rate.startsWith("+") } : { ...next, rate };
}

/** 현재가 ÷ 직전 종가 − 1을 %로, 소수 둘째 자리(0.5는 0에서 먼 쪽, SQL round와 같게). */
export function pctFromBase(price: number, base: number): number {
  const x = (price / base - 1) * 100;
  return (Math.sign(x) * Math.round(Math.abs(x) * 100 + 1e-9)) / 100;
}

/**
 * 10초마다 읽은 값(polled)과 실시간 채널로 받은 값(live)을 합쳐요(12/10 석이 요청).
 * 종목마다 받은 시각(at, ISO 글)이 늦은 쪽을 써요. ids에 없는 종목은 빼요. 한 종목도 없으면 null.
 * 실시간 값의 등락률은 키움 값이라 쓰지 않아요(12/11): 읽은 값에 직전 종가(base)가 있으면 그것으로 다시 맞추고,
 * 직전 종가가 없으면 읽은 값의 등락률(DB도 그때는 키움 값), 읽은 값이 없으면 등락률 없음(화면은 등락률 칸을 그대로 둬요).
 */
export function newerQuotes(
  ids: readonly string[],
  polled: Map<string, Quote> | null,
  live: Map<string, Quote>,
): Map<string, Quote> | null {
  const out = new Map<string, Quote>();
  for (const id of ids) {
    const a = polled?.get(id);
    const b = live.get(id);
    const pick = a && b ? (Date.parse(b.at) >= Date.parse(a.at) ? b : a) : (b ?? a);
    if (!pick) continue;
    if (pick === a) {
      out.set(id, pick);
      continue;
    }
    const pct = a?.base ? pctFromBase(pick.price, a.base) : (a?.pct ?? null);
    out.set(id, { price: pick.price, pct, at: pick.at, ...(a?.base ? { base: a.base } : {}) });
  }
  return out.size > 0 ? out : null;
}

/** 칸 글('205,500원' · '+2.24%') → 수. 수가 없으면 null. */
export function cellNumber(text: string): number | null {
  const m = text.replace(/,/g, "").match(/[+-]?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
}

/**
 * 값이 바뀐 칸을 깜빡일 방향(12/10 석이 요청, 영웅문S#처럼): 커지면 'up'(분홍), 작아지면 'down'(파랑), 그대로거나 모르면 null.
 * 방향은 칸의 앞뒤 값만 견줘요(오르내림을 판단하는 말이 아니에요).
 */
export function flashDir(prev: string, next: string): "up" | "down" | null {
  const a = cellNumber(prev);
  const b = cellNumber(next);
  if (a === null || b === null || a === b) return null;
  return b > a ? "up" : "down";
}
