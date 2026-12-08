"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { StockRoom } from "@/components/SignalBoard";
import { storageGet, storageSet } from "@/lib/safe-storage";
import { Img } from "./Img";

// 영웅문S# 기존 영역(03 주식 탭 · 04 커뮤니티 탭)에서 누르면 반응하는 곳들(12/8 동동 요청, 석이 확인).
// 모두 눌렀다는 표시만 해요. 실제 알림 · 새로고침 · 공감 · 스크랩 기능은 없고, DB에도 쓰지 않아요.
// 값은 시연용(lib/demo-community.ts)이에요.

// ── 머리 줄의 종(알림) ─────────────────────────────────────────
// 누르면 종에 금지 표시(빗금)가 생기고, 다시 누르면 사라져요. 03 · 04가 같은 상태를 보게 이 브라우저에 남겨요.
// 저장소가 막힌 환경에서는 이 탭에서만 기억해요.
// 누를 때마다 화면 가운데에 안내가 2초 떠요: 종만 보이면 '알림이 설정되었어요', 금지 표시가 붙으면 '알림이 해제되었어요'.
const BELL_KEY = "kiwoot-host-bell-off";
const BELL_EVENT = "kiwoot:host-bell";
let bellMemory: boolean | null = null;

function subscribeBell(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(BELL_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(BELL_EVENT, onChange);
  };
}

function bellOff(): boolean {
  return bellMemory ?? storageGet(BELL_KEY) === "1";
}

export function BellButton() {
  // 서버에서는 모르니 켜진 종(피그마 그대로)으로 그려요.
  const off = useSyncExternalStore(subscribeBell, bellOff, () => false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2000);
    return () => clearTimeout(t);
  }, [toast]);

  function press() {
    const next = !off;
    bellMemory = storageSet(BELL_KEY, next ? "1" : "0") ? null : next;
    window.dispatchEvent(new Event(BELL_EVENT));
    setToast(next ? "알림이 해제되었어요" : "알림이 설정되었어요");
  }

  return (
    <>
    <button
      type="button"
      onClick={press}
      aria-pressed={off}
      aria-label={off ? "알림 꺼짐 · 누르면 켜요" : "알림 켜짐 · 누르면 꺼요"}
      className="relative block size-[29px] shrink-0 after:absolute after:-inset-[8px] after:content-[''] active:opacity-70"
    >
      {/* 종은 피그마 아이콘(icon-bell.svg)의 선 그대로예요. 빗금만 더했어요. */}
      <svg aria-hidden viewBox="0 0 29 29" fill="none" className="block size-[29px]">
        <path
          d="M7.25 12.0833C7.25 10.1605 8.01384 8.31645 9.37348 6.95681C10.7331 5.59717 12.5772 4.83333 14.5 4.83333C16.4228 4.83333 18.2669 5.59717 19.6265 6.95681C20.9862 8.31645 21.75 10.1605 21.75 12.0833V17.5208L23.925 20.5417H5.075L7.25 17.5208V12.0833Z"
          stroke={off ? "#999" : "#333"}
          strokeWidth="2"
          strokeLinejoin="round"
          className="transition-[stroke] duration-200"
        />
        <path
          d="M12.0833 24.1667C12.0833 24.8076 12.3379 25.4223 12.7912 25.8755C13.2444 26.3287 13.8591 26.5833 14.5 26.5833C15.1409 26.5833 15.7556 26.3287 16.2088 25.8755C16.6621 25.4223 16.9167 24.8076 16.9167 24.1667"
          stroke={off ? "#999" : "#333"}
          strokeWidth="2"
          strokeLinecap="round"
          className="transition-[stroke] duration-200"
        />
        {/* 금지 표시: 바탕색 굵은 선 위에 빗금을 얹어 종의 선과 겹쳐 보이지 않게 해요. */}
        <g
          className={`transition-opacity duration-200 motion-reduce:transition-none ${off ? "opacity-100" : "opacity-0"}`}
        >
          <path d="M5 4.5 24 25" stroke="#f4f1ff" strokeWidth="5.5" strokeLinecap="round" />
          <path d="M5 4.5 24 25" stroke="#333" strokeWidth="2" strokeLinecap="round" />
        </g>
      </svg>
    </button>
    {/* 안내는 둥지의 토스트와 같은 모양인데, 화면 가운데에 띄우고 바탕을 조금 더 비치게 했어요(12/8 동동 요청: 둥지는 아래 · 90%, 여기는 가운데 · 60%). 바탕이 옅어도 흰 글씨가 읽히게 뒤를 살짝 흐려요. 폭은 글자 길이에 맞춰요. */}
    {toast && (
      <p
        role="status"
        className="fixed top-1/2 left-1/2 z-[70] flex w-max max-w-[calc(100%-48px)] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-[24px] bg-[#222]/60 backdrop-blur-[3px] px-[24px] py-[14px] whitespace-nowrap text-center text-[15px] leading-[18px] font-medium tracking-normal text-white shadow-[0px_4px_16px_0px_rgba(0,0,0,0.12)]"
      >
        {toast}
      </p>
    )}
    </>
  );
}

// ── 새로고침(04 '실시간 인기 채팅방', 03 '지금 이 순간' · '오늘의 시장') ──────
// 누를 때마다 아이콘만 제자리에서 한 바퀴(360도) 돌아요. 값은 시연용이라 바뀌지 않아요.
export function RefreshButton() {
  const [turns, setTurns] = useState(0);
  return (
    <button
      type="button"
      onClick={() => setTurns((t) => t + 1)}
      aria-label="새로고침"
      className="relative block size-[24px] shrink-0 after:absolute after:-inset-[10px] after:content-['']"
    >
      <Img
        src="/figma/04/icon-refresh.svg"
        width={24}
        height={24}
        className="block size-[24px] transition-transform duration-[600ms] ease-in-out motion-reduce:transition-none"
        style={{ transform: `rotate(${turns * 360}deg)` }}
      />
    </button>
  );
}

// ── 실시간 인기 채팅방의 미리보기 채팅 ──────────────────────────
// 누르면 그 종목의 종목방(05-3 기존 종목방 자리 표시, 둥지의 종목 시트에서 여는 것과 같은 화면)이 열려요.
export function ChatPreview({
  name,
  nick,
  message,
}: {
  name: string;
  nick: string;
  message: string;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`${name} 종목방 열기 · ${nick}: ${message}`}
        className="flex h-[46px] w-full shrink-0 items-center whitespace-nowrap rounded-[14px] bg-[#fafafc] pl-[20px] pr-[18px] text-left text-[15px] font-normal leading-[1.2] tracking-[-0.3px] active:bg-[#f1f1f5]"
      >
        <span className="w-[92px] shrink-0 overflow-hidden text-ellipsis text-[#999]">{nick}</span>
        <span className="min-w-0 overflow-hidden text-ellipsis text-[#3e3e3f]">{message}</span>
      </button>
      {open && <StockRoom name={name} backLabel="커뮤니티 탭으로 돌아가기" onClosed={close} />}
    </>
  );
}

// ── '지금 주목받고 있는 토론' 카드 아래 줄 ──────────────────────
// 하트는 빨갛게 차고(수 +1), 스크랩은 보라색이 돼요. 색은 둥지 게시물(components/PostActions.tsx)과 같아요.
// 이 화면을 보는 동안만 기억해요(시연용 값이라 DB · 브라우저에 남기지 않아요).
export function DiscussionActions({ likes, comments }: { likes: string; comments: string }) {
  const [liked, setLiked] = useState(false);
  const [scrapped, setScrapped] = useState(false);
  const base = Number(likes.replace(/,/g, ""));
  const shown = Number.isFinite(base) ? (base + (liked ? 1 : 0)).toLocaleString("ko-KR") : likes;
  const sub = "whitespace-nowrap text-[14px] font-normal leading-[1.2] tracking-[-0.28px]";

  return (
    <div className="flex w-full shrink-0 items-center gap-[6px]">
      <button
        type="button"
        onClick={() => setLiked((v) => !v)}
        aria-pressed={liked}
        aria-label={`하트 ${shown}`}
        className="relative flex shrink-0 items-center gap-[6px] after:absolute after:-inset-[10px] after:content-[''] active:opacity-70"
      >
        <svg aria-hidden viewBox="0 0 20 20" className="block size-[20px] shrink-0">
          <path
            d="M10 16.5C4 12.5 2.5 9.8 2.5 7.3C2.5 5.2 4.1 3.6 6.1 3.6C7.6 3.6 9 4.4 10 5.8C11 4.4 12.4 3.6 13.9 3.6C15.9 3.6 17.5 5.2 17.5 7.3C17.5 9.8 16 12.5 10 16.5Z"
            fill={liked ? "#ff4d6d" : "none"}
            stroke={liked ? "#ff4d6d" : "#B6B6B6"}
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span aria-hidden className={`${sub} ${liked ? "text-[#ff4d6d]" : "text-[#b6b6b6]"}`}>
          {shown}
        </span>
      </button>
      <span className="h-px w-[12px] shrink-0" />
      <Img src="/figma/04/icon-comment.svg" width={20} height={20} className="block size-[20px] shrink-0" />
      <span className={`${sub} text-[#b6b6b6]`}>{comments}</span>
      <span className="h-px min-w-px flex-[1_0_0]" />
      <button
        type="button"
        onClick={() => setScrapped((v) => !v)}
        aria-pressed={scrapped}
        aria-label="스크랩"
        className="relative block shrink-0 after:absolute after:-inset-[10px] after:content-[''] active:opacity-70"
      >
        <svg aria-hidden viewBox="0 0 20 20" className="block size-[20px]">
          <path
            d="M5 3H15V17L10 13.5L5 17V3Z"
            fill={scrapped ? "#6a42de" : "none"}
            stroke={scrapped ? "#6a42de" : "#999999"}
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </div>
  );
}

// ── 03 주식 탭 '내계좌'의 눈 아이콘 ─────────────────────────────
// 누르면 금액을 가려 '0원'을 '-원'으로 보여 주고, 다시 누르면 돌아와요. 금액은 시연용 값(0원)이에요.
// 카드 모양은 피그마 03 그대로예요(components/intro/HeroesHome.tsx에서 옮김).
const A3 = "/figma/03";

export function AccountCard() {
  const [hidden, setHidden] = useState(false);
  const amount = hidden ? "-원" : "0원";
  return (
    <div className="flex w-full shrink-0 flex-col items-start gap-[9px] rounded-[26px] bg-white px-[25px] pt-[27px] pb-[21px]">
      <div className="flex w-full items-center gap-[10px]">
        <span className="flex items-center justify-center rounded-[12px] bg-[#f0ebfc] px-[13.5px] py-px text-[15px] font-medium leading-[22px] tracking-[-0.3px] text-[#6a42de]">
          내계좌
        </span>
        <span className="truncate text-[17px] font-medium leading-[1.2] tracking-[-0.34px] text-[#222]">1234-5678 [위탁종합]</span>
        <Img src={`${A3}/icon-account-chevron.svg`} width={24} height={19} className="block h-[19.2px] w-[24.2px] shrink-0" />
        <span className="h-px min-w-px flex-1" />
        <Img src={`${A3}/icon-copy.svg`} width={24} height={20} className="block h-[20px] w-[24px] shrink-0" />
        <button
          type="button"
          onClick={() => setHidden((v) => !v)}
          aria-pressed={hidden}
          aria-label={hidden ? "금액 가림 · 누르면 보여요" : "금액 보임 · 누르면 가려요"}
          className="relative block size-[22px] shrink-0 after:absolute after:-inset-[10px] after:content-[''] active:opacity-70"
        >
          <Img src={`${A3}/icon-eye.svg`} width={22} height={22} className="block size-[22px]" />
        </button>
      </div>
      <span className="h-px w-full bg-[#e2e2e2]" />
      <div className="flex h-[37px] w-full items-center justify-between pt-[11px] whitespace-nowrap">
        <span className="text-[16.5px] leading-[20px] tracking-[-0.33px] text-[#999]">국내주식 평가금액</span>
        <span className="text-[19px] font-bold leading-[23px] tracking-[-0.38px] text-[#222]">{amount}</span>
      </div>
      <div className="flex w-full items-center justify-between whitespace-nowrap">
        <span className="text-[16.5px] leading-[20px] tracking-[-0.33px] text-[#999]">총 평가손익</span>
        <span className="text-[19px] font-bold leading-[23px] tracking-[-0.38px] text-[#222]">{amount}</span>
      </div>
      <div className="flex w-full items-center justify-center gap-[6px] pt-[10px]">
        <span className="text-[16px] leading-[1.2] tracking-[-0.32px] text-[#999]">펼치기</span>
        <Img src={`${A3}/icon-expand.svg`} width={21} height={21} className="block size-[20.8px]" />
      </div>
    </div>
  );
}
