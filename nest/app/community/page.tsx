import type { Viewport } from "next";
import { Suspense } from "react";
import {
  AppHeader,
  AppTabs,
  BottomBand,
  BottomMenu,
  WriteButton,
} from "@/components/community/HostChrome";
import { HostSections } from "@/components/community/HostSections";
import { MoiAttend } from "@/components/community/MoiAttend";
import { KiwootCard, KiwootCardFallback } from "@/components/NestStories";
import { JoinGate } from "@/components/join/JoinGate";

// 04 커뮤니티 탭(피그마 04). 키웃키웃은 영웅문S# 앱 안에 들어가는 서비스예요.
// 영웅문S# 커뮤니티 탭에서 '키움증권알리미' 카드 자리를 '키웃키웃' 카드로 바꾼 화면이고,
// 그 밖의 머리줄·탭·기존 영역·하단 메뉴는 피그마 그대로예요(12/6 석이: 키웃키웃 박스 아래는 바꾸지 않음).
// 화면 끝까지 그리기(viewport-fit=cover)는 모든 화면에 걸어 app/layout.tsx에 있어요. 여기서는 바탕색만.
export const viewport: Viewport = {
  themeColor: "#f4f1ff",
};

export default function Home() {
  return (
    <main className="relative flex h-dvh w-full flex-col items-start overflow-hidden bg-[#f4f1ff] pt-[calc(env(safe-area-inset-top)+8px)]">
      <AppHeader />
      <AppTabs />
      <div className="flex min-h-0 w-full flex-[1_0_0] flex-col items-start gap-[15px] overflow-y-auto overflow-x-clip px-[19px] pb-[96px] pt-[9px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <JoinGate>
          <Suspense fallback={<KiwootCardFallback />}>
            <KiwootCard />
          </Suspense>
        </JoinGate>
        <HostSections />
      </div>
      <BottomBand />
      <BottomMenu />
      <WriteButton />
      <MoiAttend />
    </main>
  );
}
