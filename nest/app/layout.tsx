import type { Metadata, Viewport } from "next";
import { Noto_Sans_KR } from "next/font/google";
import localFont from "next/font/local";
import { Suspense } from "react";
import { NavTracker } from "@/components/NavTracker";
import { NestOpenAlert } from "@/components/NestOpenAlert";
import "./globals.css";

// 피그마와 같은 글꼴(Noto Sans KR)이라야 글자 폭과 줄 높이가 피그마와 같아요.
const notoSansKr = Noto_Sans_KR({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-noto-kr",
});

// 04 말풍선의 띄어쓰기와 가운뎃점(' · ')만 담은 Noto Sans KR 조각(굵기 500, 832바이트).
// 구글 글꼴은 이 두 글자를 조각마다 다른 폭으로 담아 두어, 브라우저가 고른 조각에 따라 말풍선 글이
// 피그마보다 좁아져요. 피그마가 쓰는 원래 폭(띄어쓰기 225, 가운뎃점 574 / 1000)으로 고정해요.
// 만든 법과 라이선스: app/fonts/README.md
const bubbleSep = localFont({
  src: "./fonts/noto-sans-kr-sep-500.woff2",
  weight: "500",
  variable: "--font-bubble-sep",
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0020, U+00B7" }],
});

export const metadata: Metadata = {
  title: "키웃키웃",
  description: "정부 발언이 나오면 열리는 둥지",
  // 홈 화면에 추가해 열면 전체 화면 웹 앱이에요(app/manifest.ts, 12/7 석이 요청).
  // 상태 표시줄은 투명하고 글자는 흰색이라, 01 바탕 그림과 02 로딩이 실제 아이폰처럼 상태 표시줄 밑까지 깔려요.
  // 대신 바탕이 밝은 화면(03부터)에서는 상태 표시줄의 흰 글자가 잘 안 보여요. 아이폰은 이 모양을 앱을 열 때
  // 한 번 읽어서 화면마다 바꿀 수 없어요.
  appleWebApp: {
    capable: true,
    title: "키웃키웃",
    statusBarStyle: "black-translucent",
  },
  // Next는 mobile-web-app-capable만 써요. 예전 iOS도 전체 화면으로 열리게 애플 이름도 같이 둬요.
  other: { "apple-mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // iOS는 16px보다 작은 입력칸을 누르면 화면을 저절로 키워요. 1배로 묶어 그 확대를 막아요.
  // iOS에서는 손가락으로 키우기가 그대로 되고, 안드로이드 크롬은 손가락 확대도 막혀요.
  maximumScale: 1,
  // 상태 표시줄·홈 막대 자리까지 그려요. 그 자리는 화면마다 env(safe-area-inset-*)로 비워요.
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ko"
      className={`${notoSansKr.variable} ${bubbleSep.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-zinc-100">
        {/* 휴대폰 폭 하나만 만들어요(피그마 프레임 440×956 기준). 더 좁은 폰에서는 폭을 따라 줄어요. */}
        <div className="mx-auto flex min-h-dvh w-full max-w-[440px] flex-col bg-white">
          {children}
        </div>
        {/* 주소를 읽는 부품이라 Suspense 안에 둬요(cacheComponents에서 미리 그릴 때 기다리지 않게) */}
        <Suspense fallback={null}>
          <NavTracker />
        </Suspense>
        {/* 새 둥지 알림창(12/10 석이 요청). 주소를 읽어서 Suspense 안에 둬요. */}
        <Suspense fallback={null}>
          <NestOpenAlert />
        </Suspense>
      </body>
    </html>
  );
}
