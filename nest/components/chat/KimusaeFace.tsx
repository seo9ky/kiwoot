/* eslint-disable @next/next/no-img-element */
import type { CSSProperties } from "react";

// 키무새 표정(피그마 06 '키무새 표정 · 멍/단호/시무룩/졸림/궁금'). 몸·날개·머리 그림 조각을 피그마 자리 그대로 겹쳐요.
// 30px: 목록 안내 줄, 56px: 얼리기·조치 카드, 40px: 이의제기 시트.
export type KimusaeMood = "mung" | "danho" | "simuruk" | "jolim" | "gunggeum";

const BASE = "/figma/06/kimusae";
const BODY = "inset-[50.74%_31.77%_-21.39%_2.77%]";
const WING = "inset-[62.44%_62.98%_-8%_12.91%]";

type Head = {
  inset: string;
  rotate?: number;
  w?: string;
  h?: string;
};

const HEAD: Record<KimusaeMood, Head> = {
  mung: { inset: "inset-[14.06%_7.19%_29.69%_20.31%]" },
  danho: {
    inset: "inset-[12.17%_8.43%_26.88%_18.42%]",
    rotate: 4,
    w: "hypot(94.6359cqw, 7.94164cqh)",
    h: "hypot(-5.36409cqw, 92.0584cqh)",
  },
  simuruk: {
    inset: "inset-[9.61%_6.04%_22.95%_15.86%]",
    rotate: 10,
    w: "hypot(87.4946cqw, 17.8666cqh)",
    h: "hypot(-12.5054cqw, 82.1334cqh)",
  },
  jolim: {
    inset: "inset-[8.83%_5.35%_21.72%_15.08%]",
    rotate: 12,
    w: "hypot(85.3028cqw, 20.775cqh)",
    h: "hypot(-14.6972cqw, 79.225cqh)",
  },
  gunggeum: {
    inset: "inset-[6.1%_5.35%_24.45%_15.08%]",
    rotate: -12,
    w: "hypot(85.3028cqw, -20.775cqh)",
    h: "hypot(14.6972cqw, 79.225cqh)",
  },
};

function parts(mood: KimusaeMood, size: 30 | 40 | 56) {
  if (size === 56) {
    const m = mood === "danho" ? "danho" : "mung";
    return {
      body: `${BASE}/card-body-${m}.svg`,
      wing: `${BASE}/card-wing.svg`,
      head: `${BASE}/card-head-${m}.svg`,
      mood: m as KimusaeMood,
    };
  }
  if (size === 40) {
    return {
      body: `${BASE}/sheet-body.svg`,
      wing: `${BASE}/sheet-wing.svg`,
      head: `${BASE}/sheet-head-gunggeum.svg`,
      mood: "gunggeum" as KimusaeMood,
    };
  }
  const sad = mood === "simuruk" || mood === "jolim";
  const m = mood === "gunggeum" ? "mung" : mood;
  return {
    body: `${BASE}/${sad ? "body-simuruk" : "body"}.svg`,
    wing: `${BASE}/wing.svg`,
    head: `${BASE}/head-${m}.svg`,
    mood: m,
  };
}

const IMG = "absolute inset-0 block size-full max-w-none";

export function KimusaeFace({
  mood,
  size,
}: {
  mood: KimusaeMood;
  size: 30 | 40 | 56;
}) {
  const p = parts(mood, size);
  const head = HEAD[p.mood];
  const box: CSSProperties = { width: size, height: size };
  return (
    <span
      aria-hidden
      className="relative block shrink-0 overflow-clip rounded-full border border-[#e6e6ec] bg-white"
      style={box}
    >
      <span className={`absolute ${BODY}`}>
        <img src={p.body} alt="" draggable={false} className={IMG} />
      </span>
      <span className={`absolute ${WING}`}>
        <img src={p.wing} alt="" draggable={false} className={IMG} />
      </span>
      {head.rotate === undefined ? (
        <span className={`absolute ${head.inset}`}>
          <img src={p.head} alt="" draggable={false} className={IMG} />
        </span>
      ) : (
        <span
          className={`absolute flex items-center justify-center ${head.inset}`}
          style={{ containerType: "size" }}
        >
          <span
            className="relative block flex-none"
            style={{
              width: head.w,
              height: head.h,
              transform: `rotate(${head.rotate}deg)`,
            }}
          >
            <img src={p.head} alt="" draggable={false} className={IMG} />
          </span>
        </span>
      )}
    </span>
  );
}
