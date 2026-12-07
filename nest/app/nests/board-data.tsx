import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { BoardEntry } from "@/components/BoardParts";
import { NestBoxCard } from "@/components/NestBoxCard";
import { isOpen, serviceNow } from "@/lib/clock";
import { seoulDay, sortSectors } from "@/lib/board-filter";
import {
  listNestBoard,
  listSectorNames,
  nestLikes,
  type NestBoardItem,
  type Result,
} from "@/lib/nests";
import { postTime } from "@/lib/room";
import { parseSeen, SEEN_COOKIE } from "@/lib/seen";
import { readTally } from "@/lib/votes";
import { storyRing } from "@/lib/stories";

// 08 둥지 보관함(12/8 석이 요청, 설문 시안): 닫힌 둥지만, 최근에 닫힌 순서. 열린 둥지는 04 스토리 줄에서 들어가요.
// 카드마다 투표 결과(vote_tally)와 하트 수(nest_like_info)를 서버에서 미리 읽어요.
export async function loadBox(): Promise<
  Result<{ entries: BoardEntry[]; sectors: string[]; today: string }>
> {
  const jar = await cookies();
  await connection();
  const now = serviceNow();
  const [res, sectorNames] = await Promise.all([
    listNestBoard((n) => !isOpen(n.closesAt, n.closedAt, now)),
    listSectorNames(),
  ]);
  if (!res.ok) return res;

  const seen = new Set(parseSeen(jar.get(SEEN_COOKIE)?.value));
  const closed = res.data
    .filter((n) => !isOpen(n.closesAt, n.closedAt, now))
    .sort(byClosed);
  const ids = closed.map((n) => n.id);
  const [tallies, likes] = await Promise.all([
    Promise.all(ids.map((id) => readTally(id))),
    nestLikes(ids),
  ]);

  const entries: BoardEntry[] = closed.map((n, i) => ({
    id: n.id,
    open: false,
    recent: true,
    sectorNames: n.sectorNames,
    day: seoulDay(n.openedAt),
    keys: [
      n.country === "KR" ? "한국" : n.country === "US" ? "미국" : "",
      n.isDemo ? "시연용" : "",
      ...n.sectorNames,
      n.title,
      "닫힌",
    ]
      .join(" ")
      .toLowerCase(),
    card: (
      <NestBoxCard
        nest={n}
        when={postTime(n.openedAt)}
        ring={storyRing(false, seen.has(n.id))}
        tally={tallies[i]}
        likes={likes.get(n.id) ?? null}
      />
    ),
  }));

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

// 최근에 연 순서(08) · 최근에 닫힌 순서(14)
export function byOpened(a: NestBoardItem, b: NestBoardItem): number {
  return new Date(b.openedAt).getTime() - new Date(a.openedAt).getTime();
}

export function byClosed(a: NestBoardItem, b: NestBoardItem): number {
  const t = (n: NestBoardItem) => new Date(n.closedAt ?? n.closesAt).getTime();
  return t(b) - t(a) || byOpened(a, b);
}
