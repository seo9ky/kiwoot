import "server-only";
import { cookies } from "next/headers";
import type { BoardEntry } from "@/components/BoardParts";
import { NestBoardCard } from "@/components/NestBoardCard";
import { isOpen, remainingText, serviceNow } from "@/lib/clock";
import { seoulDay, sortSectors } from "@/lib/board-filter";
import {
  listNestBoard,
  listSectorNames,
  type NestBoardItem,
  type Result,
} from "@/lib/nests";
import { postTime } from "@/lib/room";
import { parseSeen, SEEN_COOKIE } from "@/lib/seen";
import {
  agoLabel,
  remainingRatio,
  splitStories,
  storyRing,
} from "@/lib/stories";

// 08 둥지 목록과 14 닫힌 둥지 전체가 함께 쓰는 서버 쪽 준비: 둥지 카드와 검색 글, 섹터 62개.
// 08은 최근에 연 순서, 14(grid)는 최근에 닫힌 순서예요.
export async function loadBoard(grid: boolean): Promise<
  Result<{
    entries: BoardEntry[];
    items: NestBoardItem[];
    sectors: string[];
    today: string;
  }>
> {
  // 쿠키를 먼저 읽어 요청 때 그리는 화면으로 정해요(빌드 때 '지금'을 굳히지 않게).
  const jar = await cookies();
  const now = serviceNow();
  const [res, sectorNames] = await Promise.all([
    listNestBoard((n) => !isOpen(n.closesAt, n.closedAt, now)),
    listSectorNames(),
  ]);
  if (!res.ok) return res;

  const seen = new Set(parseSeen(jar.get(SEEN_COOKIE)?.value));
  // 04 스토리 줄과 같은 규칙: 닫힌 둥지는 닫힌 지 5일 안이면 '최근'
  const recent = new Set(
    Object.values(splitStories(res.data, now))
      .flat()
      .map((n) => n.id),
  );

  const items = [...res.data].sort(grid ? byClosed : byOpened);
  const entries: BoardEntry[] = items.map((n) => {
    const open = isOpen(n.closesAt, n.closedAt, now);
    const date = postTime(n.openedAt).split(" ")[0]; // "12/06"
    const [mm, dd] = date.split("/").map(Number);
    return {
      id: n.id,
      open,
      recent: recent.has(n.id),
      sectorNames: n.sectorNames,
      day: seoulDay(n.openedAt),
      keys: [
        n.country === "KR" ? "한국" : n.country === "US" ? "미국" : "",
        n.isDemo ? "시연용" : "",
        ...n.sectorNames,
        n.title,
        date,
        `${mm}월 ${dd}일`,
        open ? "열린" : "닫힌",
      ].join(" "),
      card: (
        <NestBoardCard
          nest={n}
          open={open}
          ago={agoLabel(n.openedAt, now)}
          left={open ? remainingText(n.closesAt, now) : null}
          ring={storyRing(open, seen.has(n.id))}
          ratio={open ? remainingRatio(n, now) : 0}
          grid={grid}
        />
      ),
    };
  });

  // 섹터 칩은 DB의 섹터 62개. 못 읽었으면 둥지에 나온 섹터만이라도 보여요.
  const sectors = sortSectors(
    sectorNames.length > 0
      ? sectorNames
      : res.data.flatMap((n) => n.sectorNames),
  );

  return {
    ok: true,
    data: {
      entries,
      items,
      sectors,
      today: seoulDay(now.toISOString()),
    },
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
