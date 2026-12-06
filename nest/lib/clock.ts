import "server-only";

// 서비스의 '지금'. 시연용 시계(app_settings, 2차)를 만들면 여기만 바꿔요.
// 시간을 다루는 코드는 이 파일에 모아 둬요(nest/CLAUDE.md '시간').
export function serviceNow(): Date {
  return new Date();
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
