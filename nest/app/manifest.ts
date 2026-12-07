import type { MetadataRoute } from "next";

// 웹 앱 설명서(/manifest.webmanifest). 휴대폰에서 '홈 화면에 추가'로 넣은 아이콘을 누르면
// 브라우저 막대 없이 전체 화면으로 열려요(12/7 석이 요청). 시연은 01 휴대폰 홈(/)에서 시작해요.
// 상태 표시줄 모양은 app/layout.tsx의 appleWebApp에서 정해요.
// 아이콘은 키무새(app/icon.svg, app/apple-icon.png)이고, 홈 화면 이름은 '키웃키웃'이에요.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "키웃키웃",
    short_name: "키웃키웃",
    description: "정부 발언이 나오면 열리는 둥지",
    lang: "ko",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    // 여는 동안 잠깐 보이는 바탕. 01 바탕 그림이 어두운 편이라 검정으로 둬요.
    background_color: "#000000",
    theme_color: "#000000",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
