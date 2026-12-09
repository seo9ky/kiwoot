"use client";

import { useEffect, useState } from "react";
import { agoLabel, postTime } from "@/lib/room";
import { getSupabaseBrowser } from "@/lib/supabase-browser";

// 05 · 07 키무새 게시물의 작성자 줄 아래 글(12/10 석이 요청, 영웅문S# '키움증권알리미' 게시물의 '5시간 전 · 조회수 1' 모양).
// - 열린 둥지는 '방금 전 · N분 전 · N시간 전'(1분마다 다시 씀), 닫힌 둥지는 전처럼 '12/09 19:30 · 닫힌 둥지'.
// - 조회수는 DB nest_views(DB 변경 38번)에서 SQL이 센 값이에요. 한 사람이 한 둥지에 1만 올려요.
//   이 브라우저에 로그인(익명 계정)이 이미 있으면 record_nest_view()로 '봄'을 남기고 수를 받아요.
//   로그인이 없으면 nest_view_count()로 수만 읽어요(보기만으로 익명 계정을 만들지 않아요, 08 하트와 같은 규칙).
//   못 읽으면(38번 전 포함) 조회수는 빼요(지어낸 숫자를 쓰지 않아요).
export function PostMeta({
  nestId,
  openedAt,
  open,
}: {
  nestId: number;
  openedAt: string;
  open: boolean;
}) {
  // 처음 그릴 때는 서버와 같은 글(게시 시각)로 두고, 브라우저에서 '몇 전'으로 바꿔요.
  const [now, setNow] = useState<number | null>(null);
  const [views, setViews] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [open]);

  useEffect(() => {
    const db = getSupabaseBrowser();
    if (!db) return;
    let cancelled = false;
    (async () => {
      const { data: auth } = await db.auth.getSession();
      const res = auth.session
        ? await db.rpc("record_nest_view", { p_nest_id: nestId })
        : await db.rpc("nest_view_count", { p_nest_id: nestId });
      if (cancelled || res.error || res.data === null) return;
      const n = Number(res.data);
      if (Number.isFinite(n)) setViews(n);
    })();
    return () => {
      cancelled = true;
    };
  }, [nestId]);

  const when =
    open && now !== null ? agoLabel(openedAt, now) : postTime(openedAt);
  return (
    <span className="text-[14px] leading-[18px] text-[#999]">
      {when}
      {!open && " · 닫힌 둥지"}
      {views !== null && ` · 조회수 ${views.toLocaleString("ko-KR")}`}
    </span>
  );
}
