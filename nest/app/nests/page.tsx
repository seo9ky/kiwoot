import { Suspense } from "react";
import { BoxHeader, NestBox } from "@/components/NestBox";
import { DbNotice } from "@/components/Notice";
import { loadBox } from "./board-data";

// 08 둥지 보관함(12/8 석이 요청, 설문 시안 '둥지 보관함'). 04 키웃키웃 카드 머리의 '둥지 전체' 아이콘에서 와요.
// 닫힌 둥지만 두 칸 × 두 줄(한 페이지 4개)로 보고, 카드를 누르면 그 둥지(07)로 가요.
// 열린 둥지는 04 스토리 줄에서 들어가요. 예전 08 둥지 목록(열린 줄 · 닫힌 줄)과 14 닫힌 둥지 전체는 이 화면으로 합쳤어요.
export default function NestsPage() {
  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-[#f4f1ff] pt-[calc(env(safe-area-inset-top)+8px)] pb-[calc(env(safe-area-inset-bottom)+24px)]">
      <Suspense
        fallback={
          <>
            <BoxHeader />
            <p className="px-[20px] py-6 text-sm text-zinc-400">
              둥지를 불러오는 중…
            </p>
          </>
        }
      >
        <Box />
      </Suspense>
    </main>
  );
}

async function Box() {
  const res = await loadBox();
  if (!res.ok)
    return (
      <>
        <BoxHeader />
        <div className="px-[20px] py-4">
          <DbNotice reason={res.reason} />
        </div>
      </>
    );
  const { entries, sectors, today } = res.data;
  return <NestBox entries={entries} sectors={sectors} today={today} />;
}
