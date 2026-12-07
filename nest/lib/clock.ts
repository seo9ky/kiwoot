import "server-only";
import { isOpenAt } from "./stories";

// 서비스의 '지금'. 시연용 시계(app_settings, 2차)를 만들면 여기만 바꿔요.
// 시간을 다루는 코드는 이 파일에 모아 둬요(nest/CLAUDE.md '시간').
export function serviceNow(): Date {
  return new Date();
}

// 지금부터 hours시간 전(ISO). 운영자 '판정 현황'이 최근 글만 셀 때 써요.
export function hoursAgoIso(hours: number): string {
  return new Date(
    serviceNow().getTime() - hours * 60 * 60 * 1000,
  ).toISOString();
}

// 닫힐 때까지 남은 시간을 "○시간 ○분"으로. 이미 지났으면 null.
export function remainingText(
  closesAt: string,
  now: Date = serviceNow(),
): string | null {
  const ms = new Date(closesAt).getTime() - now.getTime();
  if (ms <= 0) return null;
  const minutes = Math.floor(ms / 60000);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}시간 ${m}분` : `${m}분`;
}

// 둥지가 열려 있는지. 규칙은 lib/stories.ts의 isOpenAt 하나이고, 여기서는 '지금'만 넣어 줘요.
export function isOpen(
  closesAt: string,
  closedAt: string | null,
  now: Date = serviceNow(),
): boolean {
  return isOpenAt(closesAt, closedAt, now);
}

// 시각을 "12월 6일 오전 9:30"처럼(서울 시간). 화면에 보이는 시각은 이 함수로 만들어요.
export function koreanTime(iso: string): string {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}
