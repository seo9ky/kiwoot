import type { Viewport } from "next";
import { PhoneHome } from "@/components/intro/PhoneHome";

// 피그마 01 · 휴대폰 홈 화면. 웹에 처음 들어오면 여기서 시작해요.
// 영웅문S# 아이콘 → 02 로딩(/heroes/loading) → 03 영웅문S# 홈(/heroes) → 커뮤니티 탭(04, /community).
export const viewport: Viewport = {
  themeColor: "#000000",
};

export default function Home() {
  return <PhoneHome />;
}
