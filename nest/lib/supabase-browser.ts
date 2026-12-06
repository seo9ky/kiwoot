"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// 브라우저용 연결(공개 값만). 로그인 상태는 이 브라우저에 남아요.
let browser: SupabaseClient | null | undefined;

export function getSupabaseBrowser(): SupabaseClient | null {
  if (browser !== undefined) return browser;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  browser = url && key ? createClient(url, key) : null;
  return browser;
}

// 시연용 로그인: 가입 없이 익명 계정으로 들어와요(Supabase 익명 로그인).
// 실제 서비스의 로그인(영웅문 연동)은 만들지 않아요.
export async function ensureSignedIn(
  db: SupabaseClient,
): Promise<string | null> {
  const { data } = await db.auth.getSession();
  if (data.session) return data.session.access_token;
  const { data: signed, error } = await db.auth.signInAnonymously();
  if (error || !signed.session) return null;
  return signed.session.access_token;
}
