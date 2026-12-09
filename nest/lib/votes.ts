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
// 종목 줄 읽기(lib/nests.ts readBoardSignals)처럼 첫 쪽에서 전체 줄 수를 받고, 받은 크기만큼씩 이어 읽어요.
const TALLY_PAGE = 1000;

export async function readTallies(
  ids: number[],
): Promise<(TallyRow[] | null)[]> {
  const db = getSupabase();
  if (!db) return ids.map(() => null);
  if (ids.length === 0) return [];
  const page = (from: number, to: number, count: boolean) =>
    db
      .rpc(
        "vote_tally_many",
        { p_nest_ids: ids },
        count ? { count: "exact" } : undefined,
      )
      .order("nest_id")
      .order("stock_id")
      .range(from, to);
  const first = await page(0, TALLY_PAGE - 1, true);
  if (first.error) return Promise.all(ids.map((id) => readTally(id)));
  const rows = [...((first.data ?? []) as { nest_id: number }[])];
  const total = first.count ?? rows.length;
  const step = rows.length;
  if (step > 0 && step < total) {
    const rest: ReturnType<typeof page>[] = [];
    for (let from = step; from < total; from += step)
      rest.push(page(from, from + step - 1, false));
    for (const r of await Promise.all(rest)) {
      // 중간 쪽을 못 읽으면 일부 둥지만 '표 없음'이 되지 않게 모두 '불러오지 못함'으로 둬요.
      if (r.error) return ids.map(() => null);
      rows.push(...((r.data ?? []) as { nest_id: number }[]));
    }
  }
  const byNest = new Map<number, unknown[]>(ids.map((id) => [id, []]));
  for (const r of rows) {
    byNest.get(Number(r.nest_id))?.push(r);
  }
  return ids.map((id) => toTallyRows(byNest.get(id) ?? []));
}
