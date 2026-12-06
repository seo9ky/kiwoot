import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

// 운영자 들어오기: 석이만 아는 암호(OPERATOR_PASSCODE, Vercel 비밀 값)로 들어와요.
// 쿠키에는 암호가 아니라 암호로 만든 서명만 넣어요. 암호를 바꾸면 들어와 있던 쿠키가 모두 풀려요.
export const OPERATOR_COOKIE = "kiwoot_operator";
export const OPERATOR_COOKIE_MAX_AGE = 60 * 60 * 12; // 12시간

function passcode(): string | null {
  const value = process.env.OPERATOR_PASSCODE?.trim();
  return value ? value : null;
}

export function operatorConfigured(): boolean {
  return passcode() !== null;
}

export function operatorToken(): string | null {
  const code = passcode();
  if (!code) return null;
  return createHmac("sha256", code).update("kiwoot-operator-v1").digest("hex");
}

function sameText(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function passcodeMatches(input: string): boolean {
  const code = passcode();
  return code !== null && sameText(input.trim(), code);
}

export async function isOperator(): Promise<boolean> {
  const expected = operatorToken();
  if (!expected) return false;
  const value = (await cookies()).get(OPERATOR_COOKIE)?.value;
  return Boolean(value) && sameText(value as string, expected);
}
