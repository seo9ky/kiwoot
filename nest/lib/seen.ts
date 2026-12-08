// 이 브라우저에서 들어가 본 둥지(04 스토리의 '읽음'). 쿠키 하나에 둥지 번호를 점으로 이어 둬요.
// 둥지 화면(브라우저)이 쓰고, 04 화면이 서버와 브라우저에서 읽어요. 둥지 번호 말고는 아무것도 담지 않아요.
// 쿠키는 이용자가 고칠 수 있어서, 깨진 값(아무 글, 아주 긴 값, 잘못된 % 표기)이 와도 멈추지 않고
// 읽을 수 있는 번호만 써요.
// 시험: lib/stories.test.mjs
export const SEEN_COOKIE = "kiwoot_seen";
export const SEEN_MAX_AGE = 60 * 60 * 24 * 30; // 30일
const SEEN_LIMIT = 100;
// 우리가 쓰는 값은 번호가 100개라도 2천 자를 넘지 않아요. 더 길면 앞부분만 읽어요.
const SEEN_TEXT_MAX = 2000;
// 번호 한 칸: 0으로 시작하지 않는 숫자(16자리까지, 그 안에서도 안전한 정수만)
const ID_TEXT = /^[1-9]\d{0,15}$/;

export function parseSeen(value: string | undefined | null): number[] {
  if (typeof value !== "string" || value === "") return [];
  let text = value;
  if (text.length > SEEN_TEXT_MAX) {
    // 자른 자리에 걸린 번호는 반쪽일 수 있어서 버려요
    const cut = text.lastIndexOf(".", SEEN_TEXT_MAX);
    text = cut > 0 ? text.slice(0, cut) : "";
  }
  const ids: number[] = [];
  for (const part of text.split(".")) {
    if (!ID_TEXT.test(part)) continue;
    const id = Number(part);
    if (!Number.isSafeInteger(id) || ids.includes(id)) continue;
    ids.push(id);
    if (ids.length === SEEN_LIMIT) break;
  }
  return ids;
}

// 방금 들어간 둥지를 맨 앞에 두고, 오래된 것부터 100개를 넘으면 버려요.
export function addSeen(ids: number[], id: number): number[] {
  return [id, ...ids.filter((x) => x !== id)].slice(0, SEEN_LIMIT);
}

export function formatSeen(ids: number[]): string {
  return ids.join(".");
}

// 쿠키 머리글("a=1; kiwoot_seen=3.2", 브라우저의 document.cookie)에서 이 쿠키의 값만(풀기 전 그대로).
// 없으면 빈 글이에요.
export function seenCookieRaw(cookieHeader: string | undefined | null): string {
  if (typeof cookieHeader !== "string") return "";
  const prefix = `${SEEN_COOKIE}=`;
  for (const part of cookieHeader.split(";")) {
    const p = part.trim();
    if (p.startsWith(prefix)) return p.slice(prefix.length);
  }
  return "";
}

// 쿠키 값 → 둥지 번호. % 표기가 깨져 있으면 풀지 않고 읽어요(번호가 아닌 칸은 버려져요).
export function parseSeenCookie(raw: string | undefined | null): number[] {
  if (typeof raw !== "string" || raw === "") return [];
  let text = raw;
  try {
    text = decodeURIComponent(raw);
  } catch {
    // 잘못된 % 표기는 그대로 둬요
  }
  return parseSeen(text);
}

// document.cookie에 넣는 한 줄(번호와 점뿐이라 따로 바꿔 쓸 글자가 없어요)
export function seenCookieLine(ids: number[]): string {
  return `${SEEN_COOKIE}=${formatSeen(ids)}; path=/; max-age=${SEEN_MAX_AGE}; samesite=lax`;
}

// '들어가 봄'을 지우는 한 줄(쓸 때와 같은 path라야 같은 쿠키로 알아봐요). 01 설정 창(SettingsPanel)이 써요.
export function seenClearLine(): string {
  return `${SEEN_COOKIE}=; path=/; max-age=0; samesite=lax`;
}
