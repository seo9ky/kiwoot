import Link from "next/link";
import { NestHeader } from "@/components/NestRoom";

// 없는 둥지(주소의 번호가 이상하거나 DB에 없는 둥지). page.tsx의 notFound()가 여기로 와요.
// 둥지 화면은 머리를 먼저 보내고 둥지를 나중에 읽어서, 이 화면도 상태 코드는 200이에요(페이지에 noindex가 붙어요).
export default function NestNotFound() {
  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-[#f4f1ff] pt-[calc(env(safe-area-inset-top)+8px)]">
      <NestHeader />
      <section className="mx-[19px] mt-[12px] flex flex-col items-center gap-[12px] rounded-[26px] bg-white px-[25px] py-[40px] text-center tracking-[-0.02em]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/figma/06/kimusae.svg"
          alt=""
          className="size-[56px] rounded-full"
        />
        <h1 className="text-[20px] leading-[28px] font-bold text-[#222]">
          찾는 둥지가 없어요.
        </h1>
        <p className="text-[15px] leading-[22px] text-[#666]">
          주소가 바뀌었거나 없어진 둥지예요.
        </p>
        <Link
          href="/community"
          className="mt-[8px] flex h-[48px] items-center rounded-[16px] bg-[#001e5a] px-[24px] text-[16px] font-bold text-white"
        >
          커뮤니티 탭으로
        </Link>
      </section>
    </main>
  );
}
