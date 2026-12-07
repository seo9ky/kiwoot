import { Suspense } from "react";
import { ClosedAllCard } from "@/components/ClosedAllCard";
import { BoardHeader, NestBoard } from "@/components/NestBoard";
import { DbNotice } from "@/components/Notice";
import { byClosed, loadBoard } from "./board-data";

// 08 둥지 목록(피그마 08, 12/6). 04 키웃키웃 카드의 목록 아이콘에서 와요.
// 열린 둥지 줄 · 닫힌 둥지 줄을 좌우로 밀어 보고, 카드를 누르면 그 둥지(05 · 07)로 가요.
// 검색창 옆 버튼은 조회 조건(09 · 10 · 11), 스크랩만 켜면 13 '스크랩한 둥지'예요.
// 닫힌 줄 끝의 '전체 보기' 카드는 14 닫힌 둥지 전체(/nests/closed)로 가요.
export default function NestsPage() {
  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-[#f4f1ff] pt-[calc(env(safe-area-inset-top)+8px)] pb-[calc(env(safe-area-inset-bottom)+24px)]">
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
  const res = await loadBoard(false);
  if (!res.ok)
    return (
      <>
        <BoardHeader />
        <div className="px-[20px] py-4">
          <DbNotice reason={res.reason} />
        </div>
      </>
    );
  const { entries, items, sectors, today } = res.data;

  // '전체 보기' 카드의 원 세 개: 줄에 없는 오래된 닫힌 둥지부터, 모자라면 최근 닫힌 둥지
  const recent = new Set(entries.filter((e) => e.recent).map((e) => e.id));
  const closed = items.filter((n) => !entries.find((e) => e.id === n.id)?.open);
  const sorted = [...closed].sort(byClosed);
  const thumbs = [
    ...sorted.filter((n) => !recent.has(n.id)),
    ...sorted.filter((n) => recent.has(n.id)),
  ].map((n) => ({ id: n.id, thumbnailSvg: n.thumbnailSvg }));

  return (
    <NestBoard
      entries={entries}
      sectors={sectors}
      today={today}
      allCard={
        closed.length > 0 ? (
          <ClosedAllCard total={closed.length} thumbs={thumbs} />
        ) : null
      }
    />
  );
}
