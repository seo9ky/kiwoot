import { ensureSignedIn, getSupabaseBrowser } from "./supabase-browser";

// 둥지 스크랩을 DB에도 남겨요(set_nest_scrap, DB 변경 36번). 브라우저에서만 불러요.
// 브라우저 표시(lib/marks.ts)는 그대로 두고 같이 써요: 08 조회의 '스크랩한 둥지만' · 프로필 '최근활동'이 그것을 읽어요.
// DB에 남기면 스크랩 수를 DB가 세요(화면은 브라우저에서 세지 않아요). 하트(set_nest_like)처럼 익명 로그인이 필요해요.
// 못 남기면 ok: false(화면은 수를 바꾸지 않아요).
export type ScrapResult =
  | { ok: true; scrapped: boolean; scraps: number }
  | { ok: false; code: string };

export async function saveScrap(
  nestId: number,
  on: boolean,
): Promise<ScrapResult> {
  const db = getSupabaseBrowser();
  if (!db) return { ok: false, code: "no_config" };
  try {
    const token = await ensureSignedIn(db);
    if (!token) return { ok: false, code: "not_signed_in" };
    const { data, error } = await db.rpc("set_nest_scrap", {
      p_nest_id: nestId,
      p_on: on,
    });
    const res = data as {
      ok: boolean;
      code?: string;
      scrapped?: boolean;
      scraps?: number | string;
    } | null;
    if (error || !res) return { ok: false, code: error?.code ?? "error" };
    if (!res.ok) return { ok: false, code: res.code ?? "error" };
    const scraps = Number(res.scraps);
    if (!Number.isFinite(scraps)) return { ok: false, code: "error" };
    return { ok: true, scrapped: Boolean(res.scrapped), scraps };
  } catch {
    return { ok: false, code: "error" };
  }
}
