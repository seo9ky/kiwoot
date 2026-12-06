import { Suspense } from "react";
import { DbNotice } from "@/components/Notice";
import { ClosedNestList, OpenNestCard, StoryCard } from "@/components/NestStories";
import { isOpen } from "@/lib/clock";
import { listNests } from "@/lib/nests";

// 04 커뮤니티 탭. 피그마 04의 키웃키웃 카드(스토리 줄)를 옮기고,
// 그 아래에 '지금 열린 둥지' 카드와 닫힌 둥지 목록을 더했어요(피그마에 없음, 12/6 제안).
export default function Home() {
  return (
    <main className="flex flex-1 flex-col bg-[#f4f1ff]">
      <nav
        aria-label="앱 탭"
        className="flex h-[64px] items-center gap-[23px] pl-8 pr-6 pt-2 text-[26.5px] font-bold tracking-[-0.795px]"
      >
        <span className="text-[#bbb]">주식</span>
        <span className="text-[#222]" aria-current="page">
          커뮤니티
        </span>
        <span className="text-[#bbb]">상품</span>
        <span className="text-[#bbb]">혜택</span>
      </nav>
      <div className="flex flex-col gap-[15px] px-[19px] pb-12 pt-[9px]">
        <Suspense fallback={<p className="px-2 text-sm text-[#8a8a8e]">둥지를 불러오는 중…</p>}>
          <Nests />
        </Suspense>
        <p className="rounded-[26px] border border-dashed border-[#d8d3f0] px-6 py-5 text-[13px] leading-5 text-[#8a8a8e]">
          이 아래는 기존 커뮤니티 영역이에요(인기 채팅방, 토론, 인기 프로필). 시연에서는
          피그마 화면으로 보여 줘요.
        </p>
      </div>
    </main>
  );
}

async function Nests() {
  const res = await listNests();
  if (!res.ok) return <DbNotice reason={res.reason} />;

  const open = res.data.filter((n) => isOpen(n.closesAt, n.closedAt));
  const closed = res.data.filter((n) => !isOpen(n.closesAt, n.closedAt));

  return (
    <>
      <StoryCard open={open} closed={closed} />
      <section id="nest-list" className="flex scroll-mt-4 flex-col gap-[15px]">
        <h2 className="px-2 pt-3 text-[22px] font-bold tracking-[-0.44px] text-[#222]">
          지금 열린 둥지
        </h2>
        {open.length === 0 ? (
          <p className="rounded-[26px] bg-white px-6 py-5 text-sm text-[#8a8a8e]">
            지금 열린 둥지가 없어요. 새 발언이 나오면 24시간 동안 열려요.
          </p>
        ) : (
          open.map((n) => <OpenNestCard key={n.id} nest={n} />)
        )}
        {closed.length > 0 && (
          <>
            <h2 className="px-2 pt-3 text-[22px] font-bold tracking-[-0.44px] text-[#222]">
              닫힌 둥지
            </h2>
            <ClosedNestList items={closed} />
          </>
        )}
      </section>
    </>
  );
}
