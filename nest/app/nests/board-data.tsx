import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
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
import { parseSeen, SEEN_COOKIE } from "@/lib/seen";
import {
  agoLabel,
  remainingRatio,
  splitStories,
  storyRing,
} from "@/lib/stories";

// 08 둥지 목록과 14 닫힌 둥지 전체가 함께 쓰는 서버 쪽 준비: 둥지 카드와 검색 글, 섹터 62개.
// 08은 최근에 연 순서이고 카드의 'N분 전'은 열린 뒤 지난 시간,
// 14(grid)는 최근에 닫힌 순서이고 'N일 전'은 닫힌 뒤 지난 시간이에요.
export async function loadBoard(grid: boolean): Promise<
  Result<{
    entries: BoardEntry[];
    items: NestBoardItem[];
    sectors: string[];
    today: string;
  }>
> {
  // 요청이 온 뒤에 '지금'을 읽어요. 쿠키만으로는 미리 그리기(바로 이동 검사)에서 시각이 굳을 수 있어
  // connection()까지 기다려요(Next 16 'blocking-prerender-current-time').
  const jar = await cookies();
  await connection();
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
    return {
      id: n.id,
      open,
      recent: recent.has(n.id),
      sectorNames: n.sectorNames,
      // 날짜 검색("12/6", "12월 6일")은 이 날과 맞춰요(lib/board-filter.ts matchesSearch).
      day: seoulDay(n.openedAt),
      keys: [
        n.country === "KR" ? "한국" : n.country === "US" ? "미국" : "",
        n.isDemo ? "시연용" : "",
        ...n.sectorNames,
        n.title,
        open ? "열린" : "닫힌",
      ]
        .join(" ")
        .toLowerCase(),
      card: (
        <NestBoardCard
          nest={n}
          open={open}
          ago={agoLabel(
            grid && !open ? (n.closedAt ?? n.closesAt) : n.openedAt,
            now,
          )}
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
