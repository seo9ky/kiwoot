"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Img } from "@/components/community/Img";
import { BottomLayer, IOS_FONT, MiddleLayer, Stage, u } from "./Stage";

// 피그마 02 · 로딩 화면 · 키웃키웃 알리기. 진행 막대가 0%에서 100%까지 차면 앱 홈(03)으로 가요.
// 피그마는 72%에서 멈춘 모습이에요. 움직임을 줄이기로 한 기기에서는 막대를 움직이지 않고 바로 넘어가요.
// 아래 줄(로고 · 버전 · 막대 · %)은 실제 영웅문S# 로딩 화면과 같은 자리예요(12/7 석이가 준 스크린샷으로
// 잼: 로고 796, 버전 글 886, 막대 28.3~376.3 · 901 · 굵기 3.7, %는 막대 오른쪽). 아래에 붙여요.
// 가운데 무리(문구 · 로고 · 그림 · 안내)는 피그마 그대로 두고, 위아래 빈 곳에 피그마 비율로 놓아요.
const DURATION = 2000;

// 가운데 무리: 피그마 y 192(문구 위) ~ 711(안내 글 아래). 아래 무리는 로고 맨 위(796)부터.
const MIDDLE_TOP = 192;
const MIDDLE_BOTTOM = 711;
const LOGO_TOP = 796;
// 세로가 이만큼 안 되면 모두 같이 줄여요: 위 틈 24 + 가운데 무리 + 틈 24 + 아래 무리
const MIN_HEIGHT = 24 + (MIDDLE_BOTTOM - MIDDLE_TOP) + 24 + (956 - LOGO_TOP);
const NEXT = "/heroes";

const box = (x: number, y: number, w: number, h: number): CSSProperties => ({
  position: "absolute",
  left: u(x),
  top: u(y),
  width: u(w),
  height: u(h),
});

// 칸 안에서 inset(피그마 그대로)으로 자리를 잡는 그림. <img>에 inset만 주면 늘어나지 않고 제 크기로
// 그려져 화면이 작을 때 같이 줄지 않아요(12/7 고침). 그래서 칸(span)에 inset을 주고 그림은 칸을 채워요.
function InsetImg({ src, inset }: { src: string; inset: string }) {
  return (
    <span className="absolute block" style={{ inset }}>
      <Img src={src} className="block size-full max-w-none" />
    </span>
  );
}

// 빛(흐린 원) 그림은 자기 칸보다 크게 그려져 있어 inset을 음수로 줘요(피그마 그대로).
function Glow({ src, style, inset }: { src: string; style: CSSProperties; inset: string }) {
  return (
    <div aria-hidden style={style}>
      <InsetImg src={src} inset={inset} />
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

// 아래 줄 글(버전 · 안내 · %)은 앱이 그리는 글이라 아이폰 한글 글꼴(Apple SD Gothic Neo)로 써요.
// 실제 화면의 글 폭이 이 글꼴과 같아요(12/7 스크린샷으로 잼). 이 글꼴이 없는 기기는 휴대폰 글꼴로 그려요.
const ROW_TEXT: CSSProperties = {
  fontSize: u(12),
  lineHeight: u(16),
  color: TEXT_DIM,
  fontFamily: `"Apple SD Gothic Neo", ${IOS_FONT}`,
};

// onDone을 주면 다 찼을 때 03으로 가지 않고 그 함수를 불러요(12/9 동동 요청: 일반 · 간편 모드를 바꿀 때
// 이 화면을 잠깐 덮어 띄워요, components/community/HostMenuScreens.tsx).
export function HeroesLoading({ onDone }: { onDone?: () => void } = {}) {
  const router = useRouter();
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  });
  const [percent, setPercent] = useState(0);

  useEffect(() => {
    const finish = () => (doneRef.current ? doneRef.current() : router.replace(NEXT));
    if (!doneRef.current) router.prefetch(NEXT);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      // 움직임을 줄인 기기: 막대를 바로 채우고 조금 빨리 넘어가요
      const f = requestAnimationFrame(() => setPercent(100));
      const t = window.setTimeout(finish, 600);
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
      else done = window.setTimeout(finish, 250);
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
      minHeight={MIN_HEIGHT}
      background={
        <div
          aria-hidden
          className="absolute inset-0 bg-linear-to-b from-[#08091a] via-[#130c28] to-[#0a0a1c]"
        />
      }
    >
      <MiddleLayer top={MIDDLE_TOP} bottom={MIDDLE_BOTTOM} areaBottom={LOGO_TOP}>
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
            <InsetImg key={name} src={`/figma/02/${name}.svg`} inset={inset} />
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
      </MiddleLayer>

      <BottomLayer>
        {/* 회사 로고(석이가 피그마에 넣은 그림, 쓰임은 준법 검토 필요) */}
        <Img
          src="/figma/02/company-logo.png"
          alt="키움증권"
          className="absolute block object-contain"
          style={box(183, LOGO_TOP, 74, 23)}
        />

        <p
          className="absolute whitespace-nowrap"
          style={{ ...ROW_TEXT, left: u(28.33), top: u(883.67) }}
        >
          Ver.1.6.3
        </p>
        <p
          className="absolute text-right whitespace-nowrap"
          style={{ ...ROW_TEXT, right: u(440 - 376), top: u(883.67) }}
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
          style={{ ...box(28.33, 901, 348, 3.667), borderRadius: u(1.833) }}
        >
          <div
            className="absolute top-0 left-0 h-full bg-linear-to-r from-[#6a42de] to-[#d50982]"
            style={{ width: `${percent}%`, borderRadius: u(1.833) }}
          />
        </div>
        {/* %는 실제처럼 막대 오른쪽, 막대와 같은 높이 */}
        <p
          aria-hidden
          className="absolute whitespace-nowrap"
          style={{ ...ROW_TEXT, left: u(383.17), top: u(895.83), fontSize: u(11) }}
        >
          {percent}%
        </p>
      </BottomLayer>
    </Stage>
  );
}
