// 08 둥지 보관함 좌우로 넘기기(12/8 석이 요청, 12/9 부드럽게 이어지게). 화면은 components/NestBox.tsx.
// 앞 쪽 · 지금 쪽 · 다음 쪽을 나란히 두고, 끄는 동안 손가락을 따라오다가 놓으면 미끄러져 넘어가요.
// 시험: swipe-page.test.mjs

/** 이만큼(px) 옆으로 끌면 넘어가요. 폭의 PAGE_FRACTION이 더 크면 그쪽이 기준이에요. */
export const SWIPE_MIN = 50;
/** 폭의 이 비율만큼 끌면 넘어가요. */
export const PAGE_FRACTION = 0.2;
/** 이 빠르기(px/ms)보다 빠르게 튕기면 짧게 끌어도 넘어가요. */
export const FLICK_SPEED = 0.4;
/** 튕기기로 넘기려면 적어도 이만큼은 끌어야 해요(살짝 스친 것과 가르려고). */
export const FLICK_MIN = 20;
/** 옆으로 끈 거리가 위아래보다 이 배수 이상이어야 '옆으로'예요(세로 스크롤과 가르려고). */
export const SWIPE_RATIO = 1.5;
/** 트랙패드 옆 밀기를 이만큼 모으면 넘어가요. */
export const WHEEL_MIN = 60;

/**
 * 끌기를 놓았을 때 갈 쪽. 넘어가지 않으면 null이에요. 왼쪽으로 밀면(dx<0) 다음 쪽이에요.
 *
 * Args:
 *   dx, dy: 누른 곳에서 놓은 곳까지 옮긴 거리(px).
 *   vx: 놓기 직전 옆 빠르기(px/ms). 모르면 0.
 *   width: 한 쪽의 폭(px). 모르면 0.
 *   current, pages: 지금 쪽과 모든 쪽 수(1부터).
 *
 * Returns:
 *   갈 쪽 번호, 또는 null.
 */
export function releaseTarget(
  dx: number,
  dy: number,
  vx: number,
  width: number,
  current: number,
  pages: number,
): number | null {
  if (Math.abs(dx) < Math.abs(dy) * SWIPE_RATIO) return null;
  const far = Math.abs(dx) >= Math.max(SWIPE_MIN, width * PAGE_FRACTION);
  // 끈 쪽과 반대로 튕기며 놓으면(되돌리려는 손짓) 넘기지 않아요.
  const backFlick = vx !== 0 && Math.sign(vx) !== Math.sign(dx) && Math.abs(vx) >= FLICK_SPEED;
  const flick = Math.abs(dx) >= FLICK_MIN && Math.abs(vx) >= FLICK_SPEED && !backFlick;
  if ((!far && !flick) || backFlick) return null;
  const next = dx < 0 ? current + 1 : current - 1;
  return next >= 1 && next <= pages ? next : null;
}

/** 예전 이름(거리만으로 정해요). */
export function swipeTarget(dx: number, dy: number, current: number, pages: number): number | null {
  return releaseTarget(dx, dy, 0, 0, current, pages);
}

/**
 * 끄는 동안 카드 묶음을 옮길 거리. 더 넘길 쪽이 없으면 덜 따라오고(끝이라는 느낌),
 * 폭을 알면 한 쪽 넘게는 끌리지 않아요.
 */
export function dragOffset(dx: number, current: number, pages: number, width = 0): number {
  const blocked = (dx > 0 && current <= 1) || (dx < 0 && current >= pages);
  const d = blocked ? dx * 0.25 : dx;
  return width > 0 ? Math.max(-width, Math.min(width, d)) : d;
}
