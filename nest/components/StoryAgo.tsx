"use client";

import { useEffect, useState } from "react";
import { agoLabel } from "@/lib/stories";

// 04 스토리 원 아래 '○분 전'(12/11 석이 요청: 커뮤니티 탭에 계속 있어도 4분 전 → 5분 전처럼 바뀌게).
// 서버가 그린 글(initial)로 시작하고, 브라우저에서 30초마다 다시 써요(1분 단위 글이라 늦어도 30초 안에 바뀌어요).
// 04가 숨겨지면(cacheComponents의 Activity) 효과가 정리돼 타이머도 멈추고, 다시 보이면 바로 한 번 써요.
// 05 · 07 게시물의 PostMeta와 같은 방식이에요. 화면 읽기 프로그램용 글(aria-label)은 서버가 만든 그대로예요.
const TICK_MS = 30_000;

export function StoryAgo({
  openedAt,
  initial,
  className,
}: {
  openedAt: string;
  initial: string;
  className?: string;
}) {
  const [text, setText] = useState(initial);

  useEffect(() => {
    const tick = () => setText(agoLabel(openedAt, new Date()));
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, TICK_MS);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [openedAt]);

  return <span className={className}>{text}</span>;
}
