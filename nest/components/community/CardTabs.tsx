"use client";

import { useRef, useState, type ReactNode } from "react";
import { DEMO_ALRIMI } from "@/lib/demo-community";
import { CardActions } from "./CardActions";
import { Img } from "./Img";

// 04 키웃키웃 카드의 '폴더 탭' 머리와 몸통(피그마 04). 앞쪽 흰 탭이 지금 보는 카드예요.
// 12/9 동동 요청(석이 확인 필요): 뒤쪽 '키움증권 알리미' 탭을 누르면 영웅문S#에 원래 있던 알리미 카드
// (공시 알림 한 장씩, 아래 점 세 개)로 바뀌고, 키웃키웃 탭을 누르면 돌아와요. 그 전에는 알리미 탭이 모양만 있었어요.
// 알리미 카드의 글은 시연용이에요(lib/demo-community.ts의 DEMO_ALRIMI). 실제 공시 연동은 석이가 main에서 가져올 예정이라
// 여기서는 화면만 만들어요. 탭은 화면을 보는 동안만 기억하고, 둥지 스토리 줄은 가려 두기만 해서 그대로 살아 있어요.

const DEMO_TAG = "shrink-0 rounded-[6px] bg-[#eeeef2] px-[5px] py-px text-[11px] font-medium leading-[15px] tracking-[-0.22px] text-[#666]";

export function CardTabs({ children }: { children: ReactNode }) {
  const [alrimi, setAlrimi] = useState(false);
  return (
    <section aria-label={alrimi ? "키움증권 알리미" : "키웃키웃 둥지"} className="flex w-full shrink-0 flex-col items-start">
      <div className="relative h-[50px] w-full shrink-0">
        {alrimi ? (
          <>
            {/* 뒤로 간 키웃키웃 탭 */}
            <button
              type="button"
              onClick={() => setAlrimi(false)}
              aria-label="키웃키웃 둥지 보기"
              className="absolute top-[8px] left-0 flex h-[42px] w-[140px] items-center justify-start overflow-clip rounded-t-[18px] bg-[#e6e1f6] pl-[22px] active:opacity-80"
            >
              <Img src="/figma/04/kiwoot-logo.svg" width={74} height={18} className="block h-[18.398px] w-[73.541px] opacity-55 grayscale" />
            </button>
            <h2 className="absolute top-0 left-[112px] flex h-[50px] max-w-[calc(100%-198px)] items-center gap-[6px] overflow-clip rounded-t-[20px] bg-white pt-[8px] pr-[16px] pl-[16px] max-[405px]:pr-[10px] max-[405px]:pl-[12px]">
              <Img src="/figma/04/icon-alrimi.svg" width={22} height={22} className="block size-[22px] shrink-0 max-[405px]:hidden" />
              <span className="min-w-0 truncate text-[15px] font-bold leading-[1.2] text-[#222] max-[405px]:text-[14px]">키움증권 알리미</span>
            </h2>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setAlrimi(true)}
              aria-label="키움증권 알리미 보기"
              className="absolute left-[124px] top-[8px] flex h-[42px] max-w-[calc(100%-210px)] items-center gap-[6px] overflow-clip rounded-t-[18px] bg-[#e6e1f6] pl-[44px] pr-[14px] active:opacity-80 max-[405px]:max-w-[calc(100%-204px)] max-[405px]:pl-[40px] max-[405px]:pr-[10px]"
            >
              <Img src="/figma/04/icon-alrimi.svg" width={22} height={22} className="block size-[22px] shrink-0 max-[405px]:hidden" />
              <span className="min-w-0 truncate text-[15px] font-medium leading-[1.2] text-[#8a86a3] max-[405px]:text-[14px]">키움증권 알리미</span>
            </button>
            {/* 앞 탭과 몸통을 잇는 오목한 모서리 */}
            <Img src="/figma/04/tab-curve.svg" width={16} height={16} className="absolute left-[148px] top-[34px] block size-[16px]" />
            <h2 className="absolute left-0 top-0 flex h-[50px] w-[148px] items-center justify-center overflow-clip rounded-tl-[24px] rounded-tr-[20px] bg-white pt-[8px]">
              <Img src="/figma/04/kiwoot-logo.svg" alt="키웃키웃" width={74} height={18} className="block h-[18.398px] w-[73.541px]" />
            </h2>
          </>
        )}
        {/* 오른쪽 두 버튼(내 프로필 | 둥지 전체, 12/8 A안). 피그마 목록 아이콘 자리(오른쪽에서 10px)를 오른쪽 기준으로 잡아 좁은 폰에서도 보여요. */}
        <CardActions />
      </div>
      <div
        className={`flex w-full shrink-0 flex-col items-start gap-[6px] overflow-clip rounded-b-[24px] rounded-tr-[24px] bg-white pb-[18px] pl-[12px] pt-[10px] ${alrimi ? "hidden" : ""}`}
      >
        {children}
      </div>
      {alrimi && <AlrimiBody />}
    </section>
  );
}

// 알리미 카드 몸통: 공시 알림을 한 장씩 보여요. 손가락으로 옆으로 밀거나, 마우스로 잡아 끌거나, 점을 눌러 넘겨요
// (스스로 넘어가지 않아요, 12/9 동동 요청). 높이는 둥지 스토리 줄과 같게 맞췄어요.
function AlrimiBody() {
  const rowRef = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const go = (i: number) => {
    const row = rowRef.current;
    if (row) row.scrollTo({ left: row.clientWidth * i, behavior: "smooth" });
  };
  // 마우스로는 카드를 잡아 좌우로 끌어요(손가락 · 트랙패드는 브라우저의 옆으로 밀기 그대로). 40px 넘게 끌면 한 장 넘어가요.
  const drag = useRef<{ x: number; left: number } | null>(null);
  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    drag.current = { x: e.clientX, left: e.currentTarget.scrollLeft };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.style.scrollSnapType = "none";
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (drag.current) e.currentTarget.scrollLeft = drag.current.left - (e.clientX - drag.current.x);
  };
  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    const row = e.currentTarget;
    const from = Math.round(d.left / row.clientWidth);
    const moved = d.x - e.clientX;
    const to = Math.max(0, Math.min(DEMO_ALRIMI.length - 1, from + (moved > 40 ? 1 : moved < -40 ? -1 : 0)));
    row.scrollTo({ left: row.clientWidth * to, behavior: "smooth" });
    setTimeout(() => (row.style.scrollSnapType = ""), 400);
  };
  return (
    <div className="flex h-[173px] w-full shrink-0 flex-col overflow-clip rounded-b-[24px] rounded-tr-[24px] rounded-tl-[18px] bg-white pt-[22px] pb-[18px]">
      <div
        ref={rowRef}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="flex min-h-0 w-full flex-1 cursor-grab snap-x snap-mandatory overflow-x-auto select-none active:cursor-grabbing overflow-y-clip [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {DEMO_ALRIMI.map((a, i) => (
          <article key={i} aria-label={`알림 ${i + 1} / ${DEMO_ALRIMI.length}`} className="flex w-full shrink-0 snap-start flex-col gap-[8px] px-[24px]">
            <span className="flex items-center gap-[6px]">
              <h3 className="min-w-0 truncate text-[18px] font-bold leading-[1.3] tracking-[-0.36px] text-[#222]">{a.title}</h3>
              <span className={DEMO_TAG}>시연용</span>
            </span>
            <p className="line-clamp-2 text-[15.5px] leading-[1.45] tracking-[-0.31px] text-[#444]">{a.body}</p>
          </article>
        ))}
      </div>
      <div className="flex h-[20px] w-full shrink-0 items-center justify-center gap-[2px]">
        {DEMO_ALRIMI.map((_, i) => (
          <button key={i} type="button" onClick={() => go(i)} aria-label={`알림 ${i + 1}번 보기`} aria-current={at === i} className="flex h-[20px] items-center px-[4px]">
            <span className={`block h-[7px] rounded-full transition-[width,background-color] duration-200 ${at === i ? "w-[24px] bg-[#333]" : "w-[7px] bg-[#b9b9c0]"}`} />
          </button>
        ))}
      </div>
    </div>
  );
}
