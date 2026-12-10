import type { Viewport } from "next";
import { AppHeader, AppTabs, BottomBand, BottomMenu } from "@/components/community/HostChrome";
import { BenefitsBody } from "@/components/community/HostTabs";

export const metadata = { title: "영웅문S# 혜택 · 키웃키웃" };

// 영웅문S# '혜택' 탭(12/9 동동 요청, 석이 확인 필요). 피그마에 없는 화면이에요.
// 실제 앱 첫 화면의 짜임만 그렸고, 누르는 기능은 없어요(components/community/HostTabs.tsx).
export const viewport: Viewport = {
  themeColor: "#fff3dc",
};

export default function BenefitsPage() {
  return (
    <main className="relative flex h-dvh w-full flex-col items-start overflow-hidden bg-[#fff3dc] pt-[calc(env(safe-area-inset-top)+8px)]">
      <AppHeader />
      <AppTabs active="benefits" />
      <div className="flex min-h-0 w-full flex-[1_0_0] flex-col items-start gap-[15px] overflow-y-auto overflow-x-clip px-[19px] pb-[40px] pt-[9px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <BenefitsBody />
      </div>
      <BottomBand />
      <BottomMenu />
    </main>
  );
}
