"use client";

import { useState, type CSSProperties } from "react";
import { flashDir } from "@/lib/live-quotes";

/**
 * 키움 현재가 칸의 깜빡임 이름(12/10 석이 요청, CSS는 app/globals.css의 quote-flash-*).
 * 칸 글(가격 · 등락률)이 바뀐 순간 커졌으면 분홍, 작아졌으면 파랑 테두리를 0.5초 보여요. 처음 그릴 때는 깜빡이지 않아요.
 * 시연용 값에서 처음 받은 현재가로 바뀔 때도 한 번 깜빡여요.
 */
export function useQuoteFlash(text: string): string {
  const [seen, setSeen] = useState({ text, name: "", n: 0 });
  if (seen.text !== text) {
    const dir = flashDir(seen.text, text);
    setSeen({ text, name: dir ? `quote-flash-${dir}-${(seen.n + 1) % 2}` : "", n: seen.n + 1 });
  }
  return seen.name;
}

/** 깜빡이는 칸 하나. text가 칸에 보이는 글이고, className은 칸의 원래 모양이에요. */
export function FlashCell({ text, className = "", style }: { text: string; className?: string; style?: CSSProperties }) {
  const flash = useQuoteFlash(text);
  return (
    <span className={`${className} ${flash}`} style={style}>
      {text}
    </span>
  );
}
