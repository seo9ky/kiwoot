import Link from "next/link";
import type { CSSProperties } from "react";
import { Img } from "@/components/community/Img";
import { Stage, u } from "./Stage";

// 피그마 01 · 아이폰 홈 화면. 시연은 여기서 시작해 영웅문S# 앱 아이콘을 눌러 들어가요(02 로딩 → 03 앱 홈 → 04).
// 아이콘·바탕 그림은 모두 피그마에서 받은 것이고(public/figma/01), 쓰임은 준법 검토 필요예요.
// 영웅문S# 말고는 누를 수 없어요. 상태 표시줄과 홈 막대는 휴대폰이 그려 주는 자리라 그리지 않아요.

const IOS_FONT =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", var(--font-noto-kr), sans-serif';

const ROWS = [93, 201.67, 310.33, 419];
const COLS = [35, 135.67, 236.33, 337];
const APPS = [
  "FaceTime", "캘린더", "사진", "카메라",
  "Mail", "시계", "미리 알림", "지도",
  "TV", "날씨", "App Store", "게임",
  "건강", "지갑", "메모", "설정",
];
const DOCK = ["전화", "Safari", "메시지", "음악"];

const at = (x: number, y: number, w: number, h: number): CSSProperties => ({
  position: "absolute",
  left: u(x),
  top: u(y),
  width: u(w),
  height: u(h),
});

function AppLabel({ name }: { name: string }) {
  return (
    <span
      className="absolute left-1/2 block -translate-x-1/2 overflow-hidden text-center text-ellipsis whitespace-nowrap text-white"
      style={{
        top: u(72.5),
        width: u(87.125),
        fontSize: u(12.3),
        lineHeight: 1.2,
        fontWeight: 510,
        fontFamily: IOS_FONT,
        textShadow: "0 2px 26px black",
      }}
    >
      {name}
    </span>
  );
}

// 피그마 '앱 아이콘'(68×68 그림 + 이름)
function AppIcon({ x, y, src, name }: { x: number; y: number; src: string; name: string }) {
  return (
    <div aria-hidden style={at(x, y, 68, 87.375)}>
      <Img src={src} className="absolute top-0 left-0 block w-full" style={{ height: u(68) }} />
      <AppLabel name={name} />
    </div>
  );
}

// 바탕 그림 위에 모서리가 둥근 앱 그림을 얹는 아이콘(카카오톡 · 영웅문S#)
function CustomIcon({ src }: { src: string }) {
  return (
    <span className="absolute top-0 left-0 block w-full" style={{ height: u(68) }}>
      <Img src="/figma/01/icon-base.png" className="absolute inset-0 block size-full" />
      <Img
        src={src}
        className="absolute inset-0 block size-full object-cover"
        style={{ borderRadius: u(14.076) }}
      />
    </span>
  );
}

// iOS의 유리 바탕(검색 · 독)
const GLASS: CSSProperties = {
  background: "rgba(153,153,153,0.33)",
  backdropFilter: "blur(12px) saturate(1.4)",
  WebkitBackdropFilter: "blur(12px) saturate(1.4)",
  boxShadow:
    "1.25px 0 0 -0.75px #d0d0d0, -1.25px 0 0 -0.75px #d0d0d0, 0 0 0 0.5px #ccc, 0 8px 15px rgba(0,0,0,0.02)",
};

export function PhoneHome() {
  return (
    <Stage
      label="휴대폰 홈 화면"
      background={
        <Img
          src="/figma/01/wallpaper.jpg"
          className="absolute inset-0 block size-full object-cover"
        />
      }
    >
      <div className="absolute inset-0">
        {ROWS.map((y, r) =>
          COLS.map((x, c) => {
            const i = r * 4 + c;
            return (
              <AppIcon key={i} x={x} y={y} src={`/figma/01/app-${i}.png`} name={APPS[i]} />
            );
          }),
        )}
        <div aria-hidden style={at(35, 527.67, 68, 87.375)}>
          <CustomIcon src="/figma/01/app-kakaotalk.jpg" />
          <AppLabel name="카카오톡" />
        </div>

        {/* 영웅문S# 앱: 누르면 로딩 화면(02)으로 가요. 누르는 자리는 피그마 '영웅문S# 앱 누르기'(80×80) */}
        <Link
          href="/heroes/loading"
          aria-label="영웅문S# 열기"
          className="absolute block transition-transform active:scale-95"
          style={{ ...at(129.67, 521.67, 80, 80), borderRadius: u(19.125) }}
        >
          <span className="absolute block" style={at(6, 6, 68, 68)}>
            <CustomIcon src="/figma/01/app-heroes.png" />
          </span>
          <span
            className="absolute block whitespace-nowrap text-white"
            style={{
              left: u(146 - 129.67),
              top: u(600 - 521.67),
              fontSize: u(12),
              lineHeight: 1.2,
              fontWeight: 500,
            }}
          >
            영웅문S#
          </span>
        </Link>

        {/* 검색(누를 수 없음) */}
        <div
          aria-hidden
          className="absolute flex items-center rounded-full"
          style={{
            ...GLASS,
            left: u(190.5),
            bottom: u(956 - 787.8),
            width: u(59),
            height: u(30),
            paddingLeft: u(12),
            gap: u(2),
          }}
        >
          <svg viewBox="0 0 12 12" style={{ width: u(11), height: u(11) }} fill="none">
            <circle cx="5" cy="5" r="3.6" stroke="white" strokeWidth="1.6" />
            <path d="M7.7 7.7 10.6 10.6" stroke="white" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          <span
            className="text-white"
            style={{ fontSize: u(11.5), lineHeight: u(16), fontWeight: 590, fontFamily: IOS_FONT }}
          >
            검색
          </span>
        </div>

        {/* 독(누를 수 없음) */}
        <div
          aria-hidden
          className="absolute flex items-center justify-between"
          style={{
            ...GLASS,
            left: u(17),
            right: u(17),
            bottom: u(17.33),
            height: u(116.66),
            borderRadius: u(42),
            paddingLeft: u(24.67),
            paddingRight: u(24.67),
          }}
        >
          {DOCK.map((name, i) => (
            <Img
              key={name}
              src={`/figma/01/dock-${i}.png`}
              className="block shrink-0"
              style={{ width: u(68), height: u(68) }}
            />
          ))}
        </div>
      </div>
    </Stage>
  );
}
