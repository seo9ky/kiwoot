"use client";

import { useEffect, useRef, useState, type ReactNode, type TouchEvent } from "react";

// 프로필 목록 쪽 나누기(12/11 석이 요청, 피그마에 없음 · 모양은 가안).
// 키무새 프로필의 게시물 · 내 프로필의 최근활동 · 스크랩 목록이 끝없이 아래로 길어져서,
// 한 쪽에 perPage개만 보이고 아래 쪽 번호(‹ 1 2 3 ›)를 누르거나 목록을 좌우로 밀어 쪽을 넘겨요.
// - items는 <li> 줄들이에요. 이 부품이 <ul>로 감싸요(줄 모양은 부르는 쪽 그대로).
// - 한 쪽뿐이면 번호 줄을 그리지 않아요.
// - resetKey가 바뀌면(필터 · 탭을 바꿈) 첫 쪽으로 돌아가요.
// - 쪽 번호는 한 번에 다섯 개까지, 지금 쪽이 가운데 오게 보여요.
const SWIPE_MIN = 50; // 이만큼(px) 넘게 옆으로 밀어야 쪽을 넘겨요
const WINDOW = 5;

export function Pager({
  items,
  perPage = 10,
  label,
  listClassName,
  resetKey,
}: {
  items: ReactNode[];
  perPage?: number;
  label: string;
  listClassName?: string;
  resetKey?: string;
}) {
  const pages = Math.max(1, Math.ceil(items.length / perPage));
  const [page, setPage] = useState(0);
  const [dir, setDir] = useState<"next" | "prev" | null>(null);
  const [lastKey, setLastKey] = useState(resetKey);
  const start = useRef<{ x: number; y: number } | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  // 필터를 바꾸면 첫 쪽으로(렌더 중에 고쳐 깜빡임 없이).
  if (lastKey !== resetKey) {
    setLastKey(resetKey);
    setPage(0);
    setDir(null);
  }
  const now = Math.min(page, pages - 1);

  // 쪽을 넘긴 뒤 목록 첫 줄이 화면 밖이면 목록 위로 올려요.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    const el = top.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [now]);

  const go = (to: number) => {
    const next = Math.max(0, Math.min(pages - 1, to));
    if (next === now) return;
    setDir(next > now ? "next" : "prev");
    moved.current = true;
    setPage(next);
  };

  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    start.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e: TouchEvent) => {
    const s = start.current;
    start.current = null;
    if (!s || pages < 2) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - s.x;
    const dy = t.clientY - s.y;
    // 세로로 내리는 손짓은 넘기지 않아요(옆으로 확실히 민 때만).
    if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    go(dx < 0 ? now + 1 : now - 1);
  };

  const first = Math.max(0, Math.min(now - Math.floor(WINDOW / 2), pages - WINDOW));
  const nums = Array.from({ length: Math.min(WINDOW, pages) }, (_, i) => first + i);

  return (
    <div ref={top} className="scroll-mt-[72px]">
      <ul
        key={now}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        className={`touch-pan-y ${listClassName ?? ""} ${
          dir === "next" ? "animate-[pager-from-right_220ms_ease-out]" : dir === "prev" ? "animate-[pager-from-left_220ms_ease-out]" : ""
        }`}
      >
        {items.slice(now * perPage, now * perPage + perPage)}
      </ul>
      {pages > 1 && (
        <nav aria-label={`${label} 쪽 번호`} className="flex items-center justify-center gap-[4px] py-[16px]">
          <Arrow side="prev" disabled={now === 0} onClick={() => go(now - 1)} />
          {nums.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => go(n)}
              aria-label={`${n + 1}쪽`}
              aria-current={n === now ? "page" : undefined}
              className={`size-[32px] rounded-full text-[14px] leading-none tabular-nums ${
                n === now ? "bg-[#6e5cff] font-bold text-white" : "font-medium text-[#888] active:bg-[#f4f4f6]"
              }`}
            >
              {n + 1}
            </button>
          ))}
          <Arrow side="next" disabled={now === pages - 1} onClick={() => go(now + 1)} />
        </nav>
      )}
    </div>
  );
}

function Arrow({ side, disabled, onClick }: { side: "prev" | "next"; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={side === "prev" ? "앞 쪽" : "다음 쪽"}
      className="flex size-[32px] items-center justify-center rounded-full active:bg-[#f4f4f6] disabled:opacity-30"
    >
      <svg aria-hidden viewBox="0 0 16 16" className="size-[16px]" fill="none" stroke="#666" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d={side === "prev" ? "M10 3.5 5.5 8l4.5 4.5" : "m6 3.5 4.5 4.5L6 12.5"} />
      </svg>
    </button>
  );
}
