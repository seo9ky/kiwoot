"use client";

import { useEffect, useId, useRef, useState } from "react";
import { birdAvatar } from "@/lib/room";
import { useRoomLines } from "./host-room-data";
import { StarToggle } from "./HostStars";
import { FlashCell } from "./quote-flash";

// 04 '실시간 인기 채팅방'의 방을 누르면 뜨는 영웅문S# 종목 채팅방(12/9 동동 요청, 석이 확인).
// 실제 앱 화면의 짜임(머리 줄 · 종목 칸 · 탭 · 안내 줄 · 채팅 줄 · 입력창 · 아래 메뉴)만 코드로 그렸어요.
// 닉네임 · 글 · 사람 수 · 값은 모두 시연용이에요(lib/demo-community.ts, 지어낸 닉네임과 글).
// 실제 앱의 '상승 하락 맞히기' 알약은 키웃키웃이 쓰지 않는 말이 들어 있어 넣지 않았어요.
// 채팅 줄은 위아래로 밀어 지난 글을 볼 수 있어요. 열면 맨 아래(가장 새 글)에서 시작하고, 위로 올리면
// 입력창 위에 가장 새 글 한 줄이 든 알약이 떠요. 누르면 맨 아래로 내려가요(실제 앱의 모양을 따름).
// 메시지 입력(12/9 동동 요청): 글을 쓰고 보내면 내 글이 맨 아래 줄에 붙어요. 이 화면을 보는 동안만 기억하고,
// 서버 · DB · 다른 사람에게 보내지 않아요(방을 닫으면 사라져요). 둥지 채팅(06)과 이어지지 않아요.
// 누를 수 있는 곳은 뒤로, 안내 줄 닫기, 이 알약, 입력창과 보내기예요.
// 해외 종목(market 'us')은 실제 앱처럼 04 위에 아래에서 올라온 시트 모양이에요(손잡이 · 종목 이름 · 해외/종목 알약).
// 시트 위쪽 어두운 곳이나 손잡이를 누르면 닫혀요. 가격 칸과 아래 메뉴는 없어요.
// 열면 방문 기록을 한 칸 쌓아 휴대폰의 뒤로가기로도 04에 돌아와요.
// 12/10 동동 요청: 둥지의 종목 시트(05-3)에서도 이 화면을 열어요(components/NestStockRoom.tsx). 값이 비면 그 칸을 비워 둬요.
// 12/10 석이 요청: 채팅 줄은 가상 영웅문S# 종목방 DB(stock_room_page, 최근 50줄)에서 읽고 5초마다 다시 읽어요.
// 가상 이용자가 문장 묶음에서 고른 글이에요(lib/crowd). 못 읽으면 lib/demo-community.ts의 지어낸 줄이에요.
// 내가 쓴 글은 전처럼 이 화면에서만 기억해요(둥지 지킴이 판정을 거치지 않아 DB에 넣지 않아요).

export type HostChatLine = { nick: string; message: string; time: string };

const MENU = ["자동일지", "소수점", "커뮤니티", "미수반대"];
const UP = "#e22d72";
const DOWN = "#1c4fde";
const ME = "나";
const MAX_LEN = 200;

export function HostStockChat({
  name,
  code,
  stockId,
  price,
  rate,
  people,
  chat,
  logo,
  market = "kr",
  backLabel = "커뮤니티 탭으로 돌아가기",
  onClosed,
}: {
  logo?: string;
  name: string;
  code: string;
  stockId?: string;
  price: string;
  rate: string;
  people: string;
  chat: readonly HostChatLine[];
  market?: "kr" | "us";
  backLabel?: string; // 뒤로 버튼의 읽기 글(둥지에서 열면 '둥지로 돌아가기')
  onClosed: () => void;
}) {
  const backRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const [pushed, setPushed] = useState(false);
  const [notice, setNotice] = useState(true);
  const listRef = useRef<HTMLUListElement>(null);
  const [away, setAway] = useState(false);

  // 열면 가장 새 글이 보이게 맨 아래에서 시작해요.
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  const onScroll = () => {
    const el = listRef.current;
    if (el) setAway(el.scrollHeight - el.scrollTop - el.clientHeight > 60);
  };
  const toBottom = () => {
    const el = listRef.current;
    if (!el) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ top: el.scrollHeight, behavior: calm ? "auto" : "smooth" });
  };
  // 내가 보낸 글은 이 화면에서만 기억해요(어디에도 보내지 않아요).
  const [mine, setMine] = useState<HostChatLine[]>([]);
  const [text, setText] = useState("");
  const dbLines = useRoomLines(stockId ?? null);
  const base: readonly HostChatLine[] = dbLines ?? chat;
  const lines = mine.length ? [...base, ...mine] : base;
  const last = lines[lines.length - 1];

  useEffect(() => {
    const el = listRef.current;
    if (el && mine.length) el.scrollTop = el.scrollHeight;
  }, [mine.length]);

  // DB에서 새 글이 오면, 맨 아래를 보던 중일 때만 따라 내려가요(위 글을 읽는 중이면 아래 알약만 바뀌어요).
  const newestId = dbLines?.[dbLines.length - 1]?.id ?? null;
  useEffect(() => {
    const el = listRef.current;
    if (el && newestId !== null && !away) el.scrollTop = el.scrollHeight;
    // away는 읽기만 해요(바뀔 때마다 내리지 않게).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newestId]);

  const sendMine = () => {
    const message = text.trim();
    if (!message) return;
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    setMine((v) => [...v, { nick: ME, message, time }]);
    setText("");
  };

  useEffect(() => {
    window.history.pushState(null, "", window.location.href);
    const onPop = () => onClosed();
    window.addEventListener("popstate", onPop);
    const t = setTimeout(() => setPushed(true), 0);
    backRef.current?.focus();
    return () => {
      clearTimeout(t);
      window.removeEventListener("popstate", onPop);
    };
  }, [onClosed]);

  const back = () => (pushed ? window.history.back() : onClosed());

  const color = rate.startsWith("-") ? DOWN : rate.startsWith("+") ? UP : "#666";
  const us = market === "us";
  const count = people.replace(/[^0-9,]/g, "");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onKeyDown={(e) => {
        if (e.key === "Escape") back();
      }}
      className={`fixed inset-0 z-[70] mx-auto flex w-full max-w-[440px] flex-col leading-[1.2] tracking-[-0.02em] ${us ? "" : "bg-white"}`}
      style={
        us
          ? { background: "linear-gradient(to bottom, rgba(0,0,0,.2) 0, rgba(0,0,0,.2) calc(22% + 30px), #fff calc(22% + 30px))" }
          : undefined
      }
    >
      {us ? (
        <>
          <button type="button" onClick={back} aria-label={`닫고 ${backLabel}`} className="h-[22%] shrink-0" />
          <div className="shrink-0 rounded-t-[28px] bg-white shadow-[0_-4px_16px_rgba(0,0,0,0.12)]">
            <h2 id={titleId} className="sr-only">
              {name} 채팅방
            </h2>
            <button
              ref={backRef}
              type="button"
              onClick={back}
              aria-label="채팅방 닫기"
              className="flex h-[30px] w-full items-center justify-center"
            >
              <i className="h-[5px] w-[54px] rounded-full bg-[#c9c9d1]" />
            </button>
            <div className="flex h-[52px] items-center gap-[10px] px-[22px]" aria-hidden>
              <span className="flex size-[28px] shrink-0 items-center justify-center rounded-full bg-[#eaf2ff]">
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <circle cx="6" cy="6" r="4.3" stroke="#2f7df6" strokeWidth="1.6" />
                  <path d="m9.4 9.4 3.2 3.2" stroke="#2f7df6" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              </span>
              <span className="min-w-0 flex-1 truncate text-[17px] font-medium text-[#2f7df6]">{name}</span>
              <span className="flex shrink-0 rounded-[15px] bg-[#ececef] p-[3px] text-[12px]">
                <span className="px-[9px] py-[4px] text-[#888]">해외</span>
                <span className="rounded-[12px] bg-white px-[9px] py-[4px] font-bold text-[#222]">종목</span>
              </span>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* 머리 줄 */}
          <header className="shrink-0 bg-[#2d2b69] pt-[env(safe-area-inset-top)]">
            <div className="flex h-[56px] items-center gap-[14px] pl-[12px] pr-[16px]">
              <button
                ref={backRef}
                type="button"
                onClick={back}
                aria-label={backLabel}
                className="flex size-[44px] shrink-0 items-center justify-center active:opacity-60"
              >
                <svg width="26" height="20" viewBox="0 0 26 20" fill="none" aria-hidden>
                  <path d="M10 2 2 10l8 8M2 10h22" stroke="#fff" strokeOpacity=".75" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <h2 id={titleId} className="min-w-0 flex-1 truncate text-[19px] font-bold text-white">
                커뮤니티
                <span className="sr-only"> · {name} 채팅방</span>
              </h2>
              <svg width="6" height="24" viewBox="0 0 6 24" fill="#fff" aria-hidden className="shrink-0">
                <circle cx="3" cy="3" r="2.2" />
                <circle cx="3" cy="12" r="2.2" />
                <circle cx="3" cy="21" r="2.2" />
              </svg>
            </div>
          </header>

          {/* 종목 칸 */}
          <div className="flex shrink-0 items-center gap-[12px] px-[10px] pb-[6px] pt-[10px]">
            <div className="flex h-[58px] min-w-0 flex-1 items-center rounded-[6px] border border-solid border-[#c9c9d1]">
              <div className="flex min-w-0 flex-1 flex-col justify-center gap-[3px] pl-[8px]">
                <div className="flex items-center gap-[8px]">
                  {/* 별(12/10 동동 요청): 누르면 03 '즐겨보는 종목'의 '관심종목'에 담겨요(이 브라우저에만, HostStars.tsx). */}
                  <StarToggle stock={{ name, rate, price, logo, stockId }} />
                  <span className="min-w-0 truncate text-[19px] font-bold text-[#222] max-[400px]:text-[17px]">{name}</span>
                </div>
                <div className="flex items-center gap-[5px] whitespace-nowrap text-[12px] text-[#444]">
                  <span className="font-bold text-[#2d2b69]">통합</span>
                  <span className="flex size-[14px] items-center justify-center rounded-[2px] bg-[#3f9a57] text-[10px] font-bold text-white">
                    신
                  </span>
                  <span>{code}</span>
                  <span>NXT거래가능</span>
                </div>
              </div>
              <svg width="14" height="8" viewBox="0 0 14 8" fill="none" className="mx-[10px] shrink-0 max-[400px]:hidden">
                <path d="m1 1 6 6 6-6" stroke="#888" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className="flex h-full w-[44px] shrink-0 items-center justify-center border-l border-solid border-[#c9c9d1] max-[400px]:w-[38px]">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                  <circle cx="10.5" cy="10.5" r="7" stroke="#777" strokeWidth="1.5" />
                  <path d="m16 16 5 5" stroke="#777" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </span>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-[3px] whitespace-nowrap" style={{ color }}>
              <FlashCell
                text={price.replace("원", "")}
                className="text-[26px] font-bold leading-[1.1] max-[400px]:text-[22px] mr-[-2px] rounded-[3px] px-[2px]"
              />
              <FlashCell text={rate} className="flex items-center gap-[6px] text-[13px] mr-[-2px] rounded-[3px] px-[2px]" />
            </div>
          </div>

          {/* 채팅 · 토론 · 트레이더 · 팔로우 탭 줄은 뺐어요(12/9 동동 요청). */}
          <i className="h-px shrink-0 bg-[#e3e3e9]" aria-hidden />
          <div className="flex h-[52px] shrink-0 items-center justify-end px-[22px]" aria-hidden>
            <span className="flex rounded-[15px] bg-[#ececef] p-[3px] text-[12px]">
              <span className="px-[9px] py-[4px] text-[#888]">국내</span>
              <span className="rounded-[12px] bg-white px-[9px] py-[4px] font-bold text-[#222]">종목</span>
            </span>
          </div>
        </>
      )}
      <i className="h-[6px] shrink-0 bg-[#f1f2f5]" aria-hidden />

      {/* 사람 수 */}
      <div className="flex h-[46px] shrink-0 items-center gap-[6px] bg-white px-[24px] text-[13px] text-[#777]">
        <svg width="14" height="14" viewBox="0 0 14 14" fill="#999" aria-hidden>
          <circle cx="7" cy="4" r="3" />
          <path d="M1 13c0-3 2.7-4.6 6-4.6s6 1.6 6 4.6H1Z" />
        </svg>
        <span aria-label={`${count}명 참여중`}>{count}</span>
      </div>

      {/* 안내 줄 */}
      {notice && (
        <div className="flex h-[38px] shrink-0 items-center gap-[6px] bg-[#f1f2f5] pl-[22px] pr-[14px]">
          <svg width="16" height="15" viewBox="0 0 16 15" aria-hidden className="shrink-0">
            <path d="M8 1 15.2 14H.8L8 1Z" fill="#888" />
            <path d="M8 5.6v4.2M8 11.4v1" stroke="#fff" strokeWidth="1.3" strokeLinecap="round" />
          </svg>
          <p className="min-w-0 flex-1 truncate text-[14px] text-[#444]">
            투자 권유, 리딩 · 허위정보 제공, 개인정보 공유 모두 금지
          </p>
          <button
            type="button"
            onClick={() => setNotice(false)}
            aria-label="안내 닫기"
            className="relative flex size-[24px] shrink-0 items-center justify-center after:absolute after:-inset-[10px] after:content-[''] active:opacity-60"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
              <path d="m1 1 10 10M11 1 1 11" stroke="#555" strokeWidth="1.3" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      )}

      {/* 채팅 줄 */}
      <div className="relative min-h-0 flex-1 bg-white">
        <ul
            ref={listRef}
            onScroll={onScroll}
            tabIndex={0}
            aria-label="채팅"
            className="h-full overflow-y-auto overscroll-contain px-[22px] pb-[14px] pt-[6px]"
          >
          {lines.map((c, i) => (
            <li key={"id" in c ? `db${c.id}` : `l${i}`} className="flex items-start gap-[6px] py-[9px]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={birdAvatar(c.nick)} alt="" draggable={false} className="size-[27px] shrink-0 rounded-full object-cover" />
              <span className="w-[84px] shrink-0 truncate pt-[4px] text-[15px] text-[#999]">{c.nick}</span>
              <p className="min-w-0 flex-1 break-words pt-[3px] text-[16px] text-[#222]">
                {c.message}
                <span className="ml-[8px] whitespace-nowrap text-[11px] text-[#aaa]">{c.time}</span>
              </p>
            </li>
          ))}
        </ul>
        {away && last && (
          <button
            type="button"
            onClick={toBottom}
            aria-label="가장 새 채팅으로 내려가기"
            className="absolute inset-x-[22px] bottom-[12px] flex min-h-[46px] items-center gap-[12px] rounded-[23px] bg-[#555]/90 py-[8px] pl-[24px] pr-[22px] text-left active:bg-[#444]/90"
          >
            <span className="min-w-0 flex-1 truncate text-[15px] text-white">{last.message}</span>
            <svg width="14" height="8" viewBox="0 0 14 8" fill="none" aria-hidden className="shrink-0">
              <path d="m1 1 6 6 6-6" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}
      </div>

      {/* 입력창 */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMine();
        }}
        className={`flex h-[54px] shrink-0 items-center gap-[10px] border-t border-solid border-[#d9d9de] bg-white px-[16px] ${us ? "mb-[env(safe-area-inset-bottom)]" : ""}`}
      >
        <span className="flex size-[30px] shrink-0 items-center justify-center rounded-full bg-[#f1f2f5]" aria-hidden>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path d="M7 1v12M1 7h12" stroke="#333" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        </span>
        <span className="flex h-[36px] min-w-0 flex-1 items-center gap-[8px] rounded-[18px] bg-[#f1f2f5] pl-[8px] pr-[6px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={birdAvatar(ME)} alt="" className="size-[24px] shrink-0 rounded-full object-cover" />
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={MAX_LEN}
            enterKeyHint="send"
            autoComplete="off"
            aria-label="메시지 입력"
            placeholder="메시지 입력"
            className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-[#222] outline-none placeholder:text-[#aaa]"
          />
          {text.trim() ? (
            <button
              type="submit"
              aria-label="보내기"
              className="relative flex size-[28px] shrink-0 items-center justify-center rounded-full bg-[#2d2b69] after:absolute after:-inset-[8px] after:content-[''] active:opacity-70"
            >
              <svg width="12" height="13" viewBox="0 0 12 13" fill="none" aria-hidden>
                <path d="M6 12V1.5M1.5 6 6 1.5 10.5 6" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          ) : (
            <span className="shrink-0 px-[8px] text-[18px] font-bold text-[#333]" aria-hidden>
              #
            </span>
          )}
        </span>
      </form>

        {/* 아래 메뉴(모양만) */}
      {!us && (
        <div className="shrink-0 bg-[#f6f6f8] pb-[env(safe-area-inset-bottom)]" aria-hidden>
          <div className="flex h-[73px] items-center gap-[26px] overflow-clip border-t-[0.5px] border-solid border-[#ccc] bg-[#f6f6f8] py-[7px] pl-[7px]">
            <div className="flex size-[59px] shrink-0 flex-col items-center justify-center gap-[3px] rounded-[4.5px] bg-[#b43a6b]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/figma/04/icon-menu.svg" alt="" className="h-[18.3px] w-[24.7px]" />
              <span className="text-[12.5px] font-bold leading-[15px] tracking-[1.5px] text-white">메뉴</span>
            </div>
            <div className="flex min-w-0 items-center gap-[30px] overflow-clip whitespace-nowrap text-[16px] text-[#999]">
              {MENU.map((m) => (
                <span key={m} className={m === "커뮤니티" ? "shrink-0 font-bold text-[#222]" : "shrink-0"}>
                  {m}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
