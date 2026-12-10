// 새 둥지 알림창의 규칙(12/10 석이 요청). 화면은 components/NestOpenAlert.tsx, 시험은 nest-alert.test.mjs.
// 화면을 연 뒤 새로 열린 둥지만 알려요. 처음 읽은 둥지는 기준으로만 둬요(켜자마자 알림이 쏟아지지 않게).
// 둥지는 열린 뒤 종목 줄이 조금 늦게 채워져서(watch.py: 열기 → 채우기), 종목 줄이 생긴 뒤에 알려요.
// 종목이 하나도 없는 둥지는 피드 · 보관함에서도 빠지니 알리지 않아요.

export type AlertNest = {
  id: number;
  title: string;
  closesAt: string;
  closedAt: string | null;
};

export type AlertBanner = {
  heading: string;
  body: string;
  /** 누르면 가는 곳 */
  href: string;
};

/** 알림 켜고 끄기는 키웃키웃 화면 머리 줄의 종(HostControls.tsx의 BellButton scope "nest")과 같은 값을 써요. */
export const NEST_BELL_KEY = "kiwoot-nest-bell-off";
export const NEST_BELL_EVENT = "kiwoot:nest-bell";

/** 알림창이 떠 있는 시간(ms, 가안) */
export const ALERT_SHOW_MS = 6000;

/** 알림창을 띄우지 않는 화면(운영자 화면, 02 로딩) */
export function alertHiddenOn(pathname: string): boolean {
  return pathname.startsWith("/operator") || pathname.startsWith("/heroes/loading");
}

function isOpen(n: AlertNest, now: Date): boolean {
  return !n.closedAt && new Date(n.closesAt).getTime() > now.getTime();
}

/** 아직 모르는 열린 둥지(알릴 후보). known이 null이면 처음 읽은 것이라 후보가 없어요. */
export function alertCandidates(
  known: ReadonlySet<number> | null,
  rows: readonly AlertNest[],
  now: Date,
): AlertNest[] {
  if (!known) return [];
  return rows.filter((n) => !known.has(n.id) && isOpen(n, now));
}

/**
 * 이번에 읽은 둥지로 기준을 고쳐요.
 * - 처음이면 읽은 둥지를 모두 기준으로 둬요.
 * - 닫힌 새 둥지는 알리지 않고 기준에만 넣어요.
 * - 열린 새 둥지는 종목 줄이 생긴(ready) 것만 알리고 기준에 넣어요. 아직이면 다음에 다시 봐요.
 */
export function settleAlerts(
  known: ReadonlySet<number> | null,
  rows: readonly AlertNest[],
  ready: ReadonlySet<number>,
  now: Date,
): { known: Set<number>; fresh: AlertNest[] } {
  const next = new Set(known ?? []);
  if (!known) {
    for (const n of rows) next.add(n.id);
    return { known: next, fresh: [] };
  }
  const fresh: AlertNest[] = [];
  for (const n of rows) {
    if (next.has(n.id)) continue;
    if (!isOpen(n, now)) {
      next.add(n.id);
      continue;
    }
    if (ready.has(n.id)) {
      next.add(n.id);
      fresh.push(n);
    }
  }
  return { known: next, fresh };
}

/** 알림창의 글. 하나면 그 둥지로, 여럿이 한꺼번에 열리면 04 커뮤니티 탭(스토리 줄)으로 가요. */
export function alertBanner(fresh: readonly AlertNest[]): AlertBanner | null {
  if (fresh.length === 0) return null;
  const first = fresh[0];
  const title = first.title.trim() || "새 둥지";
  if (fresh.length === 1) {
    return { heading: "새 둥지가 열렸어요", body: title, href: `/nest/${first.id}` };
  }
  return {
    heading: `새 둥지 ${fresh.length}개가 열렸어요`,
    body: `${title} 외 ${fresh.length - 1}개`,
    href: "/community",
  };
}
