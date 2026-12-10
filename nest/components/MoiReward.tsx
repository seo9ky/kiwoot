"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from "react";
import { ensureSignedIn, getSupabaseBrowser } from "@/lib/supabase-browser";

// 관련 종목 목록 맨 끝의 '모이 받기'(12/10 동동 요청, 기획서 6절, DB 변경 41번, 규칙 · 글은 가안 · 관리자 확인 필요).
// 리포트(게시물 · 관련 종목)를 끝까지 내려 보면 나오고, 누르면 모이를 받아요. 둥지마다 한 번이에요.
// - 토큰은 두 단계예요(12/10 도연, DB 변경 44번, 기획서 6절 '순서대로 봤는지 확인', 가안):
//   둥지에 들어오면 moi_report_start()로 일회용 토큰을 받고, 이 칸이 화면에 보이면 moi_report_seen()으로 새 토큰으로 바꾸고,
//   누를 때 moi_report_claim()에 바꾼 토큰을 내요. 서버는 seen을 거친 토큰만 받아요.
//   44번 전이면(moi_report_seen이 없으면) 전처럼 start 토큰을 그대로 내요.
//   로그인(익명 계정)이 없으면 누를 때 만들고 토큰을 받아요(보기만으로 익명 계정을 만들지 않아요).
// - 받은 수는 DB가 돌려준 값만 보여 줘요. 41번 전이거나 못 읽으면 이 칸을 그리지 않아요.
// - 모이는 신호 · 투표 결과에 쓰지 않고, 현금으로 바꾸지 않아요.

type Answer = { ok?: boolean; code?: string; token?: string; moi?: number } | null;
type State = "hidden" | "ready" | "busy" | "done" | "fail";
type Seen = "ok" | "claimed" | "fail";

// DB에 그 함수가 아직 없을 때의 오류(44번 전)
function missing(error: { code?: string } | null): boolean {
  return error?.code === "PGRST202" || error?.code === "42883";
}

export function MoiReward({ nestId }: { nestId: number }) {
  const [state, setState] = useState<State>("hidden");
  const [moi, setMoi] = useState<number | null>(null);
  const token = useRef<string | null>(null);
  const seen = useRef(false); // 지금 토큰이 seen 단계를 지났는지(44번 전이면 늘 true로 둬요)
  const seenRun = useRef<Promise<Seen> | null>(null);
  const box = useRef<HTMLLIElement | null>(null);

  // 목록 끝을 봤다고 알리고 새 토큰으로 바꿔요. 화면에 보일 때와 누를 때가 겹쳐도 한 번만 불러요.
  function markSeen(): Promise<Seen> {
    if (seen.current) return Promise.resolve("ok");
    if (seenRun.current) return seenRun.current;
    const db = getSupabaseBrowser();
    const t = token.current;
    if (!db || !t) return Promise.resolve("fail");
    const run = (async (): Promise<Seen> => {
      try {
        const { data, error } = await db.rpc("moi_report_seen", { p_nest_id: nestId, p_token: t });
        if (missing(error)) {
          seen.current = true; // 44번 전: start 토큰을 그대로 내요
          return "ok";
        }
        const a = data as Answer;
        if (error || !a) return "fail";
        if (a.code === "claimed") return "claimed";
        if (a.code === "seen" && a.token) {
          token.current = a.token;
          seen.current = true;
          return "ok";
        }
        token.current = null; // 못 쓰는 토큰이에요. 누를 때 처음부터 다시 받아요
        return "fail";
      } catch {
        return "fail";
      } finally {
        seenRun.current = null;
      }
    })();
    seenRun.current = run;
    return run;
  }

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
        seen.current = false;
        setState("ready");
      }
    })();
    return () => {
      alive = false;
    };
  }, [nestId]);

  // 이 칸이 화면에 보이면(목록을 끝까지 내리면) 봤다고 알려요. 토큰이 아직 없으면(로그인 전) 누를 때 알려요.
  const shown = state !== "hidden";
  useEffect(() => {
    const el = box.current;
    if (!shown || !el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting) || !token.current || seen.current) return;
        void markSeen().then((r) => {
          if (r === "claimed") setState("done");
          if (r !== "fail") io.disconnect();
        });
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => io.disconnect();
    // markSeen은 ref만 읽어요
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, nestId]);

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
        seen.current = false;
        if (!token.current) return setState("fail");
      }
      // 누를 수 있으면 이 칸이 화면에 보이는 거예요. 아직 알리지 못했으면 지금 알려요.
      const step = await markSeen();
      if (step === "claimed") return setState("done");
      if (step === "fail" || !token.current) return setState("fail");
      const { data, error } = await db.rpc("moi_report_claim", { p_nest_id: nestId, p_token: token.current });
      const a = data as Answer;
      token.current = null;
      seen.current = false;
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
    <li ref={box} className="py-[10px]">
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
