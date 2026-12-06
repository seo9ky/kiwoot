import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { checkNickname } from "@/lib/keeper/rules";
import type { NicknameCode } from "@/lib/nickname-text";

// 프로필(닉네임) 만들기: 서버만 해요. 채팅 보내기(sendChat)와 투표 전 준비(prepareProfile)가 같이 써요.
// 1 이미 프로필이 있으면 그 이름을 돌려줘요(새 이름은 보지 않아요. 닉네임은 처음 한 번 정해요).
// 2 없으면 둥지 지킴이 규칙으로 닉네임을 보고, 통과하면 만들어요(DB가 겹치는 이름 뒤에 #숫자를 붙여요).
// DB 변경 20번(prepare_profile)이 아직 없으면 규칙만 보고 통과한 이름을 돌려줘요(프로필은 post_chat이 만들어요).
export type ProfileResult =
  | { ok: true; nickname: string; created: boolean }
  | { ok: false; code: NicknameCode | "error" };

type PrepareRow = {
  ok: boolean;
  exists: boolean;
  created: boolean;
  nickname: string | null;
};

function missingFunction(error: { code?: string } | null): boolean {
  return error?.code === "PGRST202" || error?.code === "42883";
}

export async function ensureProfileFor(
  admin: SupabaseClient,
  userId: string,
  nickname: string,
): Promise<ProfileResult> {
  const first = await admin.rpc("prepare_profile", {
    p_user_id: userId,
    p_nickname: null,
  });
  if (missingFunction(first.error)) {
    const checked = checkNickname(nickname);
    return checked.ok
      ? { ok: true, nickname: checked.nickname, created: false }
      : checked;
  }
  if (first.error || !first.data) return { ok: false, code: "error" };
  const have = first.data as PrepareRow;
  if (have.exists && have.nickname)
    return { ok: true, nickname: have.nickname, created: false };

  const checked = checkNickname(nickname);
  if (!checked.ok) return checked;
  const made = await admin.rpc("prepare_profile", {
    p_user_id: userId,
    p_nickname: checked.nickname,
  });
  const row = made.data as PrepareRow | null;
  if (made.error || !row?.nickname) return { ok: false, code: "error" };
  return { ok: true, nickname: row.nickname, created: row.created };
}
