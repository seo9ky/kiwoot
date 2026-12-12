import { Suspense } from "react";
import { BoxHeader, NestBox } from "@/components/NestBox";
import { DbNotice } from "@/components/Notice";
import { loadBox } from "./board-data";
import { KimusaeLoading } from "@/components/KimusaeLoading";

// 08 둥지 보관함(12/8 석이 요청, 설문 시안 '둥지 보관함'). 04 키웃키웃 카드 머리의 '둥지 전체' 아이콘에서 와요.
// 열린 둥지(맨 앞) · 닫힌 둥지를 두 칸 × 두 줄(한 페이지 4개)로 보고, 카드를 누르면 그 둥지(07)로 가요(12/12부터 열린 둥지도). 예전 08 둥지 목록(열린 줄 · 닫힌 줄)과 14 닫힌 둥지 전체는 이 화면으로 합쳤어요.
export default function NestsPage() {
  // 화면 높이에 고정해요(12/10 석이 요청): 카드 칸과 페이지 번호 자리가 쪽마다 같아요. 아주 낮은 화면(640px 아래)만 전체가 스크롤돼요.
  // flex-1이 남으면 h-dvh가 무시되고 내용만큼 커져서(둥지 화면과 같은 까닭) flex-none이에요.
  return (
    <main className="flex h-dvh min-h-[640px] flex-none flex-col overflow-hidden bg-[#f4f1ff] pt-[calc(env(safe-area-inset-top)+8px)] pb-[calc(env(safe-area-inset-bottom)+4px)]">
      <Suspense
        fallback={
          <>
            <BoxHeader />
            <KimusaeLoading scene="box" />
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
