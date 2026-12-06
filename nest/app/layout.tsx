import type { Metadata, Viewport } from "next";
import { Noto_Sans_KR } from "next/font/google";
import "./globals.css";

// 피그마와 같은 글꼴(Noto Sans KR)이라야 글자 폭과 줄 높이가 피그마와 같아요.
const notoSansKr = Noto_Sans_KR({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-noto-kr",
});

export const metadata: Metadata = {
  title: "키웃키웃",
  description: "정부 발언이 나오면 열리는 둥지 커뮤니티",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${notoSansKr.variable} h-full antialiased`}>
      <body className="min-h-full bg-zinc-100">
        {/* 휴대폰 폭 하나만 만들어요(피그마 프레임 440×956 기준) */}
        <div className="mx-auto flex min-h-dvh w-full max-w-[440px] flex-col bg-white">
          {children}
        </div>
      </body>
    </html>
  );
}
