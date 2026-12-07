import type { CSSProperties, ReactNode } from "react";

// 피그마 01 · 02는 휴대폰 화면 하나(440×956)를 통째로 그린 그림이라, 그 비율 그대로 줄이고 늘려요.
// 바깥(화면 전체)은 바탕만 채우고, 가운데의 무대(440:956)에 피그마 위치 그대로 놓아요.
// 요즘 휴대폰(약 390×844)은 비율이 거의 같아 무대가 화면을 꽉 채워요.
// 무대 안의 길이는 u(피그마 px)로 적어요. 무대 폭의 1/440이 1px이에요.
export function u(px: number): string {
  return `${(px / 4.4).toFixed(4)}cqw`;
}

export function Stage({
  background,
  label,
  children,
}: {
  background: ReactNode;
  label: string;
  children: ReactNode;
}) {
  const stage: CSSProperties = {
    width: "min(100cqw, calc(100cqh * 440 / 956))",
    aspectRatio: "440 / 956",
  };
  return (
    <main
      aria-label={label}
      className="relative h-dvh w-full overflow-hidden [container-type:size]"
    >
      {background}
      <div
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 [container-type:inline-size]"
        style={stage}
      >
        {children}
      </div>
    </main>
  );
}
