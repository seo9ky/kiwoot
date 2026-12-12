"use client";

import { useLayoutEffect, useRef, useState, type ReactNode, type TouchEvent } from "react";

// 프로필 목록 쪽 나누기(12/11 석이 요청, 피그마에 없음 · 모양은 가안).
// 키무새 프로필의 게시물 · 내 프로필의 최근활동 · 스크랩한 토론 글 목록에 써요.
// 프로필 화면은 위아래로 스크롤되지 않는 고정 화면이에요(12/11 석이 요청, components/ScrollLock.tsx).
// 그래서 이 부품은 받은 자리(부모가 남겨 준 높이)를 다 채우고, 그 높이에 들어가는 줄만큼을 한 쪽으로 삼아요.
// - 줄 높이가 서로 달라서(제목 두 줄 등) 보이지 않는 목록에 모든 줄을 한 번 그려 높이를 재고, 앞에서부터 담아 쪽을 나눠요.
//   화면 크기가 바뀌면 다시 재요. 재기 전(첫 그림)에는 쪽 없이 앞 줄들만 보이고 넘치는 줄은 잘려요.
// - 아래 쪽 번호(‹ 1 2 3 ›)를 누르거나 목록을 좌우로 밀어 쪽을 넘겨요. 세로로 내리는 손짓은 쪽을 넘기지 않아요.
// - 한 쪽뿐이면 번호 줄을 그리지 않아요. resetKey가 바뀌면(필터를 바꿈) 첫 쪽으로 돌아가요.
// - items는 <li> 줄들이에요. 이 부품이 <ul>로 감싸요(줄 모양은 부르는 쪽 그대로).
const SWIPE_MIN = 50; // 이만큼(px) 넘게 옆으로 밀어야 쪽을 넘겨요
const WINDOW = 5; // 쪽 번호를 한 번에 몇 개까지 보일지

export function Pager({
  items,
  label,
  listClassName,
  resetKey,
}: {
  items: ReactNode[];
  label: string;
  listClassName?: string;
  resetKey?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLUListElement>(null);
  // 쪽마다 [첫 줄, 끝 줄 다음] 번호. 재기 전에는 null.
  const [bounds, setBounds] = useState<[number, number][] | null>(null);
  const [page, setPage] = useState(0);
  const [dir, setDir] = useState<"next" | "prev" | null>(null);
  const [lastKey, setLastKey] = useState(resetKey);
  const start = useRef<{ x: number; y: number } | null>(null);

  if (lastKey !== resetKey) {
    setLastKey(resetKey);
    setPage(0);
    setDir(null);
  }

  // 1. 자리 높이와 줄 높이를 재어 쪽을 나눠요. 줄 수나 화면 크기가 바뀌면 다시.
  useLayoutEffect(() => {
    const area = box.current;
    const list = probe.current;
    if (!area || !list) return;
    const measure = () => {
      const avail = area.clientHeight;
      const pad = parseFloat(getComputedStyle(list).paddingTop) || 0;
      const rows = Array.from(list.children) as HTMLElement[];
      if (avail <= 0 || rows.length === 0) return setBounds([[0, rows.length]]);
      const next: [number, number][] = [];
      let from = 0;
      let used = pad;
      rows.forEach((row, i) => {
        const h = row.getBoundingClientRect().height;
        // 한 줄도 없는 쪽에는 높이가 넘어도 한 줄은 담아요(줄 하나가 자리보다 큰 때).
        if (i > from && used + h > avail) {
          next.push([from, i]);
          from = i;
          used = pad;
        }
        used += h;
      });
      next.push([from, rows.length]);
      setBounds((old) => (old && JSON.stringify(old) === JSON.stringify(next) ? old : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(area);
    ro.observe(list); // 줄 내용이 늦게 바뀌어(제목을 늦게 읽음 등) 높이가 달라져도 다시 재요
    return () => ro.disconnect();
  }, [items.length]);

  const pages = bounds?.length ?? 1;
  // 쪽이 줄어 지금 쪽이 사라지면 마지막 쪽을 보여요(넘길 때는 now에서 셈해요).
  const now = Math.min(page, pages - 1);
  const [from, to] = bounds?.[now] ?? [0, items.length];

  const go = (target: number) => {
    const next = Math.max(0, Math.min(pages - 1, target));
    if (next === now) return;
    setDir(next > now ? "next" : "prev");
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
    if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    go(dx < 0 ? now + 1 : now - 1);
  };

  const first = Math.max(0, Math.min(now - Math.floor(WINDOW / 2), pages - WINDOW));
  const nums = Array.from({ length: Math.min(WINDOW, pages) }, (_, i) => first + i);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={box} className="relative min-h-0 flex-1 overflow-hidden" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {/* 높이를 재는 목록: 모든 줄을 같은 폭으로 그리되 보이지도, 읽히지도, 눌리지도 않아요. */}
        <ul ref={probe} aria-hidden inert className={`invisible absolute inset-x-0 top-0 ${listClassName ?? ""}`}>
          {items}
        </ul>
        <ul
          key={now}
          className={`${listClassName ?? ""} ${
            dir === "next" ? "animate-[pager-from-right_220ms_ease-out]" : dir === "prev" ? "animate-[pager-from-left_220ms_ease-out]" : ""
          }`}
        >
          {items.slice(from, to)}
        </ul>
      </div>
      {pages > 1 && (
        <nav aria-label={`${label} 쪽 번호`} className="flex shrink-0 items-center justify-center gap-[4px] pt-[10px] pb-[6px]">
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
