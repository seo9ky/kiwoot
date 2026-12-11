"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AlrimiPostScreen } from "./AlrimiPost";
import { DEMO_ALRIMI } from "@/lib/demo-community";
import { CardActions } from "./CardActions";
import { Img } from "./Img";

// 04 키웃키웃 카드의 '폴더 탭' 머리와 몸통(피그마 04). 앞쪽 흰 탭이 지금 보는 카드예요.
// 12/9 동동 요청(석이 확인 필요): 뒤쪽 '키움증권 알리미' 탭을 누르면 영웅문S#에 원래 있던 알리미 카드
// (공시 알림 한 장씩, 아래 점 세 개)로 바뀌고, 키웃키웃 탭을 누르면 돌아와요. 그 전에는 알리미 탭이 모양만 있었어요.
// 알리미 카드의 글은 키웃키웃 · 키무새 · 둥지 소개예요(12/11 석이 요청, lib/demo-community.ts의 DEMO_ALRIMI).
// 카드를 누르면 영웅문S# 알리미 게시물 모양의 화면이 04 위에 열려요(components/community/AlrimiPost.tsx). 탭은 화면을 보는 동안만 기억하고, 둥지 스토리 줄은 가려 두기만 해서 그대로 살아 있어요.


export function CardTabs({ children }: { children: ReactNode }) {
  const [alrimi, setAlrimi] = useState(false);
  // 04에 들어올 때마다 키웃키웃 카드가 앞에 와요(12/11 석이 요청). 이 앱은 다른 화면으로 가도 04를 지우지 않고
  // 숨겨만 둬서(next.config.ts의 cacheComponents, React의 Activity) 알리미 탭을 누른 채 다녀오면 알리미가 그대로 보였어요.
  // 화면이 숨겨질 때(정리)와 브라우저가 화면을 통째로 되살릴 때(뒤로 가기 캐시) 키웃키웃으로 돌려요. 04를 보는 동안
  // 10초마다 새로 받기(router.refresh)에는 정리가 돌지 않아서, 보는 중에 고른 탭은 그대로예요.
  useLayoutEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) setAlrimi(false);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("pageshow", onPageShow);
      setAlrimi(false);
    };
  }, []);
  return (
    <section aria-label={alrimi ? "키움증권 알리미" : "키웃키웃 둥지"} className="flex w-full shrink-0 flex-col items-start">
      {/* 두 탭은 어느 쪽이 앞이든 왼쪽 자리 · 폭이 같아요(12/9 동동 요청: 바꿀 때 왼쪽으로 밀리지 않게). 앞에 온 탭만 흰색에 키가 8px 커요(50px, 뒤 탭은 42px). 글자 · 로고 높이는 그대로예요.
          알리미 탭은 뒤에 있을 때 키웃키웃 탭 밑으로 24px 들어가 있어요. 앞으로 올 때는 그 24px을 빼서, 눈에 보이는 왼쪽 끝(148px)과 글자 자리가 그대로예요. */}
      <div className="relative h-[50px] w-full shrink-0">
        <div
          className={`absolute flex ${alrimi ? "left-[148px] top-0 z-[2] h-[50px] max-w-[calc(100%-234px)] max-[405px]:max-w-[calc(100%-228px)]" : "left-[124px] top-[8px] h-[42px] max-w-[calc(100%-210px)] max-[405px]:max-w-[calc(100%-204px)]"}`}
        >
          <button
            type="button"
            onClick={() => setAlrimi(true)}
            aria-label="키움증권 알리미 보기"
            aria-pressed={alrimi}
            className={`flex h-full min-w-0 items-center gap-[6px] overflow-clip pr-[14px] active:opacity-80 max-[405px]:pr-[10px] ${alrimi ? "rounded-t-[20px] bg-white pl-[20px] pt-[8px] max-[405px]:pl-[16px]" : "rounded-t-[18px] bg-[#e6e1f6] pl-[44px] max-[405px]:pl-[40px]"}`}
          >
            {/* 뒤에 있을 때는 키웃키웃 로고처럼 흑백 · 흐리게(12/10 석이 요청) */}
            <Img src="/figma/04/icon-alrimi.svg" width={22} height={22} className={`block size-[22px] shrink-0 max-[405px]:hidden ${alrimi ? "" : "opacity-55 grayscale"}`} />
            <span className={`min-w-0 truncate text-[15px] leading-[1.2] max-[405px]:text-[14px] ${alrimi ? "font-bold text-[#222]" : "font-medium text-[#8a86a3]"}`}>키움증권 알리미</span>
          </button>
          {/* 알리미 탭이 앞일 때: 탭 양옆 아래를 몸통과 둥글게 이어요(키웃키웃 탭의 오목한 모서리와 같은 그림, 왼쪽은 뒤집어 씀. 12/9 동동 요청) */}
          {alrimi && (
            <>
              <Img src="/figma/04/tab-curve.svg" width={16} height={16} className="pointer-events-none absolute bottom-0 right-full block size-[16px] -scale-x-100" />
              <Img src="/figma/04/tab-curve.svg" width={16} height={16} className="pointer-events-none absolute bottom-0 left-full block size-[16px]" />
            </>
          )}
        </div>
        {/* 앞 탭과 몸통을 잇는 오목한 모서리(키웃키웃 탭이 앞일 때만) */}
        {!alrimi && <Img src="/figma/04/tab-curve.svg" width={16} height={16} className="absolute left-[148px] top-[34px] block size-[16px]" />}
        <button
          type="button"
          onClick={() => setAlrimi(false)}
          aria-label="키웃키웃 둥지 보기"
          aria-pressed={!alrimi}
          className={`absolute left-0 flex w-[148px] items-center justify-center overflow-clip active:opacity-80 ${alrimi ? "top-[8px] h-[42px] rounded-t-[18px] bg-[#e6e1f6]" : "top-0 z-[1] h-[50px] rounded-tl-[24px] rounded-tr-[20px] bg-white pt-[8px]"}`}
        >
          <Img src="/figma/04/kiwoot-logo.svg" alt="키웃키웃" width={74} height={18} className={`block h-[18.398px] w-[73.541px] ${alrimi ? "opacity-55 grayscale" : ""}`} />
        </button>
        {/* 오른쪽 두 버튼(내 프로필 | 둥지 전체, 12/8 A안). 피그마 목록 아이콘 자리(오른쪽에서 10px)를 오른쪽 기준으로 잡아 좁은 폰에서도 보여요. */}
        <CardActions />
      </div>
      {/* 몸통: 알리미 카드는 키웃키웃 몸통 위에 같은 크기로 덮어요. 그래서 바꿔도 카드 높이와 아래 화면이 움직이지 않아요. */}
      <div className="relative w-full shrink-0">
        <div
          aria-hidden={alrimi}
          className={`flex w-full shrink-0 flex-col items-start gap-[6px] overflow-clip rounded-b-[24px] rounded-tr-[24px] bg-white pb-[18px] pl-[12px] pt-[10px] ${alrimi ? "invisible" : ""}`}
        >
          {children}
        </div>
        {alrimi && <AlrimiBody />}
      </div>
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
  // 마우스로 끌어 넘긴 것은 누른 것으로 치지 않아요(끌고 놓을 때 게시물이 열리지 않게).
  const dragged = useRef(false);
  const [post, setPost] = useState<number | null>(null);
  // 마우스를 붙잡는 것(setPointerCapture)은 6px 넘게 움직였을 때만 해요(12/11). 누르자마자 붙잡으면 브라우저가
  // click을 카드 버튼이 아니라 이 줄에 보내서, 마우스 · 맥 트랙패드로 카드를 클릭해도 게시물이 열리지 않았어요(손가락은 됐음).
  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    drag.current = { x: e.clientX, left: e.currentTarget.scrollLeft };
    dragged.current = false;
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    if (!dragged.current) {
      if (Math.abs(e.clientX - drag.current.x) <= 6) return;
      dragged.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      e.currentTarget.style.scrollSnapType = "none";
    }
    e.currentTarget.scrollLeft = drag.current.left - (e.clientX - drag.current.x);
  };
  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    // 끌지 않고 뗐으면 그냥 클릭이에요(카드 버튼이 click을 받아요).
    if (!dragged.current) return;
    const row = e.currentTarget;
    const from = Math.round(d.left / row.clientWidth);
    const moved = d.x - e.clientX;
    const to = Math.max(0, Math.min(DEMO_ALRIMI.length - 1, from + (moved > 40 ? 1 : moved < -40 ? -1 : 0)));
    row.scrollTo({ left: row.clientWidth * to, behavior: "smooth" });
    setTimeout(() => (row.style.scrollSnapType = ""), 400);
  };
  return (
    <div className="absolute inset-0 flex flex-col overflow-clip rounded-b-[24px] rounded-tr-[24px] bg-white pt-[22px] pb-[18px]">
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
          <article key={i} aria-label={`알림 ${i + 1} / ${DEMO_ALRIMI.length}`} className="flex w-full shrink-0 snap-start px-[24px]">
            <button
              type="button"
              onClick={() => {
                if (dragged.current) return;
                setPost(i);
              }}
              className="flex w-full flex-col items-start gap-[8px] text-left active:opacity-70"
            >
              <span className="flex max-w-full items-center gap-[6px]">
                <h3 className="min-w-0 truncate text-[18px] font-bold leading-[1.3] tracking-[-0.36px] text-[#222]">{a.title}</h3>
              </span>
              <p className="line-clamp-2 text-[15.5px] leading-[1.45] tracking-[-0.31px] text-[#444]">{a.card}</p>
            </button>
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
      {post !== null && <AlrimiPostScreen post={DEMO_ALRIMI[post]} onClosed={() => setPost(null)} />}
    </div>
  );
}
