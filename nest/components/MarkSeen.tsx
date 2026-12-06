"use client";

import { useEffect } from "react";
import { addSeen, formatSeen, parseSeen, SEEN_COOKIE, SEEN_MAX_AGE } from "@/lib/seen";

// 둥지에 들어오면 이 브라우저에 '들어가 봄'을 남겨요. 04 스토리 줄에서 그 둥지의 테두리가 연회색이 돼요.
export function MarkSeen({ nestId }: { nestId: number }) {
  useEffect(() => {
    const raw = document.cookie
      .split("; ")
      .find((c) => c.startsWith(`${SEEN_COOKIE}=`))
      ?.slice(SEEN_COOKIE.length + 1);
    const ids = addSeen(parseSeen(raw ? decodeURIComponent(raw) : null), nestId);
    document.cookie = `${SEEN_COOKIE}=${encodeURIComponent(formatSeen(ids))}; path=/; max-age=${SEEN_MAX_AGE}; samesite=lax`;
  }, [nestId]);
  return null;
}
