import Link from "next/link";
import type { CSSProperties } from "react";
import { Img } from "@/components/community/Img";
import { SettingsPanel } from "./SettingsPanel";
import { BottomLayer, IOS_FONT, SCREEN_H, Stage, STATUS_BAR, TopLayer, u } from "./Stage";

// 피그마 01 · 아이폰 홈 화면. 시연은 여기서 시작해 영웅문S# 앱 아이콘을 눌러 들어가요(02 로딩 → 03 앱 홈 → 04).
// 아이콘·바탕 그림은 모두 피그마에서 받은 것이고(public/figma/01), 쓰임은 준법 검토 필요예요.
// 영웅문S#과 '설정'만 누를 수 있어요('설정'은 설정 창을 띄워요, SettingsPanel). 상태 표시줄과 홈 막대는 휴대폰이 그려 주는 자리라 그리지 않아요.
// 자리와 크기는 실제 아이폰 홈 화면(440×956)과 같아요(12/7 석이가 준 스크린샷으로 확인: 아이콘 68,
// 첫 줄 94, 칸 간격 100.67 · 줄 간격 108.67, 독은 아래 · 양옆 17). 앱 칸은 위에, 검색과 독은 아래에 붙여요(Stage.tsx).

// 세로가 이만큼 안 되면 모두 같이 줄여요: 위 무리(맨 아래 이름표 끝 616까지, 상태 표시줄 아래부터)
// + 가장 좁은 틈 10 + 아래 무리(검색 맨 위 757.8부터 화면 끝까지)
const MIN_HEIGHT = 616 - STATUS_BAR + 10 + (SCREEN_H - 757.8);

const ROWS = [94, 202.67, 311.33, 420, 528.67];
const COLS = [35.67, 136.33, 237, 337.67];
const APPS = [
  "FaceTime", "캘린더", "사진", "카메라",
  "Mail", "시계", "미리 알림", "지도",
  "TV", "날씨", "App Store", "게임",
  "건강", "지갑", "메모", "음성 메모",
];
// 넷째 줄 끝 '설정' 자리에는 '음성 메모'(12/8 석이가 준 실제 홈 화면 스크린샷에서 잘라 냄, 모양은 다른 아이콘과 같은 틀).
// '설정'은 맨 아래 줄 영웅문S# 오른쪽으로 옮겼어요(12/8 석이 요청).
const APP_SRC: Record<number, string> = { 15: "/figma/01/app-voice-memo.png" };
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
        fontSize: u(12),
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

// 피그마 '앱 아이콘'(68×68 그림 + 이름). '설정'은 누르면 설정 창이 떠요(SettingsPanel).
function AppIcon({ x, y, src, name }: { x: number; y: number; src: string; name: string }) {
  const content = (
    <>
      <Img src={src} className="absolute top-0 left-0 block w-full" style={{ height: u(68) }} />
      <AppLabel name={name} />
    </>
  );
  if (name === "설정") {
    return <SettingsPanel style={at(x, y, 68, 87.375)}>{content}</SettingsPanel>;
  }
  return (
    <div aria-hidden style={at(x, y, 68, 87.375)}>
      {content}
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
      minHeight={MIN_HEIGHT}
      background={
        <Img
          src="/figma/01/wallpaper.jpg"
          className="absolute inset-0 block size-full object-cover"
        />
      }
    >
      <TopLayer>
        {ROWS.slice(0, 4).map((y, r) =>
          COLS.map((x, c) => {
            const i = r * 4 + c;
            return (
              <AppIcon key={i} x={x} y={y} src={APP_SRC[i] ?? `/figma/01/app-${i}.png`} name={APPS[i]} />
            );
          }),
        )}
        <div aria-hidden style={at(COLS[0], ROWS[4], 68, 87.375)}>
          <CustomIcon src="/figma/01/app-kakaotalk.jpg" />
          <AppLabel name="카카오톡" />
        </div>

        {/* 영웅문S# 앱: 누르면 로딩 화면(02)으로 가요. 누르는 자리는 피그마 '영웅문S# 앱 누르기'(80×80, 아이콘보다 6씩 큼) */}
        <Link
          href="/heroes/loading"
          aria-label="영웅문S# 열기"
          className="absolute block transition-transform active:scale-95"
          style={{ ...at(COLS[1] - 6, ROWS[4] - 6, 80, 80), borderRadius: u(19.125) }}
        >
          <span aria-hidden className="absolute block" style={at(6, 6, 68, 87.375)}>
            <CustomIcon src="/figma/01/app-heroes.png" />
            <AppLabel name="영웅문S#" />
          </span>
        </Link>
        <AppIcon x={COLS[2]} y={ROWS[4]} src="/figma/01/app-15.png" name="설정" />
      </TopLayer>

      <BottomLayer>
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
      </BottomLayer>
    </Stage>
  );
}
