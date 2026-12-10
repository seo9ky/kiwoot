import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { BoardEntry } from "@/components/BoardParts";
import { NestBoxCard } from "@/components/NestBoxCard";
import { BOX_STOCKS } from "@/lib/cases";
import { isOpen, serviceNow } from "@/lib/clock";
import { seoulDay, sortSectors } from "@/lib/board-filter";
import {
  boardStocksFor,
  listNests,
  listSectorNames,
  nestLikes,
  nestScraps,
  type NestBoardItem,
  type Result,
} from "@/lib/nests";
import { postTime } from "@/lib/room";
import { parseSeen, SEEN_COOKIE } from "@/lib/seen";
import { closedFacts, readClosedFacts, type ClosedFacts } from "./closed-facts";
import type { TallyRow } from "@/lib/tally";
import { storyRing } from "@/lib/stories";

// 08 둥지 보관함(12/8 석이 요청, 설문 시안): 닫힌 둥지만, 최근에 닫힌 순서. 열린 둥지는 04 스토리 줄에서 들어가요.
// 다만 스크랩해 둔 열린 둥지는 '스크랩한 둥지만'을 켰을 때 맨 앞에 같이 보여요(12/9 동동 요청, 석이 확인 필요).
// 카드마다 투표 결과(vote_tally)와 하트 수(nest_like_many), 스크랩 수(nest_scrap_many)를 서버에서 미리 읽어요.
// 닫힌 둥지의 종목 신호 · 투표 결과는 바뀌지 않아 서버가 기억해 둔 값을 써요(12/10, closed-facts.ts).
// 참여자 · 모이 수는 12/10 석이 요청으로 카드에서 빼서 읽지 않아요. '내가 누른 하트'는 브라우저가 읽어요(BoardParts의 useMyLikes).
export async function loadBox(): Promise<
  Result<{ entries: BoardEntry[]; sectors: string[]; today: string }>
> {
  const jar = await cookies();
  await connection();
  const now = serviceNow();
  const [base, sectorNames] = await Promise.all([
    listNests("none"),
    listSectorNames(),
  ]);
  if (!base.ok) return base;
  const isClosed = (n: { closesAt: string; closedAt: string | null }) =>
    !isOpen(n.closesAt, n.closedAt, now);
  const closedIds = base.data
    .filter(isClosed)
    .map((n) => n.id)
    .sort((a, b) => a - b);
  const openIds = base.data.filter((n) => !isClosed(n)).map((n) => n.id);
  const [facts, openStocks] = await Promise.all([
    closedFactsOrRead(closedIds),
    boardStocksFor(openIds),
  ]);
  if (!facts || !openStocks) return { ok: false, reason: "error" };
  const stocksOf = (id: number) =>
    facts.stocks.get(id) ??
    openStocks.get(id) ?? { topStocks: [], stockCount: 0 };
  const res = {
    data: base.data.map(
      (n): NestBoardItem => ({ ...n, ...stocksOf(n.id) }),
    ),
  };
  const tallyOf = new Map(closedIds.map((id, i) => [id, facts.tallies[i]]));

  const seen = new Set(parseSeen(jar.get(SEEN_COOKIE)?.value));
  // 관련 종목이 0개인 둥지는 보관함에서 빼요(12/10 석이). 섹터에 비슷한 과거 발언이 없어 종목 줄이 하나도
  // 없는 둥지예요(12/9 '종목 0개면 열지 않음' 규칙 전에 열린 11 · 13 · 17번). 데이터는 지우지 않아요.
  const hasStocks = (n: NestBoardItem) => n.stockCount > 0;
  const closed = res.data
    .filter((n) => !isOpen(n.closesAt, n.closedAt, now))
    .filter(hasStocks)
    .sort(byClosed);
  // 열린 둥지는 '스크랩한 둥지만'을 켰을 때 스크랩해 둔 것만 보여요(12/9 동동 요청, BoardParts.tsx).
  // 열린 둥지의 투표 결과는 읽지 않아요(투표하기 전에 남의 표를 보여 주지 않는 원칙).
  const open = res.data
    .filter((n) => isOpen(n.closesAt, n.closedAt, now))
    .filter(hasStocks)
    .sort(byOpened);
  const ids = closed.map((n) => n.id);
  const allIds = [...open.map((n) => n.id), ...ids];
  const tallies = ids.map((id) => tallyOf.get(id) ?? null);
  const [likes, scraps] = await Promise.all([
    nestLikes(allIds),
    nestScraps(allIds),
  ]);

  const openEntries: BoardEntry[] = open.map((n) => ({
    id: n.id,
    open: true,
    recent: true,
    sectorNames: n.sectorNames,
    day: seoulDay(n.openedAt),
    scraps: scraps.get(n.id) ?? null,
    likes: likes.get(n.id) ?? null,
    keys: [
      n.country === "KR" ? "한국" : n.country === "US" ? "미국" : "",
      ...n.sectorNames,
      n.title,
      "열린",
    ]
      .join(" ")
      .toLowerCase(),
    card: (
      <NestBoxCard
        nest={slim(n)}
        open
        when={postTime(n.openedAt)}
        ring={storyRing(true, seen.has(n.id))}
        tally={null}
        likes={likes.get(n.id) ?? null}
      />
    ),
  }));
  const closedEntries: BoardEntry[] = closed.map((n, i) => ({
    id: n.id,
    open: false,
    recent: true,
    sectorNames: n.sectorNames,
    day: seoulDay(n.openedAt),
    scraps: scraps.get(n.id) ?? null,
    likes: likes.get(n.id) ?? null,
    keys: [
      n.country === "KR" ? "한국" : n.country === "US" ? "미국" : "",
      ...n.sectorNames,
      n.title,
      "닫힌",
    ]
      .join(" ")
      .toLowerCase(),
    card: (
      <NestBoxCard
        nest={slim(n)}
        when={postTime(n.openedAt)}
        ring={storyRing(false, seen.has(n.id))}
        tally={shownTally(n, tallies[i])}
        likes={likes.get(n.id) ?? null}
      />
    ),
  }));

  const entries = [...openEntries, ...closedEntries];

  const sectors = sortSectors(
    sectorNames.length > 0
      ? sectorNames
      : res.data.flatMap((n) => n.sectorNames),
  );
  return {
    ok: true,
    data: { entries, sectors, today: seoulDay(now.toISOString()) },
  };
}

// 닫힌 둥지의 신호 · 투표 결과: 기억해 둔 값이 있으면 그것을, 기억 칸을 못 쓰면 DB에서 바로 읽어요.
async function closedFactsOrRead(ids: number[]): Promise<ClosedFacts | null> {
  try {
    return await closedFacts(ids);
  } catch {
    try {
      return await readClosedFacts(ids);
    } catch {
      return null;
    }
  }
}

// 카드는 브라우저 부품이라 넘기는 값이 그대로 페이지에 실려요(12/10). 카드가 쓰는 것만 남겨요:
// 보이는 2종목, 그 종목의 투표 결과. 원 안 그림 · 한 줄 요약은 넘기지 않아요(그림은 /nest-thumb/<id>).
function slim(n: NestBoardItem): NestBoardItem {
  return {
    ...n,
    oneLine: null,
    thumbnailSvg: null,
    topStocks: n.topStocks.slice(0, BOX_STOCKS),
  };
}

function shownTally(
  n: NestBoardItem,
  rows: TallyRow[] | null,
): TallyRow[] | null {
  if (!rows) return null;
  const ids = new Set(n.topStocks.slice(0, BOX_STOCKS).map((s) => s.stockId));
  return rows.filter((r) => ids.has(r.stockId));
}

// 최근에 연 순서(08) · 최근에 닫힌 순서(14)
export function byOpened(a: NestBoardItem, b: NestBoardItem): number {
  return new Date(b.openedAt).getTime() - new Date(a.openedAt).getTime();
}

export function byClosed(a: NestBoardItem, b: NestBoardItem): number {
  const t = (n: NestBoardItem) => new Date(n.closedAt ?? n.closesAt).getTime();
  return t(b) - t(a) || byOpened(a, b);
}
