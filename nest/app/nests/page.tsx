import { cookies } from "next/headers";
import { Suspense } from "react";
import {
  BoardHeader,
  NestBoard,
  type BoardEntry,
} from "@/components/NestBoard";
import { NestBoardCard } from "@/components/NestBoardCard";
import { DbNotice } from "@/components/Notice";
import { isOpen, remainingText, serviceNow } from "@/lib/clock";
import { seoulDay, sortSectors } from "@/lib/board-filter";
import { listNestBoard, listSectorNames } from "@/lib/nests";
import { postTime } from "@/lib/room";
import { parseSeen, SEEN_COOKIE } from "@/lib/seen";
import { agoLabel, remainingRatio, storyRing } from "@/lib/stories";

// 08 둥지 목록(피그마 08, 12/6). 04 키웃키웃 카드의 목록 아이콘에서 와요.
// 열린 둥지 줄 · 닫힌 둥지 줄을 좌우로 밀어 보고, 카드를 누르면 그 둥지(05 · 07)로 가요.
// 검색창 옆 버튼은 조회 조건(09 · 10 · 11), 스크랩만 켜면 13 '스크랩한 둥지'예요.
export default function NestsPage() {
  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-[#f4f1ff] pt-[env(safe-area-inset-top)] pb-[calc(env(safe-area-inset-bottom)+24px)]">
      <Suspense
        fallback={
          <>
            <BoardHeader />
            <p className="px-[20px] py-6 text-sm text-zinc-400">
              둥지를 불러오는 중…
            </p>
          </>
        }
      >
        <Board />
      </Suspense>
    </main>
  );
}

async function Board() {
  // 쿠키를 먼저 읽어 요청 때 그리는 화면으로 정해요(빌드 때 '지금'을 굳히지 않게).
  const jar = await cookies();
  const now = serviceNow();
  const [res, sectorNames] = await Promise.all([
    listNestBoard((n) => !isOpen(n.closesAt, n.closedAt, now)),
    listSectorNames(),
  ]);
  if (!res.ok)
    return (
      <>
        <BoardHeader />
        <div className="px-[20px] py-4">
          <DbNotice reason={res.reason} />
        </div>
      </>
    );

  const seen = new Set(parseSeen(jar.get(SEEN_COOKIE)?.value));
  const newest = (a: { openedAt: string }, b: { openedAt: string }) =>
    new Date(b.openedAt).getTime() - new Date(a.openedAt).getTime();

  const entries: BoardEntry[] = [...res.data].sort(newest).map((n) => {
    const open = isOpen(n.closesAt, n.closedAt, now);
    const date = postTime(n.openedAt).split(" ")[0]; // "12/06"
    const [mm, dd] = date.split("/").map(Number);
    return {
      id: n.id,
      open,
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

  return (
    <NestBoard
      entries={entries}
      sectors={sectors}
      today={seoulDay(now.toISOString())}
    />
  );
}
