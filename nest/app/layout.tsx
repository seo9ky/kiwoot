import type { Metadata, Viewport } from "next";
import { Noto_Sans_KR } from "next/font/google";
import localFont from "next/font/local";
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
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ko"
      className={`${notoSansKr.variable} ${bubbleSep.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-zinc-100">
        {/* 휴대폰 폭 하나만 만들어요(피그마 프레임 440×956 기준) */}
        <div className="mx-auto flex min-h-dvh w-full max-w-[440px] flex-col bg-white">
          {children}
        </div>
      </body>
    </html>
  );
}
