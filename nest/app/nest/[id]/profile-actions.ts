"use server";

import { getSupabase } from "@/lib/supabase";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { ensureProfileFor, type ProfileResult } from "@/lib/profile-server";

// 투표 전에 부르는 프로필 준비. 닉네임을 둥지 지킴이 규칙으로 본 뒤에만 프로필을 만들어요.
// 돌려주는 nickname이 DB의 실제 이름이에요(겹치면 #숫자가 붙어요). 화면은 이 이름으로 잠가요.
export async function prepareProfile(input: {
  accessToken: string;
  nickname: string;
}): Promise<ProfileResult | { ok: false; code: "no_config" | "not_signed_in" }> {
  const pub = getSupabase();
  const admin = getSupabaseAdmin();
  if (!pub || !admin) return { ok: false, code: "no_config" };
  if (typeof input.nickname !== "string" || typeof input.accessToken !== "string")
    return { ok: false, code: "error" };
  const { data: auth, error } = await pub.auth.getUser(input.accessToken);
  if (error || !auth.user) return { ok: false, code: "not_signed_in" };
  return ensureProfileFor(admin, auth.user.id, input.nickname);
}
