"use client";

import { useEffect } from "react";

// 맨 위 틀(app/layout.tsx)까지 그리지 못했을 때 보여 줘요. 이때는 앱의 글꼴·스타일이 오지 않아서
// 모양을 이 파일 안에 적어요. '다시 시도'는 화면을 다시 받아 그리고, '커뮤니티로 가기'는 새로 열어요.
export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const button = {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    height: 50,
    borderRadius: 14,
    fontSize: 16,
    textDecoration: "none",
    border: "none",
    cursor: "pointer",
  } as const;

  return (
    <html lang="ko">
      <body
        style={{
          margin: 0,
          background: "#f4f1ff",
          color: "#222",
          fontFamily:
            '-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif',
        }}
      >
        <title>키웃키웃</title>
        <main
          style={{
            boxSizing: "border-box",
            minHeight: "100dvh",
            maxWidth: 440,
            margin: "0 auto",
            padding: "0 32px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
          }}
        >
          <h1 style={{ margin: 0, fontSize: 22, lineHeight: 1.3 }}>
            잠시 문제가 생겼어요
          </h1>
          <p style={{ margin: "10px 0 0", fontSize: 16, lineHeight: 1.5, color: "#666" }}>
            화면을 불러오지 못했어요.
            <br />
            잠시 뒤 다시 시도해 주세요.
          </p>
          <div
            style={{
              marginTop: 28,
              width: "100%",
              maxWidth: 300,
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <button
              type="button"
              onClick={() => retry()}
              style={{ ...button, background: "#001e5a", color: "#fff", fontWeight: 700 }}
            >
              다시 시도
            </button>
            {/* 틀이 깨진 상태라 앱 안 이동 대신 새로 열어요 */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" style={{ ...button, background: "#fff", color: "#555", fontWeight: 500 }}>
              커뮤니티로 가기
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
