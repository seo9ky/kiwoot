"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { HOST_ROOMS } from "@/lib/demo-community";
import { useRoomInfo } from "./host-room-data";

// 영웅문S# 아래 한 줄 띠에 흐르는 채팅(12/10 동동 요청, 간격은 가안).
// 04 '실시간 인기 채팅방' 방들의 가장 새 글(가상 종목방 DB, stock_room_info)을 5초마다 한 방씩 돌아가며 보여요.
// 올라오는 움직임 없이 글자만 바로 바뀌어요(같은 날 동동 요청. 처음에는 3초마다 · 아래에서 올라왔어요).
// 글은 DB에서 읽은 그대로이고, 못 읽으면(DB 연결 없음 · 글 없음) 원래 띠 문구(fallback)예요.

const IDS = HOST_ROOMS.map((r) => r.stockId);
const STEP_MS = 5_000;

export function BandChat({ fallback }: { fallback: ReactNode }) {
  const info = useRoomInfo(IDS);
  const items = useMemo(
    () =>
      HOST_ROOMS.flatMap((r) => {
        const message = info?.get(r.stockId)?.message;
        return message ? [{ name: r.name, message }] : [];
      }),
    [info],
  );
  const [step, setStep] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") setStep((n) => n + 1);
    }, STEP_MS);
    return () => clearInterval(timer);
  }, []);

  if (items.length === 0) return <>{fallback}</>;
  const item = items[step % items.length];
  return (
    <p
      aria-live="off"
      className="relative min-w-0 truncate text-[14.5px] leading-[20px] tracking-[-0.29px] text-[#333]"
    >
      <b className="font-bold">{item.name}</b> {item.message}
    </p>
  );
}
