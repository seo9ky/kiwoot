import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// 비밀 키로 붙는 서버 전용 연결. 채팅 저장(post_chat)과 채널로 내보내기에만 써요.
// 값은 석이가 Vercel 환경 변수에 넣어요(SUPABASE_SECRET_KEY). 브라우저로 나가면 안 돼요.
let admin: SupabaseClient | null | undefined;

export function getSupabaseAdmin(): SupabaseClient | null {
  if (admin !== undefined) return admin;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // 붙여 넣을 때 딸려 온 줄바꿈·띄어쓰기는 빼요.
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  admin =
    url && key
      ? createClient(url, key, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : null;
  return admin;
}
