"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ALERT_SHOW_MS,
  NEST_BELL_EVENT,
  NEST_BELL_KEY,
  alertBanner,
  alertCandidates,
  alertHiddenOn,
  settleAlerts,
  type AlertBanner,
  type AlertNest,
} from "@/lib/nest-alert";
import { storageGet } from "@/lib/safe-storage";
import { getSupabaseBrowser } from "@/lib/supabase-browser";

// 새 둥지 알림창(12/10 석이 요청, 모양 · 글은 가안). 규칙은 lib/nest-alert.ts.
// 어느 화면에 있든(운영자 화면 · 02 로딩 빼고) 새 둥지가 열리면 화면 위에 휴대폰 알림처럼 내려와요.
// 10초마다 최근 30개 둥지의 번호 · 닫힘만 읽고(04 스토리 줄의 StoryRefresh와 같은 간격), 새 둥지는 종목 줄이 생긴 뒤에 알려요.
// 켜고 끄기는 키웃키웃 화면 머리의 종(둥지 알림, localStorage kiwoot-nest-bell-off)이에요. 꺼 둔 동안에도 기준은 고쳐서, 다시 켜도 지난 알림이 쏟아지지 않아요.
// 이 브라우저 화면 안의 알림이에요. 휴대폰 푸시 알림은 보내지 않고, 서버 · DB에 아무것도 쓰지 않아요.

const POLL_MS = 10_000;
const RECENT = 30;

type NestRow = { id: number; title: string | null; closes_at: string; closed_at: string | null };

function bellOn(): boolean {
  return storageGet(NEST_BELL_KEY) !== "1";
}

async function readRecent(): Promise<AlertNest[] | null> {
  const db = getSupabaseBrowser();
  if (!db) return null;
  const { data, error } = await db
    .from("nests")
    .select("id, title, closes_at, closed_at")
    .order("opened_at", { ascending: false })
    .limit(RECENT)
    .returns<NestRow[]>();
  if (error || !data) return null;
  return data.map((n) => ({ id: n.id, title: n.title ?? "", closesAt: n.closes_at, closedAt: n.closed_at }));
}

async function readReady(ids: number[]): Promise<Set<number> | null> {
  if (ids.length === 0) return new Set();
  const db = getSupabaseBrowser();
  if (!db) return null;
  const { data, error } = await db
    .from("nest_signals")
    .select("nest_id")
    .in("nest_id", ids)
    .limit(1000)
    .returns<{ nest_id: number }[]>();
  if (error || !data) return null;
  return new Set(data.map((r) => r.nest_id));
}

export function NestOpenAlert() {
  const pathname = usePathname();
  const router = useRouter();
  const known = useRef<Set<number> | null>(null);
  const [banner, setBanner] = useState<AlertBanner | null>(null);
  const [shown, setShown] = useState(false);
  const dragFrom = useRef<number | null>(null);
  const [dragY, setDragY] = useState(0);

  // 읽기: 탭이 가려져 있으면 쉬고, 다시 보이면 바로 한 번 봐요.
  useEffect(() => {
    let alive = true;
    let busy = false;
    const check = async () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      try {
        const rows = await readRecent();
        if (!alive || !rows) return;
        const now = new Date();
        const cands = alertCandidates(known.current, rows, now);
        const ready = await readReady(cands.map((n) => n.id));
        if (!alive || !ready) return;
        const { known: next, fresh } = settleAlerts(known.current, rows, ready, now);
        known.current = next;
        const b = alertBanner(fresh);
        if (b && bellOn()) setBanner(b);
      } finally {
        busy = false;
      }
    };
    void check();
    const timer = setInterval(check, POLL_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  // 알림창이 생기면 내려오고, 정해 둔 시간 뒤 올라가요.
  useEffect(() => {
    if (!banner) return;
    setDragY(0);
    const raf = requestAnimationFrame(() => setShown(true));
    const t = setTimeout(() => setShown(false), ALERT_SHOW_MS);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
    };
  }, [banner]);

  // 올라간 뒤 지워요.
  useEffect(() => {
    if (shown || !banner) return;
    const t = setTimeout(() => setBanner(null), 300);
    return () => clearTimeout(t);
  }, [shown, banner]);

  // 종으로 알림을 끄면 떠 있던 알림창도 바로 올려요.
  useEffect(() => {
    const onBell = () => {
      if (!bellOn()) setShown(false);
    };
    window.addEventListener(NEST_BELL_EVENT, onBell);
    window.addEventListener("storage", onBell);
    return () => {
      window.removeEventListener(NEST_BELL_EVENT, onBell);
      window.removeEventListener("storage", onBell);
    };
  }, []);

  if (!banner || alertHiddenOn(pathname)) return null;

  function open() {
    if (!banner) return;
    setShown(false);
    if (pathname !== banner.href) router.push(banner.href);
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[80] mx-auto w-full max-w-[440px] px-[8px] pt-[calc(env(safe-area-inset-top)+8px)]">
      <div
        role="status"
        aria-live="polite"
        className={`pointer-events-auto touch-none select-none transition-[transform,opacity] duration-300 ease-[cubic-bezier(.2,.8,.3,1)] motion-reduce:transition-none ${
          shown ? "opacity-100" : "opacity-0"
        }`}
        style={{ transform: shown ? `translateY(${Math.min(0, dragY)}px)` : "translateY(-120%)" }}
        // 위로 밀면 닫혀요(30px 넘게). 그냥 누르면 그 둥지로 가요.
        onPointerDown={(e) => {
          dragFrom.current = e.clientY;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (dragFrom.current !== null) setDragY(e.clientY - dragFrom.current);
        }}
        onPointerUp={(e) => {
          const dy = dragFrom.current === null ? 0 : e.clientY - dragFrom.current;
          dragFrom.current = null;
          setDragY(0);
          if (dy < -30) setShown(false);
          else if (Math.abs(dy) < 8) open();
        }}
        onPointerCancel={() => {
          dragFrom.current = null;
          setDragY(0);
        }}
      >
        <button
          type="button"
          onClick={(e) => {
            // 손가락 · 마우스는 위 onPointerUp이 처리해요. 키보드(Enter · Space)만 여기로 와요.
            if (e.detail === 0) open();
          }}
          aria-label={`${banner.heading}. ${banner.body}. 누르면 열어요`}
          className="flex w-full items-start gap-[10px] rounded-[20px] border border-[#e6e1fb] bg-white/90 px-[14px] py-[12px] text-left shadow-[0px_8px_24px_0px_rgba(60,40,140,0.18)] backdrop-blur-[12px]"
        >
          <img src="/figma/06/kimusae.svg" alt="" className="size-[38px] shrink-0 rounded-[10px] bg-[#f4f1ff]" />
          <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
            <span className="flex items-center justify-between text-[12px] leading-[1.2] text-[#8986a1]">
              <span className="font-semibold">키웃키웃</span>
              <span>지금</span>
            </span>
            <span className="text-[15px] leading-[1.3] font-bold text-[#222]">{banner.heading}</span>
            <span className="line-clamp-2 text-[14px] leading-[1.35] text-[#444]">{banner.body}</span>
          </span>
        </button>
      </div>
    </div>
  );
}
