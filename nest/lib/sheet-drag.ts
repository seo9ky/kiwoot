// 채팅 시트 끌기 계산(05 · 06 · 05-5). 손가락과 마우스가 같은 규칙을 써요.
// 높이 셋: 접힘(mini) · 중간(half, 기본) · 전체(full).

export type SheetMode = "mini" | "half" | "full";

/** 이만큼(px) 넘게 끌면 한 칸은 움직여요. */
export const DRAG_STEP = 40;
/** 이만큼(px)보다 덜 움직였으면 누른 것으로 봐요. */
export const TAP_SLOP = 8;

const UP: Record<SheetMode, SheetMode> = { mini: "half", half: "full", full: "full" };
const DOWN: Record<SheetMode, SheetMode> = { mini: "mini", half: "mini", full: "half" };
export const TAP: Record<SheetMode, SheetMode> = { mini: "half", half: "full", full: "half" };

export type SheetHeights = Record<SheetMode, number>;

/** 끄는 동안의 시트 높이: 시작 높이에서 끈 만큼 빼고, 접힘~전체 사이로 묶어요. dy는 아래로 +. */
export function dragHeight(startHeight: number, dy: number, heights: SheetHeights): number {
  return Math.min(heights.full, Math.max(heights.mini, startHeight - dy));
}

/**
 * 놓았을 때 갈 높이. 가장 가까운 높이로 가되, 한 칸 거리(DRAG_STEP)보다 많이 끌었는데
 * 그대로 남으면 끈 쪽으로 한 칸 움직여요. 조금만 움직였으면 누른 것으로 보고 TAP을 따라요.
 */
export function releaseMode(
  mode: SheetMode,
  startHeight: number,
  dy: number,
  heights: SheetHeights,
): SheetMode {
  if (Math.abs(dy) < TAP_SLOP) return TAP[mode];
  const h = dragHeight(startHeight, dy, heights);
  const order: SheetMode[] = ["mini", "half", "full"];
  let near: SheetMode = mode;
  for (const m of order)
    if (Math.abs(heights[m] - h) < Math.abs(heights[near] - h)) near = m;
  if (near !== mode) return near;
  if (dy < -DRAG_STEP) return UP[mode];
  if (dy > DRAG_STEP) return DOWN[mode];
  return mode;
}
