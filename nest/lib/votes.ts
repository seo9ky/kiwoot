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

// 08 둥지 보관함: 둥지 여럿의 투표 결과를 한 번에(vote_tally_many, DB 변경 33번). 둥지가 수백 개라
// 둥지마다 부르면 요청이 수백 번 가요. 33번 전이면(함수 없음) 예전처럼 둥지마다 읽어요.
// 돌려주는 값은 ids와 같은 순서이고, 못 읽은 둥지는 null이에요. 한 번에 읽으면 표가 있는 줄만 와요.
// 그래서 08 카드는 줄이 없는 종목을 0표로 봐요(NestBoxCard).
// 표가 있는 줄도 1,000줄(한 번 응답 한도)을 넘어요(12/9 닫힌 둥지에 가상 이용자 투표를 채운 뒤 수천 줄).
// 12/10: 둥지 332개를 한 번에 세고 전체 줄 수(count)까지 받으면 DB 제한 시간(약 8초)을 넘겨 실패했고,
// 그때마다 둥지마다 읽는 길(332번)로 빠져 08이 100초 넘게 걸렸어요. 그래서 둥지를 30개씩 묶어
// 동시에 읽어요(묶음 하나는 1,000줄 아래라 한 번에 와요). 1,000줄이 꽉 차면 그 묶음만 이어 읽어요.
// 한 묶음이라도 못 읽으면 일부 둥지만 '표 없음'이 되지 않게 모두 '불러오지 못함'(null)으로 둬요.
const TALLY_PAGE = 1000;
const TALLY_CHUNK = 30;

export async function readTallies(
  ids: number[],
): Promise<(TallyRow[] | null)[]> {
  const db = getSupabase();
  if (!db) return ids.map(() => null);
  if (ids.length === 0) return [];
  const readChunk = async (
    chunk: number[],
  ): Promise<{ nest_id: number }[] | "missing" | null> => {
    const out: { nest_id: number }[] = [];
    for (let from = 0; ; from += TALLY_PAGE) {
      const { data, error } = await db
        .rpc("vote_tally_many", { p_nest_ids: chunk })
        .order("nest_id")
        .order("stock_id")
        .range(from, from + TALLY_PAGE - 1);
      // 33번 전(함수 없음)이면 예전처럼 둥지마다 읽어요.
      if (error) return error.code === "PGRST202" ? "missing" : null;
      const rows = (data ?? []) as { nest_id: number }[];
      out.push(...rows);
      if (rows.length < TALLY_PAGE) return out;
    }
  };
  const chunks: number[][] = [];
  for (let i = 0; i < ids.length; i += TALLY_CHUNK)
    chunks.push(ids.slice(i, i + TALLY_CHUNK));
  const results = await Promise.all(chunks.map(readChunk));
  if (results.includes("missing"))
    return Promise.all(ids.map((id) => readTally(id)));
  if (results.some((r) => r === null)) return ids.map(() => null);
  const rows = (results as { nest_id: number }[][]).flat();
  const byNest = new Map<number, unknown[]>(ids.map((id) => [id, []]));
  for (const r of rows) {
    byNest.get(Number(r.nest_id))?.push(r);
  }
  return ids.map((id) => toTallyRows(byNest.get(id) ?? []));
}
