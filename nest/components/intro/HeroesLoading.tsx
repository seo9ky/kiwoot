"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import { Img } from "@/components/community/Img";
import { Stage, u } from "./Stage";

// 피그마 02 · 로딩 화면 · 키웃키웃 알리기. 진행 막대가 0%에서 100%까지 차면 앱 홈(03)으로 가요.
// 피그마는 72%에서 멈춘 모습이에요. 움직임을 줄이기로 한 기기에서는 막대를 움직이지 않고 바로 넘어가요.
const DURATION = 2000;
const NEXT = "/heroes";

const box = (x: number, y: number, w: number, h: number): CSSProperties => ({
  position: "absolute",
  left: u(x),
  top: u(y),
  width: u(w),
  height: u(h),
});

// 빛(흐린 원) 그림은 자기 칸보다 크게 그려져 있어 inset을 음수로 줘요(피그마 그대로).
function Glow({ src, style, inset }: { src: string; style: CSSProperties; inset: string }) {
  return (
    <div aria-hidden style={style}>
      <Img src={src} className="absolute block max-w-none" style={{ inset }} />
    </div>
  );
}

const DOTS: [number, number, number, string, string][] = [
  [78, 430, 6, "-20%", "dot-6"],
  [356, 470, 5, "-24%", "dot-5a"],
  [300, 330, 4, "-30%", "dot-4a"],
  [118, 318, 4, "-30%", "dot-4b"],
  [372, 560, 4, "-30%", "dot-4b"],
  [60, 540, 5, "-24%", "dot-5b"],
];

// 키무새 · 둥지에 앉기(240×240, 조각 6개를 피그마 위치 그대로 겹쳐요)
const KIMUSAE: [string, string][] = [
  ["kimusae-nest-back", "77.08% 17.5% 13.75% 17.5%"],
  ["kimusae-tail", "44.97% 54.78% 17.43% 11.18%"],
  ["kimusae-body", "42.17% 27.01% 5.5% 24.51%"],
  ["kimusae-wing", "50.83% 50.12% 15.42% 32.01%"],
  ["kimusae-head", "15% 11.1% 43.33% 37.5%"],
  ["kimusae-nest-front", "78.37% 11.82% 1.67% 11.82%"],
];

const TEXT_DIM = "#b9bcd0";

export function HeroesLoading() {
  const router = useRouter();
  const [percent, setPercent] = useState(0);

  useEffect(() => {
    router.prefetch(NEXT);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      // 움직임을 줄인 기기: 막대를 바로 채우고 조금 빨리 넘어가요
      const f = requestAnimationFrame(() => setPercent(100));
      const t = window.setTimeout(() => router.replace(NEXT), 600);
      return () => {
        cancelAnimationFrame(f);
        window.clearTimeout(t);
      };
    }
    let frame = 0;
    let done: number | undefined;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / DURATION);
      // 처음은 빠르고 끝은 천천히(앱 로딩처럼)
      setPercent(Math.round((1 - (1 - p) ** 2) * 100));
      if (p < 1) frame = requestAnimationFrame(tick);
      else done = window.setTimeout(() => router.replace(NEXT), 250);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      if (done) window.clearTimeout(done);
    };
  }, [router]);

  return (
    <Stage
      label="영웅문S# 여는 중"
      background={
        <div
          aria-hidden
          className="absolute inset-0 bg-linear-to-b from-[#08091a] via-[#130c28] to-[#0a0a1c]"
        />
      }
    >
      <Glow src="/figma/02/glow-purple.svg" style={box(30, 300, 380, 380)} inset="-21.05%" />
      <Glow src="/figma/02/glow-pink.svg" style={box(120, 470, 200, 190)} inset="-31.58% -30%" />

      <p
        className="absolute left-0 w-full text-center whitespace-nowrap text-[#c4c6d8]"
        style={{ top: u(192), fontSize: u(18), lineHeight: u(24) }}
      >
        정부의 한마디마다 열리는 투자자들의 둥지
      </p>
      <h1 className="absolute" style={box(140.05, 229, 159.894, 40)}>
        <Img src="/figma/02/kiwoot-logo-white.svg" alt="키웃키웃" className="block size-full" />
      </h1>

      <Glow src="/figma/02/glow-plate.svg" style={box(95, 350, 250, 250)} inset="-21.6%" />
      <div aria-hidden style={box(100, 356, 240, 240)}>
        {KIMUSAE.map(([name, inset]) => (
          <Img key={name} src={`/figma/02/${name}.svg`} className="absolute block" style={{ inset }} />
        ))}
      </div>

      <div aria-hidden className="flex items-center justify-center" style={box(34, 326.31, 91.811, 73.087)}>
        <Img
          src="/figma/02/bubble-purple.svg"
          className="block shrink-0 -rotate-8"
          style={{ width: u(84), height: u(62) }}
        />
      </div>
      <div aria-hidden className="flex items-center justify-center" style={box(322.24, 366, 74.132, 59.502)}>
        <Img
          src="/figma/02/bubble-pink.svg"
          className="block shrink-0 rotate-9"
          style={{ width: u(67.2), height: u(49.6) }}
        />
      </div>

      <div aria-hidden className="flex items-center justify-center" style={box(318, 576.93, 58.751, 32.631)}>
        <span
          className="flex shrink-0 -rotate-7 items-center bg-linear-to-r from-[#6a42de] to-[#d50982] shadow-[0_0_18px_rgba(110,92,255,0.5)]"
          style={{ padding: `${u(4)} ${u(11)}`, borderRadius: u(14) }}
        >
          <span className="font-bold whitespace-nowrap text-white" style={{ fontSize: u(12), lineHeight: u(18) }}>
            OPEN
          </span>
        </span>
      </div>
      <div aria-hidden className="flex items-center justify-center" style={box(41.07, 596, 80.5, 36)}>
        <span
          className="flex shrink-0 rotate-6 items-center border border-solid border-white/35 bg-white/16"
          style={{ gap: u(5), padding: `${u(4)} ${u(11)} ${u(4)} ${u(10)}`, borderRadius: u(14) }}
        >
          <Img src="/figma/02/icon-clock-red.svg" className="block shrink-0" style={{ width: u(13), height: u(13) }} />
          <span className="font-bold whitespace-nowrap text-white" style={{ fontSize: u(12), lineHeight: u(18) }}>
            24시간
          </span>
        </span>
      </div>

      {DOTS.map(([x, y, s, inset, name], i) => (
        <Glow key={i} src={`/figma/02/${name}.svg`} style={box(x, y, s, s)} inset={inset} />
      ))}

      <p
        className="absolute whitespace-nowrap"
        style={{ left: u(117), top: u(690), fontSize: u(16), lineHeight: u(21), color: TEXT_DIM }}
      >
        영웅문S# 커뮤니티 탭에서 만나요
      </p>

      {/* 회사 로고(석이가 피그마에 넣은 그림, 쓰임은 준법 검토 필요) */}
      <Img
        src="/figma/02/company-logo.png"
        alt="키움증권"
        className="absolute block object-contain"
        style={box(183, 794, 74, 23)}
      />

      <p
        className="absolute whitespace-nowrap"
        style={{ left: u(28), top: u(878), fontSize: u(11), lineHeight: u(16), color: TEXT_DIM }}
      >
        Ver.1.6.3
      </p>
      <p
        className="absolute text-right whitespace-nowrap"
        style={{ right: u(28), top: u(878), fontSize: u(11), lineHeight: u(16), color: TEXT_DIM }}
      >
        실행 준비중 입니다.
      </p>
      <div
        role="progressbar"
        aria-label="앱 여는 중"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="absolute overflow-clip bg-white/14"
        style={{ ...box(28, 900, 384, 4), borderRadius: u(2) }}
      >
        <div
          className="absolute top-0 left-0 h-full bg-linear-to-r from-[#6a42de] to-[#d50982]"
          style={{ width: `${percent}%`, borderRadius: u(2) }}
        />
      </div>
      <p
        aria-hidden
        className="absolute text-right whitespace-nowrap"
        style={{ right: u(28), top: u(908), fontSize: u(11), lineHeight: u(16), color: TEXT_DIM }}
      >
        {percent}%
      </p>
    </Stage>
  );
}
