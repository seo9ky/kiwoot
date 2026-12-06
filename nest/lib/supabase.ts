import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// 서버에서 공개용 키(publishable key)로 읽기만 해요. 권한은 DB의 RLS가 정해요.
// 키 값은 석이가 Vercel 환경 변수와 nest/.env.local에 넣어요(이름은 저장소 맨 위 .env.example).
export function getSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}
