"use client";

import { storageGet, storageSet } from "./safe-storage";

// 앱 안에서 화면을 옮긴 적이 있는지(이 탭에만, sessionStorage). 뒤로 가기가 앱 밖으로 나가지 않게 써요.
// 루트 레이아웃의 NavTracker가 주소가 바뀔 때마다 표시해요.
const KEY = "kiwoot-inapp-nav";

export function markInAppNavigation(): void {
  storageSet(KEY, "1", "session");
}

export function hasInAppHistory(): boolean {
  return storageGet(KEY, "session") === "1";
}

// 앱 안에서 온 화면이면 그 화면으로, 바로 들어온 화면이면 fallback(기본 04)으로 가요.
export function goBack(
  router: { back(): void; push(href: string): void },
  fallback = "/community",
): void {
  if (hasInAppHistory() && window.history.length > 1) router.back();
  else router.push(fallback);
}
