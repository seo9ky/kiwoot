// 둥지 지킴이 설정값(DB app_settings 'keeper', DB 변경 42번)을 서버에서 읽어요.
// 채팅마다 부르지 않게 30초 동안 기억해요. 42번 전이거나 못 읽으면 선거 기간은 꺼진 것으로 봐요.
import type { getSupabaseAdmin } from "@/lib/supabase-admin";

type Admin = NonNullable<ReturnType<typeof getSupabaseAdmin>>;

const KEEP_MS = 30_000;
let cache: { at: number; election: boolean } | null = null;

export async function keeperElection(admin: Admin): Promise<boolean> {
  if (cache && Date.now() - cache.at < KEEP_MS) return cache.election;
  const { data, error } = await admin.rpc("keeper_settings");
  const election =
    !error &&
    data !== null &&
    typeof data === "object" &&
    (data as { election?: unknown }).election === true;
  cache = { at: Date.now(), election };
  return election;
}

// 운영자가 설정을 바꾼 뒤 바로 쓰게 기억을 비워요(같은 서버 함수 안에서만 효과가 있어요).
export function forgetKeeperSettings() {
  cache = null;
}
