"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import { getSupabaseBrowser } from "@/lib/supabase-browser";

// 출석 모이(12/10 석이, 노션 '둥지지킴이 (관리감독) 기획 및 기술' 6절, DB 변경 43번, 규칙 · 글은 가안).
// 04 커뮤니티 탭에 들어오면 하루 한 번(서울 날짜) moi_attend()로 출석 모이 1개를 받아요.
// 이 브라우저에 로그인(익명 계정)이 이미 있을 때만 불러요(보기만으로 익명 계정을 만들지 않아요).
// 처음 받은 날에만 화면 아래에 2초 안내가 떠요. 내 모이 수는 DB가 돌려준 값 그대로예요. 43번 전이면 아무 일도 없어요.
export function MoiAttend() {
  const [moi, setMoi] = useState<number | null>(null);

  useEffect(() => {
    const db = getSupabaseBrowser();
    if (!db) return;
    let alive = true;
    (async () => {
      const { data: session } = await db.auth.getSession();
      if (!session.session) return;
      const { data, error } = await db.rpc("moi_attend");
      const a = data as { code?: string; moi?: number } | null;
      if (alive && !error && a?.code === "done" && typeof a.moi === "number") setMoi(a.moi);
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (moi === null) return;
    const t = setTimeout(() => setMoi(null), 2400);
    return () => clearTimeout(t);
  }, [moi]);

  if (moi === null) return null;
  return (
    <div
      role="status"
      className="pointer-events-none fixed bottom-[120px] left-1/2 z-50 flex -translate-x-1/2 items-center gap-[8px] whitespace-nowrap rounded-[20px] bg-[#222]/85 px-[16px] py-[10px] text-[14px] text-white"
    >
      <img src="/figma/06/icon-moi.svg" alt="" draggable={false} className="size-[18px]" />
      출석 모이 1개를 받았어요 · 내 모이 {moi.toLocaleString("ko-KR")}
    </div>
  );
}
