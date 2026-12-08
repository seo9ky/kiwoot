// 08 둥지 보관함 좌우로 넘기기(12/8 석이 요청). 화면은 components/NestBox.tsx.
// 손가락 · 마우스로 끌거나 트랙패드로 옆으로 밀면 한 쪽씩 넘어가요. 시험: swipe-page.test.mjs

/** 이만큼(px) 옆으로 끌어야 넘어가요. */
export const SWIPE_MIN = 50;
/** 옆으로 끈 거리가 위아래보다 이 배수 이상이어야 '옆으로'예요(세로 스크롤과 가르려고). */
export const SWIPE_RATIO = 1.5;
/** 트랙패드 옆 밀기를 이만큼 모으면 넘어가요. */
export const WHEEL_MIN = 60;

/** 끌기를 놓았을 때 갈 쪽. 넘어가지 않으면 null. 왼쪽으로 밀면(dx<0) 다음 쪽이에요. */
export function swipeTarget(dx: number, dy: number, current: number, pages: number): number | null {
  if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy) * SWIPE_RATIO) return null;
  const next = dx < 0 ? current + 1 : current - 1;
  return next >= 1 && next <= pages ? next : null;
}

/** 끄는 동안 카드 묶음을 옮길 거리. 더 넘길 쪽이 없으면 덜 따라와요(끝이라는 느낌). */
export function dragOffset(dx: number, current: number, pages: number): number {
  const blocked = (dx > 0 && current <= 1) || (dx < 0 && current >= pages);
  return blocked ? dx * 0.25 : dx;
}
