import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { boardStocksFor, type BoardStocks } from "@/lib/nests";
import { readTallies } from "@/lib/votes";
import type { TallyRow } from "@/lib/tally";

// 08 둥지 보관함: 닫힌 둥지의 종목 신호와 투표 결과를 서버가 기억해 둬요(12/10 석이 요청).
// 닫힌 둥지에서는 투표가 막혀 있고, 신호는 둥지를 열 때 계산한 값이라 바뀌지 않아요. 활동 엔진도 닫힌 둥지를
// 건드리지 않아요(12/10부터). 그래서 방문마다 DB를 부르지 않게 해요. 전에는 한 번 열 때 DB 요청이 25개쯤이라,
// DB가 잠깐 밀리는 1~2분(무료 요금제, 가상 이용자 활동과 겹칠 때) 사이에 열면 10~15초를 기다렸어요.
// - 하트 · 스크랩 수는 여기 넣지 않아요. 이용자가 누르면 바로 바뀌어야 해서 지금처럼 방문마다 읽어요.
// - 서버 여러 대가 같이 쓰게 원격 캐시(use cache: remote)에 둬요. 닫힌 둥지 목록이 바뀌면(새로 닫힘) 새로 읽어요.
// - 한 시간마다 뒤에서 다시 읽어요(cacheLife 'hours'). 관리자가 닫힌 둥지에 가상 표를 채우면(crowd:backfill)
//   늦어도 한 시간 안에 보여요. 새 배포를 해도 처음부터 다시 읽어요.
// - 못 읽으면 기억하지 않게 오류를 던지고, 부르는 쪽이 DB에서 바로 읽어요.
export type ClosedFacts = {
  stocks: Map<number, BoardStocks>;
  tallies: (TallyRow[] | null)[];
};

export async function closedFacts(ids: number[]): Promise<ClosedFacts> {
  "use cache: remote";
  cacheLife("hours");
  cacheTag("closed-box");
  return readClosedFacts(ids);
}

export async function readClosedFacts(ids: number[]): Promise<ClosedFacts> {
  const [stocks, tallies] = await Promise.all([
    boardStocksFor(ids),
    readTallies(ids),
  ]);
  if (!stocks) throw new Error("closed-facts: signals");
  if (ids.length > 0 && tallies.every((t) => t === null))
    throw new Error("closed-facts: tallies");
  return { stocks, tallies };
}
