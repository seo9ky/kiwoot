"use server";

import { getSupabase } from "@/lib/supabase";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { checkNickname } from "@/lib/keeper/rules";
import { ensureProfileFor } from "@/lib/profile-server";
import { isFaceKey } from "@/lib/room";
import type { NicknameCode } from "@/lib/nickname-text";

// 커뮤니티 가입(12/7 석이 요청, 가안). 닉네임은 서버가 둥지 지킴이 규칙으로 본 뒤에만 프로필이 돼요.

export type NickCheck =
  | { ok: true; nickname: string }
  | { ok: false; code: NicknameCode | "nickname_taken" | "error" };

// 가입 2단계: 입력하는 동안 쓸 수 있는 닉네임인지 봐요(프로필은 만들지 않아요).
export async function checkJoinNickname(raw: string): Promise<NickCheck> {
  if (typeof raw !== "string" || raw.length > 100) return { ok: false, code: "error" };
  const checked = checkNickname(raw);
  if (!checked.ok) return checked;
  // 겹치는 이름은 공개용 키로 봐요(12/11). profiles는 누구나 읽는 표(RLS '누구나 읽기')이고, 비밀 키 역할(service_role)에는
  // 이 표를 읽는 권한이 없어서 예전에는 오류로 늘 건너뛰었어요(가입은 되고 DB가 이름 뒤에 #숫자를 붙였어요).
  const pub = getSupabase();
  if (pub) {
    const { data, error } = await pub
      .from("profiles")
      .select("id")
      .eq("nickname", checked.nickname)
      .limit(1);
    if (!error && data && data.length > 0) return { ok: false, code: "nickname_taken" };
  }
  return { ok: true, nickname: checked.nickname };
}

export type JoinResult =
  | { ok: true; nickname: string; avatar: string | null }
  | {
      ok: false;
      code:
        | NicknameCode
        | "no_config"
        | "not_signed_in"
        | "bad_avatar"
        | "not_ready"
        | "error";
    };

// 가입 5단계 '확인': 프로필을 만들고(이미 있으면 그 닉네임 그대로) 고른 그림과 가입 시각을 남겨요.
// 그림은 고르지 않아도 돼요(avatar null, 12/10 석이 요청). 그러면 DB의 그림 칸은 그대로이고 화면은 기본 그림이에요(DB 변경 39번).
export async function joinCommunity(input: {
  accessToken: string;
  nickname: string;
  avatar: string | null;
}): Promise<JoinResult> {
  const pub = getSupabase();
  const admin = getSupabaseAdmin();
  if (!pub || !admin) return { ok: false, code: "no_config" };
  if (typeof input.accessToken !== "string" || typeof input.nickname !== "string")
    return { ok: false, code: "error" };
  if (input.avatar !== null && !isFaceKey(input.avatar)) return { ok: false, code: "bad_avatar" };
  const { data: auth, error } = await pub.auth.getUser(input.accessToken);
  if (error || !auth.user) return { ok: false, code: "not_signed_in" };

  const profile = await ensureProfileFor(admin, auth.user.id, input.nickname);
  if (!profile.ok) return profile;

  const joined = await admin.rpc("join_community", {
    p_user_id: auth.user.id,
    p_avatar: input.avatar,
  });
  if (joined.error?.code === "PGRST202" || joined.error?.code === "42883")
    return { ok: false, code: "not_ready" };
  const row = joined.data as { ok: boolean; nickname?: string; avatar?: string; code?: string } | null;
  if (joined.error || !row?.ok || !row.nickname)
    return { ok: false, code: row?.code === "bad_avatar" ? "bad_avatar" : "error" };
  return { ok: true, nickname: row.nickname, avatar: isFaceKey(row.avatar) ? row.avatar : null };
}
