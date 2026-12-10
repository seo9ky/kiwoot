"use client";

import { useEffect, useState } from "react";
import { INDEX_STEP_MS, indexBase, indexTick, type IndexTick as Tick } from "@/lib/demo-index";

// 지수 칸의 값 · 등락률(12/10 동동 요청, 석이 확인 필요). 지어낸 값이에요(lib/demo-index.ts).
// 처음에는 적어 둔 기준 값 · 0.00%로 그리고(서버가 그린 것과 같게), 그 뒤 3초마다 바꿔요. 오르면 분홍, 내리면 파랑, 그대로면 회색.
const COLOR = { 1: "#e22d72", 0: "#666", [-1]: "#1c4fde" } as const;

function useIndexTick(name: string, baseText: string): Tick {
  const [tick, setTick] = useState<Tick>({ value: baseText, rate: "0.00%", dir: 0 });
  useEffect(() => {
    const base = indexBase(baseText);
    const read = () => setTick(indexTick(name, base, Date.now()));
    const first = setTimeout(read, 0);
    const t = setInterval(read, INDEX_STEP_MS);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [name, baseText]);
  return tick;
}

export function IndexNumbers({
  name,
  value,
  valueClass,
  rateClass,
}: {
  name: string;
  value: string;
  valueClass: string;
  rateClass: string;
}) {
  const tick = useIndexTick(name, value);
  return (
    <>
      <span className={`${valueClass} tabular-nums`}>{tick.value}</span>
      <span className={`${rateClass} tabular-nums`} style={{ color: COLOR[tick.dir] }}>
        {tick.rate}
      </span>
    </>
  );
}
