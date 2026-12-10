// 03 '오늘의 시장' · 04 채팅방 목록 · 간편모드의 지수 칸에 보이는 등락률(12/10 동동 요청, 석이 확인 필요).
// 지어낸 값이에요(루트 CLAUDE.md 3절 8번: 영웅문S# 기존 영역이라 화면에 표시는 두지 않고 이 주석과 docs/decisions.md에 남겨요).
// 실제 지수가 아니에요. 적어 둔 기준 값(lib/demo-community.ts의 시연용 값) 둘레에서 시각에 따라 조금씩 오르내리게 만든 수이고,
// 키웃키웃의 건수 · 신호 · 투표와는 이어지지 않아요. 같은 시각이면 어느 화면에서나 같은 값이 나와요.
// 이 파일은 import가 없어요(node 시험이 그대로 읽어요). 시험: lib/demo-index.test.mjs

/** 값이 바뀌는 간격(가안) */
export const INDEX_STEP_MS = 3_000;
/** 등락률이 벗어나지 않는 끝(%) */
export const INDEX_MAX_PCT = 1.45;

export type IndexTick = { value: string; rate: string; dir: -1 | 0 | 1 };

function phase(name: string, salt: number): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  return ((h >>> 0) / 4294967296) * Math.PI * 2;
}

/** '5,518.27' → 5518.27 */
export function indexBase(text: string): number {
  return Number(text.replace(/,/g, ""));
}

/** 그 시각의 지어낸 등락률(%, 소수 둘째 자리). 느린 물결 셋을 더해 불규칙하게 보이게 해요. 이름마다 달라요. */
export function wavePct(name: string, nowMs: number): number {
  const t = Math.floor(nowMs / INDEX_STEP_MS);
  const raw =
    0.8 * Math.sin(t / 23 + phase(name, 1)) +
    0.45 * Math.sin(t / 7 + phase(name, 2)) +
    0.2 * Math.sin(t * 1.3 + phase(name, 3));
  return Math.round(raw * 100) / 100;
}

/** 03 내계좌 보유종목의 지어낸 현재가(12/10 동동 요청): 적어 둔 값 둘레에서 3초마다 조금씩 움직여요. 국내는 100원 단위, 해외는 센트 단위. */
export function wavePrice(stockId: string, base: number, market: "kr" | "us", nowMs: number): number {
  const p = base * (1 + wavePct(stockId, nowMs) / 100);
  return market === "kr" ? Math.round(p / 100) * 100 : Math.round(p * 100) / 100;
}

/** 그 시각의 지수 값 · 등락률 */
export function indexTick(name: string, base: number, nowMs: number): IndexTick {
  const pct = wavePct(name, nowMs);
  const value = (base * (1 + pct / 100)).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const f = Math.abs(pct).toFixed(2);
  if (f === "0.00") return { value, rate: "0.00%", dir: 0 };
  return { value, rate: `${pct > 0 ? "+" : "-"}${f}%`, dir: pct > 0 ? 1 : -1 };
}
