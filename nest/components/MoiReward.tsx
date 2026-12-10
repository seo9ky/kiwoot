"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from "react";
import { ensureSignedIn, getSupabaseBrowser } from "@/lib/supabase-browser";

// 관련 종목 목록 맨 끝의 '모이 받기'(12/10 동동 요청, 기획서 6절, DB 변경 41번, 규칙 · 글은 가안 · 관리자 확인 필요).
// 리포트(게시물 · 관련 종목)를 끝까지 내려 보면 나오고, 누르면 모이를 받아요. 둥지마다 한 번이에요.
// - 둥지에 들어오면 moi_report_start()로 일회용 토큰을 받고, 누를 때 moi_report_claim()에 그 토큰을 내요.
//   로그인(익명 계정)이 없으면 누를 때 만들고 토큰을 받아요(보기만으로 익명 계정을 만들지 않아요).
// - 받은 수는 DB가 돌려준 값만 보여 줘요. 41번 전이거나 못 읽으면 이 칸을 그리지 않아요.
// - 모이는 신호 · 투표 결과에 쓰지 않고, 현금으로 바꾸지 않아요.

type Answer = { ok?: boolean; code?: string; token?: string; moi?: number } | null;
type State = "hidden" | "ready" | "busy" | "done" | "fail";

export function MoiReward({ nestId }: { nestId: number }) {
  const [state, setState] = useState<State>("hidden");
  const [moi, setMoi] = useState<number | null>(null);
  const token = useRef<string | null>(null);

  useEffect(() => {
    const db = getSupabaseBrowser();
    if (!db) return;
    let alive = true;
    (async () => {
      const { data, error } = await db.rpc("moi_report_start", { p_nest_id: nestId });
      const a = data as Answer;
      if (!alive || error || !a) return; // 41번 전이면 그리지 않아요
      if (a.code === "claimed") setState("done");
      else if (a.code === "ready" || a.code === "not_signed_in") {
        token.current = a.token ?? null;
        setState("ready");
      }
    })();
    return () => {
      alive = false;
    };
  }, [nestId]);

  async function claim() {
    const db = getSupabaseBrowser();
    if (!db || state === "busy") return;
    setState("busy");
    try {
      if (!token.current) {
        if (!(await ensureSignedIn(db))) return setState("fail");
        const start = await db.rpc("moi_report_start", { p_nest_id: nestId });
        const s = start.data as Answer;
        if (start.error || !s) return setState("fail");
        if (s.code === "claimed") return setState("done");
        token.current = s.token ?? null;
        if (!token.current) return setState("fail");
      }
      const { data, error } = await db.rpc("moi_report_claim", { p_nest_id: nestId, p_token: token.current });
      const a = data as Answer;
      token.current = null;
      if (error || !a?.ok) return setState("fail");
      if (typeof a.moi === "number") setMoi(a.moi);
      setState("done");
    } catch {
      setState("fail");
    }
  }

  if (state === "hidden") return null;
  const done = state === "done";
  return (
    <li className="py-[10px]">
      <div className="flex items-center gap-[10px] rounded-[14px] bg-[#fff8e6] px-[14px] py-[10px]">
        <img src="/figma/06/icon-moi.svg" alt="" draggable={false} className="size-[20px] shrink-0" />
        <p className="min-w-0 flex-1 text-[13px] leading-[18px] text-[#7a5a12]" role="status">
          {done
            ? moi !== null
              ? `모이를 받았어요 · 내 모이 ${moi.toLocaleString("ko-KR")}`
              : "이 둥지의 모이는 받았어요"
            : state === "fail"
              ? "모이를 받지 못했어요. 다시 눌러 주세요"
              : "리포트를 끝까지 봤어요 · 둥지마다 한 번"}
        </p>
        {!done && (
          <button
            type="button"
            onClick={() => void claim()}
            disabled={state === "busy"}
            className="h-[32px] shrink-0 rounded-[16px] bg-[#f5b400] px-[14px] text-[13px] font-bold text-white active:opacity-70 disabled:opacity-50"
          >
            {state === "busy" ? "받는 중…" : "모이 받기"}
          </button>
        )}
      </div>
    </li>
  );
}
