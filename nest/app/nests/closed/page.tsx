import Link from "next/link";
import { Suspense } from "react";
import { ClosedBoard } from "@/components/ClosedBoard";
import { Img } from "@/components/community/Img";
import { DbNotice } from "@/components/Notice";
import { loadBoard } from "../board-data";

// 14 닫힌 둥지 전체(피그마 14, 12/6). 08 닫힌 줄 끝의 '전체 보기' 카드에서 와요.
// 닫힌 둥지는 사라지지 않고 여기에 쌓여요. 한 페이지에 4개, 최근에 닫힌 순서.
// ?find=sector · ?find=date 로 오면 10 섹터 선택 · 11 날짜 선택 시트가 먼저 열려요.
export default function ClosedNestsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-[#f4f1ff] pt-[env(safe-area-inset-top)] pb-[calc(env(safe-area-inset-bottom)+24px)]">
      <Suspense
        fallback={
          <>
            <Header />
            <p className="px-[20px] py-6 text-sm text-zinc-400">
              둥지를 불러오는 중…
            </p>
          </>
        }
      >
        <Board searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

function Header() {
  return (
    <header className="relative flex h-[38px] shrink-0 items-center justify-between pr-[18.5px] pl-[15px]">
      <Link href="/nests" aria-label="둥지 목록으로" className="size-[30px]">
        <Img src="/figma/04/icon-back.svg" className="size-[30px]" />
      </Link>
      <h1 className="absolute left-1/2 -translate-x-1/2 text-[18px] leading-[24px] font-medium tracking-[-0.02em] whitespace-nowrap text-[#222]">
        닫힌 둥지 전체
      </h1>
      <span aria-hidden className="size-[24px]" />
    </header>
  );
}

async function Board({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { find } = await searchParams;
  const res = await loadBoard(true);
  if (!res.ok)
    return (
      <>
        <Header />
        <div className="px-[20px] py-4">
          <DbNotice reason={res.reason} />
        </div>
      </>
    );
  const { entries, sectors, today } = res.data;
  return (
    <ClosedBoard
      entries={entries.filter((e) => !e.open)}
      sectors={sectors}
      today={today}
      start={find === "sector" ? "sector" : find === "date" ? "date" : null}
    />
  );
}
