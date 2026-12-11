"use client";

import { useEffect } from "react";

// 이 부품이 화면에 있는 동안 페이지 전체가 위아래로 움직이지 않게 묶어요(12/11 석이 요청).
// 키무새 프로필 · 내 프로필이 써요. 그 화면은 높이를 화면 높이(h-dvh)에 맞추고, 긴 목록은 쪽으로 넘겨요(components/Pager.tsx).
// iOS의 끝에서 튕기는 움직임도 막으려고 html · body 둘 다 묶고, 화면을 떠나면 원래대로 돌려요.
export function ScrollLock() {
  useEffect(() => {
    const els = [document.documentElement, document.body];
    const old = els.map((el) => [el.style.overflow, el.style.overscrollBehavior] as const);
    for (const el of els) {
      el.style.overflow = "hidden";
      el.style.overscrollBehavior = "none";
    }
    return () => {
      els.forEach((el, i) => {
        el.style.overflow = old[i][0];
        el.style.overscrollBehavior = old[i][1];
      });
    };
  }, []);
  return null;
}
