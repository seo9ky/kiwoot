import Link from "next/link";
import { Suspense } from "react";
import { MarkSeen } from "@/components/MarkSeen";
import { DbNotice } from "@/components/Notice";
import { NestPost } from "@/components/NestPost";
import { NestRoom } from "@/components/NestRoom";
import type { StockRow } from "@/components/SignalBoard";
import { isOpen } from "@/lib/clock";
import { getNest, MIN_CASES, type NestSector } from "@/lib/nests";

// 05 열린 둥지 · 06 실시간 채팅 · 07 닫힌 둥지(피그마 05·06·07 기준, 12/6).
// 위는 키무새 게시물과 관련 종목, 아래는 실시간 채팅 시트예요.
export default function NestPage({ params }: PageProps<"/nest/[id]">) {
  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-[#f4f1ff] pt-[env(safe-area-inset-top)]">
      <header className="relative flex h-[38px] shrink-0 items-center justify-between pr-[18.5px] pl-[15px]">
        <Link href="/" aria-label="커뮤니티 탭으로" className="size-[30px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/figma/04/icon-back.svg" alt="" className="size-[30px]" />
        </Link>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/figma/04/kiwoot-logo.svg"
          alt="키웃키웃"
          className="absolute top-[9px] left-1/2 h-[20px] w-[80px] -translate-x-1/2"
        />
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
          <p className="px-[19px] py-6 text-sm text-zinc-400">
            둥지를 불러오는 중…
          </p>
        }
      >
        <NestBody params={params} />
      </Suspense>
    </main>
  );
}

// match_level: 비슷한 과거 발언을 어디까지 넓혀 찾았는지(넓혀 찾았으면 화면에 밝혀요)
const WIDENED: Record<string, string> = {
  "1": "단계를 넓혀 찾음",
  "2": "단계·인물을 넓혀 찾음",
  "3": "주제를 넓혀 찾음",
};

function widenedNote(sectors: NestSector[]): string | null {
  const notes = sectors
    .filter((s) => s.matchLevel !== null && WIDENED[String(s.matchLevel)])
    .map((s) => `${s.name} ${WIDENED[String(s.matchLevel)]}`);
  const none = sectors.filter((s) => s.matchLevel === null).map((s) => s.name);
  if (none.length) notes.push(`${none.join(" · ")} 근거 부족`);
  return notes.length ? notes.join(" · ") : null;
}

async function NestBody({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const nestId = Number(id);
  if (!Number.isInteger(nestId) || nestId <= 0) return <NotFound />;

  const res = await getNest(nestId);
  if (!res.ok)
    return (
      <div className="px-[19px] py-4">
        <DbNotice reason={res.reason} />
      </div>
    );
  if (!res.data) return <NotFound />;

  const nest = res.data;
  const open = isOpen(nest.closesAt, nest.closedAt);

  // 종목은 섹터와 상관없이 한 목록(시가총액순, DB에서 정렬해 와요). 건수는 DB 값 그대로예요.
  const sectorName = new Map(nest.sectors.map((s) => [s.sectorId, s.name]));
  const stocks: StockRow[] = nest.signals.map((r) => ({
    stockId: r.stockId,
    name: r.name,
    sector: sectorName.get(r.sectorId) ?? "",
    domestic: r.domestic,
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
        widenedNote={widenedNote(nest.sectors)}
        isDemo={nest.isDemo}
        post={
          <NestPost
            title={nest.title}
            oneLine={nest.oneLine}
            postBody={nest.postBody}
            openedAt={nest.openedAt}
            sourceUrl={nest.sourceUrl}
            sectors={nest.sectors.map((s) => s.name)}
            open={open}
            isDemo={nest.isDemo}
          />
        }
      />
    </>
  );
}

// 07 채팅 기록 끝의 키무새 안내(정해 둔 문장). 운영자가 일찍 닫았으면 '24시간'을 말하지 않아요.
function closedNote(closesAt: string, closedAt: string | null): string {
  if (closedAt && new Date(closedAt).getTime() < new Date(closesAt).getTime())
    return "둥지가 닫혔어요";
  return "24시간이 지나 둥지가 닫혔어요";
}

function NotFound() {
  return (
    <p className="px-[19px] py-6 text-sm text-zinc-500">찾는 둥지가 없어요.</p>
  );
}
