import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MarkSeen } from "@/components/MarkSeen";
import { DbNotice } from "@/components/Notice";
import { NestPost } from "@/components/NestPost";
import { NestHeader, NestRoom } from "@/components/NestRoom";
import type { StockRow } from "@/components/SignalBoard";
import { isOpen } from "@/lib/clock";
import { getNest, MIN_CASES } from "@/lib/nests";
import { parseNestId } from "@/lib/room";
import { readTally } from "@/lib/votes";
import { KimusaeLoading } from "@/components/KimusaeLoading";

// 05 열린 둥지 · 06 실시간 채팅 · 07 닫힌 둥지(피그마 05·06·07 기준, 12/6).
// 위는 키무새 게시물과 관련 종목, 아래는 실시간 채팅 시트예요.
// 닫힌 둥지(NestRoom의 data-fixed-room)면 main을 화면 높이로 묶어 화면은 고정하고 종목 목록만 스크롤해요.
// flex-1이 남아 있으면 h-dvh가 무시되고 main이 내용 높이만큼 커져서(12/8 확인), 그때는 flex-none으로 바꿔요.
export default function NestPage({ params }: PageProps<"/nest/[id]">) {
  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-[#f4f1ff] pt-[calc(env(safe-area-inset-top)+8px)] has-[[data-fixed-room]]:h-dvh has-[[data-fixed-room]]:flex-none has-[[data-fixed-room]]:overflow-hidden">
      <NestHeader />
      <Suspense
        fallback={
          <KimusaeLoading scene="nest" />
        }
      >
        <NestBody params={params} />
      </Suspense>
    </main>
  );
}

async function NestBody({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // 1e3 · 0x1A · 0 · 음수 · 아주 큰 수 같은 주소는 DB에 묻지 않고 '없는 둥지'예요(not-found.tsx).
  const nestId = parseNestId(id);
  if (nestId === null) notFound();

  // 투표 결과는 둥지와 같이 읽어요(닫힌 둥지에만 써요).
  // 닫힌 둥지의 '투표 마감 · N명 참여' 줄은 12/8 석이 요청으로 뺐어요.
  const [res, tally] = await Promise.all([getNest(nestId), readTally(nestId)]);
  if (!res.ok)
    return (
      <div className="px-[19px] py-4">
        <DbNotice reason={res.reason} />
      </div>
    );
  if (!res.data) notFound();

  const nest = res.data;
  const open = isOpen(nest.closesAt, nest.closedAt);

  // 종목은 섹터와 상관없이 한 목록(시가총액순, DB에서 정렬해 와요). 건수는 DB 값 그대로예요.
  const sectorOf = new Map(nest.sectors.map((s) => [s.sectorId, s]));
  const stocks: StockRow[] = nest.signals.map((r) => ({
    stockId: r.stockId,
    name: r.name,
    sector: sectorOf.get(r.sectorId)?.name ?? "",
    level: sectorOf.get(r.sectorId)?.matchLevel ?? null,
    note: sectorOf.get(r.sectorId)?.note ?? null,
    domestic: r.domestic,
    code: r.code,
    cases: r.cases,
    up: r.up,
    down: r.down,
    none: r.none,
    enough: r.cases >= MIN_CASES,
  }));

  return (
    <>
      <MarkSeen nestId={nest.id} />
      <NestRoom
        nestId={nest.id}
        open={open}
        closesAt={nest.closesAt}
        closedNote={closedNote(nest.closesAt, nest.closedAt)}
        stocks={stocks}
        minCases={MIN_CASES}
        initialTally={open ? null : tally}
        post={
          <NestPost
            nestId={nest.id}
            title={nest.title}
            oneLine={nest.oneLine}
            postBody={nest.postBody}
            openedAt={nest.openedAt}
            sourceUrl={nest.sourceUrl}
            sectors={nest.sectors.map((s) => s.name)}
            open={open}
            country={nest.country}
          />
        }
      />
    </>
  );
}

// 07 닫힌 둥지 맨 아래의 키무새 안내(정해 둔 문장). 운영자가 일찍 닫았으면 '24시간'을 말하지 않아요.
// 닫힌 둥지의 채팅은 보이지 않아요(12/8 석이). 남는 것은 리포트와 투표 결과예요.
const CLOSED_TAIL = "대화는 볼 수 없고 리포트와 투표 결과만 남아요";
function closedNote(closesAt: string, closedAt: string | null): string {
  if (closedAt && new Date(closedAt).getTime() < new Date(closesAt).getTime())
    return `둥지가 닫혔어요. ${CLOSED_TAIL}`;
  return `24시간이 지나 둥지가 닫혔어요. ${CLOSED_TAIL}`;
}
