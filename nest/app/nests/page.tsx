import Link from "next/link";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { NestBoard, type BoardEntry } from "@/components/NestBoard";
import { NestBoardCard } from "@/components/NestBoardCard";
import { DbNotice } from "@/components/Notice";
import { isOpen, remainingText, serviceNow } from "@/lib/clock";
import { listNestBoard } from "@/lib/nests";
import { postTime } from "@/lib/room";
import { parseSeen, SEEN_COOKIE } from "@/lib/seen";
import { agoLabel, remainingRatio, storyRing } from "@/lib/stories";

// 08 둥지 목록(피그마 08, 12/6). 04 키웃키웃 카드의 목록 아이콘에서 와요.
// 열린 둥지 줄 · 닫힌 둥지 줄을 좌우로 밀어 보고, 카드를 누르면 그 둥지(05 · 07)로 가요.
export default function NestsPage() {
  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-[#f4f1ff] pt-[env(safe-area-inset-top)] pb-[calc(env(safe-area-inset-bottom)+24px)]">
      <header className="relative flex h-[38px] shrink-0 items-center justify-between pr-[18.5px] pl-[15px]">
        <Link href="/" aria-label="커뮤니티 탭으로" className="size-[30px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/figma/04/icon-back.svg" alt="" className="size-[30px]" />
        </Link>
        <h1 className="absolute left-1/2 -translate-x-1/2 text-[18px] leading-[24px] font-medium tracking-[-0.02em] text-[#222]">
          둥지 목록
        </h1>
        <span
          aria-hidden
          className="flex h-[30px] w-[15px] flex-col items-center justify-center gap-[5px]"
        >
          <i className="size-[4px] rounded-full bg-[#333]" />
          <i className="size-[4px] rounded-full bg-[#333]" />
          <i className="size-[4px] rounded-full bg-[#333]" />
        </span>
      </header>
      <Suspense
        fallback={
          <p className="px-[20px] py-6 text-sm text-zinc-400">
            둥지를 불러오는 중…
          </p>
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
  const res = await listNestBoard((n) => !isOpen(n.closesAt, n.closedAt, now));
  if (!res.ok)
    return (
      <div className="px-[20px] py-4">
        <DbNotice reason={res.reason} />
      </div>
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

  return <NestBoard entries={entries} />;
}
