import type { CSSProperties, ReactNode } from "react";

// 피그마 01 · 02는 휴대폰 화면 하나(440×956, 아이폰 Pro Max와 같은 크기)를 통째로 그린 그림이에요.
// 실제 아이폰 화면처럼 보이게, 화면 폭에 맞춘 크기(1px = 폭/440)로 그리고 위아래 무리를 따로 붙여요.
// - 위 무리(TopLayer): 상태 표시줄(62) 바로 아래에 붙어요. 브라우저에서는 주소 막대가 상태 표시줄 자리라
//   그 아래부터 그리고, 홈 화면에 추가해 화면 전체로 열면 피그마 자리 그대로예요.
// - 아래 무리(BottomLayer): 화면 아래에 붙어요(독 · 진행 막대).
// - 가운데 무리(MiddleLayer): 위와 아래 사이의 빈 곳을 피그마의 위아래 여백 비율대로 나눠 가져요.
// - 브라우저 막대 때문에 세로가 모자라면(키 작은 폰) 넘치지 않을 만큼만 모두 같이 줄여요.
// 무리 안의 자리는 피그마 좌표(화면 맨 위가 0) 그대로 u(px)로 적어요.
// 12/7 석이 요청: 브라우저에서 화면 전체(440×956)를 줄여 넣어 아이콘이 실제보다 작던 것을 고침.

const SCREEN_W = 440;
export const SCREEN_H = 956;
export const STATUS_BAR = 62;
const HOME_BAR = 34;

// 휴대폰이 직접 그리는 글(홈 화면 이름표 · 검색)은 휴대폰 글꼴로 써요. -apple-system은 사파리(아이폰),
// BlinkMacSystemFont는 크롬(맥)에서 SF Pro를 골라요.
export const IOS_FONT =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", var(--font-noto-kr), sans-serif';

export function u(px: number): string {
  return `calc(var(--u) * ${px})`;
}

// 화면 아래 안전 영역이 홈 막대(34)보다 크면(바닥에 떠 있는 브라우저 막대) 그만큼 아래 무리를 올려요.
const BOTTOM_LIFT = `max(0px, calc(env(safe-area-inset-bottom, 0px) - ${u(HOME_BAR)}))`;

// minHeight: 상태 표시줄을 뺀 화면에서 위 무리 + 가장 좁은 틈 + 아래 무리가 차지하는 높이(피그마 px).
// 세로가 이보다 작을 때만 줄여요.
export function Stage({
  background,
  label,
  minHeight,
  children,
}: {
  background: ReactNode;
  label: string;
  minHeight: number;
  children: ReactNode;
}) {
  const scale = {
    "--u": `min(calc(100cqw / ${SCREEN_W}), calc((100cqh - env(safe-area-inset-top, 0px) - max(0px, env(safe-area-inset-bottom, 0px) - ${HOME_BAR}px)) / ${minHeight}))`,
  } as CSSProperties;
  return (
    <main
      aria-label={label}
      className="relative h-dvh w-full overflow-hidden [container-type:size]"
    >
      {background}
      <div className="absolute inset-0" style={scale}>
        {children}
      </div>
    </main>
  );
}

const LAYER =
  "pointer-events-none absolute left-1/2 -translate-x-1/2 [&_a]:pointer-events-auto";

// 위 무리: 상태 표시줄 아래에 붙여요. 안의 자리는 피그마 y 그대로.
export function TopLayer({ children }: { children: ReactNode }) {
  return (
    <div
      className={LAYER}
      style={{
        top: `calc(env(safe-area-inset-top, 0px) - ${u(STATUS_BAR)})`,
        width: u(SCREEN_W),
        height: u(SCREEN_H),
      }}
    >
      {children}
    </div>
  );
}

// 아래 무리: 화면 아래에 붙여요. 안의 자리는 피그마 y 그대로(화면 아래에서 잰 거리가 피그마와 같아요).
export function BottomLayer({ children }: { children: ReactNode }) {
  return (
    <div
      className={LAYER}
      style={{ bottom: BOTTOM_LIFT, width: u(SCREEN_W), height: u(SCREEN_H) }}
    >
      {children}
    </div>
  );
}

// 가운데 무리: 피그마 y가 top~bottom인 무리를, 상태 표시줄 아래부터 areaBottom(아래 무리의 맨 위)까지의
// 빈 곳에 놓아요. 위아래 여백은 피그마의 여백(top − 62 : areaBottom − bottom) 비율로 나눠요.
// 화면 전체(956)로 열면 피그마 자리 그대로예요.
export function MiddleLayer({
  top,
  bottom,
  areaBottom,
  children,
}: {
  top: number;
  bottom: number;
  areaBottom: number;
  children: ReactNode;
}) {
  return (
    <div
      className="pointer-events-none absolute left-1/2 flex -translate-x-1/2 flex-col"
      style={{
        top: "env(safe-area-inset-top, 0px)",
        bottom: `calc(${BOTTOM_LIFT} + ${u(SCREEN_H - areaBottom)})`,
        width: u(SCREEN_W),
      }}
    >
      <div style={{ flex: `${top - STATUS_BAR} 1 0px` }} />
      <div className="relative shrink-0" style={{ height: u(bottom - top) }}>
        <div className="absolute left-0 w-full" style={{ top: u(-top), height: u(SCREEN_H) }}>
          {children}
        </div>
      </div>
      <div style={{ flex: `${areaBottom - bottom} 1 0px` }} />
    </div>
  );
}
