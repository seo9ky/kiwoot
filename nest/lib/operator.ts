import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

// 운영자 들어오기: 석이만 아는 암호(OPERATOR_PASSCODE, Vercel 비밀 값)로 들어와요.
// 쿠키에는 암호가 아니라 '끝나는 시각.서명'을 넣어요. 서명은 암호로 만들어 서버만 확인할 수 있어요.
// 끝나는 시각이 지나면 쿠키 값을 가지고 있어도 들어오지 못해요. 암호를 바꾸면 들어와 있던 쿠키가 모두 풀려요.
export const OPERATOR_COOKIE = "kiwoot_operator";
export const OPERATOR_COOKIE_MAX_AGE = 60 * 60 * 12; // 12시간

const SIGN_LABEL = "kiwoot-operator-v2";
const COMPARE_KEY = "kiwoot-operator-compare";

function passcode(): string | null {
  const value = process.env.OPERATOR_PASSCODE?.trim();
  return value ? value : null;
}

export function operatorConfigured(): boolean {
  return passcode() !== null;
}

function sign(code: string, expires: number): string {
  return createHmac("sha256", code)
    .update(`${SIGN_LABEL}:${expires}`)
    .digest("hex");
}

// 새 쿠키 값. 들어올 때마다 새로 만들어요.
export function operatorToken(): string | null {
  const code = passcode();
  if (!code) return null;
  const expires = Math.floor(Date.now() / 1000) + OPERATOR_COOKIE_MAX_AGE;
  return `${expires}.${sign(code, expires)}`;
}

// 길이가 달라도 걸리는 시간이 같게, 두 글을 같은 길이의 해시로 바꿔 견줘요.
function sameText(a: string, b: string): boolean {
  const x = createHmac("sha256", COMPARE_KEY).update(a).digest();
  const y = createHmac("sha256", COMPARE_KEY).update(b).digest();
  return timingSafeEqual(x, y);
}

export function passcodeMatches(input: string): boolean {
  const code = passcode();
  return code !== null && sameText(input.trim(), code);
}

export async function isOperator(): Promise<boolean> {
  const code = passcode();
  if (!code) return false;
  const value = (await cookies()).get(OPERATOR_COOKIE)?.value ?? "";
  const dot = value.indexOf(".");
  if (dot <= 0) return false;
  const expires = Number(value.slice(0, dot));
  const now = Math.floor(Date.now() / 1000);
  // 끝난 쿠키, 12시간보다 먼 시각을 적은 쿠키는 받지 않아요.
  if (!Number.isSafeInteger(expires) || expires <= now) return false;
  if (expires > now + OPERATOR_COOKIE_MAX_AGE + 60) return false;
  return sameText(value.slice(dot + 1), sign(code, expires));
}
