"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { joinState, type JoinState } from "@/lib/join";

// 04 키웃키웃 카드의 둥지 스토리 · 둥지 목록을 처음 누르면 커뮤니티 가입(/join)을 거쳐요(12/7 석이 요청).
// 가입했거나 가입 상태를 알 수 없으면(DB 변경 26번 전 등) 원래 가던 곳으로 가요.
function gated(href: string): boolean {
  return href === "/nests" || href.startsWith("/nests?") || href.startsWith("/nest/");
}

export function JoinGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const known = useRef<JoinState | null | undefined>(undefined);

  useEffect(() => {
    let live = true;
    joinState().then((s) => {
      if (live) known.current = s;
    });
    return () => {
      live = false;
    };
  }, []);

  function onClickCapture(e: MouseEvent<HTMLDivElement>) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const a = (e.target as HTMLElement).closest("a");
    const href = a?.getAttribute("href");
    if (!href || !gated(href)) return;
    const state = known.current;
    if (state === null || state?.joined) return;
    e.preventDefault();
    e.stopPropagation();
    if (state) {
      router.push("/join");
      return;
    }
    // 아직 읽는 중이면 기다렸다가 정해요.
    joinState().then((s) => {
      known.current = s;
      router.push(s && !s.joined ? "/join" : href);
    });
  }

  // display: contents라 04 화면의 짜임(flex · 간격)은 그대로예요.
  return (
    <div className="contents" onClickCapture={onClickCapture}>
      {children}
    </div>
  );
}
