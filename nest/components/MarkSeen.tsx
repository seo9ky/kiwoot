"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import {
  addSeen,
  parseSeenCookie,
  seenCookieLine,
  seenCookieRaw,
} from "@/lib/seen";
import { RING_R, ringArc, type StoryRing } from "@/lib/stories";

// '들어가 봄'(쿠키 kiwoot_seen)을 브라우저에서 쓰고 읽는 곳이에요.
// 쓰기: 둥지 화면의 MarkSeen. 읽기: 04 스토리 원의 테두리(StoryRingSvg).

// 이 탭에서 둥지에 들어갔다는 알림(04가 같은 탭에 살아 있을 때 바로 다시 읽어요)
const SEEN_EVENT = "kiwoot-seen";

function readSeenRaw(): string {
  try {
    return seenCookieRaw(document.cookie);
  } catch {
    return ""; // 쿠키를 읽을 수 없는 곳(막힌 iframe 등)
  }
}

// 둥지에 들어오면 이 브라우저에 '들어가 봄'을 남겨요. 04 스토리 줄에서 그 둥지의 테두리가 연회색이 돼요.
export function MarkSeen({ nestId }: { nestId: number }) {
  useEffect(() => {
    try {
      document.cookie = seenCookieLine(
        addSeen(parseSeenCookie(readSeenRaw()), nestId),
      );
      window.dispatchEvent(new Event(SEEN_EVENT));
    } catch {
      // 쿠키를 쓸 수 없으면 테두리만 그대로예요
    }
  }, [nestId]);
  return null;
}

// 시스템 뒤로로 04에 돌아오면 앞서 그린 화면이 그대로 다시 보여요(서버를 다시 부르지 않아요).
// 그래서 테두리는 브라우저가 쿠키를 다시 읽어 정해요. 다시 읽는 때: 화면이 다시 보일 때(숨었던
// 화면은 효과가 다시 돌아 구독을 새로 해요), 페이지가 되살아날 때(pageshow), 탭으로 돌아올 때
// (visibilitychange · focus), 이 탭에서 둥지에 들어갔을 때.
function subscribeSeen(onChange: () => void): () => void {
  const onVisible = () => {
    if (document.visibilityState === "visible") onChange();
  };
  window.addEventListener("pageshow", onChange);
  window.addEventListener("focus", onChange);
  window.addEventListener(SEEN_EVENT, onChange);
  document.addEventListener("visibilitychange", onVisible);
  // 구독할 때마다 한 번 바로 확인해요(숨어 있던 동안 바뀐 쿠키)
  onChange();
  return () => {
    window.removeEventListener("pageshow", onChange);
    window.removeEventListener("focus", onChange);
    window.removeEventListener(SEEN_EVENT, onChange);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

// 서버에서 그릴 때와 하이드레이션 중에는 null: 서버가 쿠키로 정한 테두리를 그대로 써요.
const onServer = () => null;

function useSeenIds(): number[] | null {
  const raw = useSyncExternalStore<string | null>(
    subscribeSeen,
    readSeenRaw,
    onServer,
  );
  return useMemo(() => (raw === null ? null : parseSeenCookie(raw)), [raw]);
}

// 안 들어가 본 열린 둥지의 지나간 부분: 같은 보라색을 옅게(피그마의 바탕 #E2E2E2 대신).
// 회색이면 남은 시간이 적을 때(호가 말풍선에 가려질 만큼 짧을 때) 들어가 본 둥지의 연회색과 같아 보여요.
// 피그마처럼 거의 다 남은 둥지는 옅은 부분이 말풍선 아래 작은 조각뿐이라 모양이 같아요.
const TRACK_OPACITY = 0.3;

// 원 테두리(68px 상자, 굵기 3). 피그마 04: 열린 둥지는 남은 시간만큼 보라색 호, 닫힌 둥지는 보라색
// 한 바퀴, 들어가 본 둥지는 연회색(#E0E0E8). nestId를 주면 위처럼 브라우저에서 '들어가 봄'을 다시 봐요.
export function StoryRingSvg({
  gradId,
  ring,
  ratio,
  nestId,
}: {
  gradId: string;
  ring: StoryRing;
  ratio: number;
  nestId?: number;
}) {
  const seenIds = useSeenIds();
  const shown: StoryRing =
    ring !== "read" && nestId !== undefined && seenIds?.includes(nestId)
      ? "read"
      : ring;
  const arc = ringArc(ratio);
  const stroke = { fill: "none", strokeWidth: 3 } as const;
  const grad = `url(#${gradId})`;
  return (
    <svg
      width={68}
      height={68}
      viewBox="0 0 68 68"
      className="absolute inset-0 block"
      aria-hidden
    >
      <defs>
        <linearGradient
          id={gradId}
          x1="0"
          y1="34"
          x2="68"
          y2="34"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#6E5CFF" />
          <stop offset="1" stopColor="#C643FE" />
        </linearGradient>
      </defs>
      {shown === "read" && (
        <circle cx={34} cy={34} r={RING_R} stroke="#E0E0E8" {...stroke} />
      )}
      {shown === "closed-unread" && (
        <circle cx={34} cy={34} r={RING_R} stroke={grad} {...stroke} />
      )}
      {shown === "open-unread" && (
        <>
          <circle
            cx={34}
            cy={34}
            r={RING_R}
            stroke={grad}
            strokeOpacity={TRACK_OPACITY}
            {...stroke}
          />
          {arc.kind === "full" && (
            <circle cx={34} cy={34} r={RING_R} stroke={grad} {...stroke} />
          )}
          {arc.kind === "arc" && (
            <path d={arc.d} stroke={grad} strokeLinecap="butt" {...stroke} />
          )}
        </>
      )}
    </svg>
  );
}
