import "server-only";
import { getSupabase } from "./supabase";
import { toTallyRows, type TallyRow } from "./tally";

// 닫힌 둥지의 투표 결과(vote_tally)를 서버에서 미리 읽어요. 07이 처음부터 표 수를 보여 주게요.
// 서버는 로그인 없이 읽어서 '내 표'(mine)는 비어 있어요. 브라우저에 로그인이 있으면 다시 읽어 채워요.
// 못 읽으면 null(화면은 브라우저에서 다시 읽어요).
export async function readTally(nestId: number): Promise<TallyRow[] | null> {
  const db = getSupabase();
  if (!db) return null;
  const { data, error } = await db.rpc("vote_tally", { p_nest_id: nestId });
  if (error) return null;
  return toTallyRows(data);
}
