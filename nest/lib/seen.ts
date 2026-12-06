// 이 브라우저에서 들어가 본 둥지(04 스토리의 '읽음'). 쿠키 하나에 둥지 번호를 점으로 이어 둬요.
// 둥지 화면(브라우저)이 쓰고, 04 화면(서버)이 읽어요. 둥지 번호 말고는 아무것도 담지 않아요.
// 시험: lib/stories.test.mjs
export const SEEN_COOKIE = "kiwoot_seen";
export const SEEN_MAX_AGE = 60 * 60 * 24 * 30; // 30일
const SEEN_LIMIT = 100;

export function parseSeen(value: string | undefined | null): number[] {
  if (!value) return [];
  return value
    .split(".")
    .map((s) => Number(s))
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, SEEN_LIMIT);
}

// 방금 들어간 둥지를 맨 앞에 두고, 오래된 것부터 100개를 넘으면 버려요.
export function addSeen(ids: number[], id: number): number[] {
  return [id, ...ids.filter((x) => x !== id)].slice(0, SEEN_LIMIT);
}

export function formatSeen(ids: number[]): string {
  return ids.join(".");
}
