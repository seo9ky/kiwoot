import "server-only";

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

export function isOpen(
  closesAt: string,
  closedAt: string | null,
  now: Date = serviceNow(),
): boolean {
  return !closedAt && new Date(closesAt).getTime() > now.getTime();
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

// 둥지가 열린 지 얼마나 됐는지 "29분 전", "2시간 전", "3일 전"처럼.
export function agoText(iso: string, now: Date = serviceNow()): string {
  const minutes = Math.max(
    0,
    Math.floor((now.getTime() - new Date(iso).getTime()) / 60000),
  );
  if (minutes < 1) return "방금";
  if (minutes < 60) return `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}시간 전`;
  return `${Math.floor(hours / 24)}일 전`;
}

// 열린 둥지의 남은 시간 비율(0~1). 링과 막대에 써요. 닫혔으면 0.
export function remainingRatio(
  openedAt: string,
  closesAt: string,
  now: Date = serviceNow(),
): number {
  const start = new Date(openedAt).getTime();
  const end = new Date(closesAt).getTime();
  if (end <= start) return 0;
  return Math.min(1, Math.max(0, (end - now.getTime()) / (end - start)));
}
