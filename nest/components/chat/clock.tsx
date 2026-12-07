"use client";

import { useEffect, useState } from "react";
import { leftClock } from "@/lib/room";
import { clockLeft, wordsLeft } from "@/lib/chat-text";

// 1초 시계는 이 작은 조각들만 다시 그려요(채팅 시트 전체가 매초 다시 그려지지 않게).

// 지금 시각(ms). 처음 그릴 때는 0이에요(서버와 브라우저 글이 어긋나지 않게).
export function useNow(everyMs: number): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, everyMs);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [everyMs]);
  return now;
}

const MAX_DELAY = 2 ** 31 - 1;

// endsAt까지 true. 끝나는 순간 한 번만 바뀌어요(매초 다시 그리지 않아요).
// 새 endsAt이 오면 확인하기 전까지 true로 봐요(막힌 입력창이 잠깐 열려 보이지 않게).
export function useActiveUntil(endsAt: string | null): boolean {
  const [seen, setSeen] = useState<{ key: string | null; active: boolean }>({
    key: null,
    active: false,
  });
  useEffect(() => {
    if (!endsAt) return;
    const ms = Date.parse(endsAt) - Date.now();
    const first = setTimeout(() => setSeen({ key: endsAt, active: ms > 0 }), 0);
    const end =
      ms > 0 && ms < MAX_DELAY
        ? setTimeout(() => setSeen({ key: endsAt, active: false }), ms)
        : null;
    return () => {
      clearTimeout(first);
      if (end) clearTimeout(end);
    };
  }, [endsAt]);
  return endsAt !== null && (seen.key !== endsAt || seen.active);
}

// "3:41 남음"(카드 머리)
export function ClockLeft({ endsAt }: { endsAt: string }) {
  const now = useNow(1000);
  if (now === 0) return null;
  return <>{clockLeft(Date.parse(endsAt) - now)} 남음</>;
}

// "3분 41초"(입력창)
export function WordsLeft({ endsAt }: { endsAt: string }) {
  const now = useNow(1000);
  if (now === 0) return null;
  return <>{wordsLeft(Date.parse(endsAt) - now)}</>;
}

// 얼리기 카드의 남은 시간 막대(남은 비율만큼 채워요)
export function LeftBar({
  startsAt,
  endsAt,
}: {
  startsAt: string;
  endsAt: string;
}) {
  const now = useNow(1000);
  const total = Date.parse(endsAt) - Date.parse(startsAt);
  const ratio =
    now === 0 || total <= 0
      ? 1
      : Math.min(1, Math.max(0, (Date.parse(endsAt) - now) / total));
  return (
    <span className="block h-[6px] overflow-hidden rounded-[3px] bg-[#f3f4f8]">
      <span
        className="block h-full rounded-[3px] bg-[#001e5a] transition-[width] duration-1000 ease-linear"
        style={{ width: `${ratio * 100}%` }}
      />
    </span>
  );
}

// 머리의 둥지 남은 시간 "23:23:05"(빨간 시계 14 + 글 14/18). 초까지 매초 줄어요(12/7 석이 요청).
export function SheetLeftTime({ closesAt }: { closesAt: string }) {
  const now = useNow(1000);
  const left = now > 0 ? leftClock(closesAt, now) : null;
  if (!left) return null;
  return (
    <span
      role="timer"
      aria-label={`남은 시간 ${left}`}
      className="flex items-center gap-[4px] text-[14px] leading-[18px] whitespace-nowrap text-[#666] tabular-nums"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/figma/06/icon-clock.svg"
        alt=""
        draggable={false}
        className="size-[14px] shrink-0"
      />
      {left}
    </span>
  );
}
