"use client";

import { IndexNumbers } from "@/components/community/IndexTick";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  DEMO_CHAT_ROOMS,
  DEMO_CHAT_ROOMS_MORE,
  DEMO_CHAT_ROOMS_US,
  DEMO_CHAT_ROOMS_US_MORE,
  DEMO_MARKET_ROOM,
  DEMO_MARKET_ROOM_US,
  DEMO_ROOM_INDEXES,
  DEMO_ROOM_INDEXES_US,
} from "@/lib/demo-community";
import { byPeople, type RoomInfo } from "@/lib/host-rooms";
import { withQuote, type Quote } from "@/lib/live-quotes";
import { KrBadge } from "./Flags";
import { useLiveQuotes, useRoomInfo, useRollingLine } from "./host-room-data";
import { HostStockChat } from "./HostStockChat";
import { Img } from "./Img";
import { FlashCell } from "./quote-flash";

// 04 '실시간 인기 채팅방' 카드의 몸통(탭 · 방 · 더보기)과, '더보기'를 누르면 뜨는 영웅문S# 채팅방 목록(12/9 동동 요청, 석이 확인 필요).
// 실제 앱 화면의 짜임(닫기 · 지수 두 칸 · '국내주식' 방 · 종목 방 줄)만 코드로 그렸어요.
// 값 · 사람 수는 시연용(가상 수치), 닉네임과 글은 지어낸 것이에요(lib/demo-community.ts). 종목 이름은 섹터 DB 파일에서 옮겼어요.
// 종목 방을 누르면 그 종목 채팅방(HostStockChat)이 위에 열려요. '국내주식' 방은 모양만 있어요.
// 열면 방문 기록을 한 칸 쌓아 휴대폰의 뒤로가기로도 04에 돌아와요.
// 12/10 석이 요청: 종목 방의 'N명 참여중' · 미리보기 채팅은 가상 종목방 DB(stock_room_info)에서 읽고, 사람이 많은 방부터 세워요.
// 04 카드는 그 앞 세 방이에요. 못 읽으면 lib/demo-community.ts의 값과 순서 그대로예요. 값(등락률 · 가격)은 아직 시연용이에요.

// 04 카드의 '국내주식 · 해외주식' 탭(12/9 동동 요청)에 따라 방 · 지수 · 채팅방 모양이 달라져요.
type Market = "kr" | "us";
const MARKETS = {
  kr: {
    tab: "국내주식",
    top: DEMO_CHAT_ROOMS,
    all: [...DEMO_CHAT_ROOMS, ...DEMO_CHAT_ROOMS_MORE],
    indexes: DEMO_ROOM_INDEXES,
    marketRoom: DEMO_MARKET_ROOM,
  },
  us: {
    tab: "해외주식",
    top: DEMO_CHAT_ROOMS_US,
    all: [...DEMO_CHAT_ROOMS_US, ...DEMO_CHAT_ROOMS_US_MORE],
    indexes: DEMO_ROOM_INDEXES_US,
    marketRoom: DEMO_MARKET_ROOM_US,
  },
};
type Room = (typeof MARKETS)["kr"]["all"][number] | (typeof MARKETS)["us"]["all"][number];

// DB에서 읽은 사람 수 · 가장 새 글로 바꿔요(그 방이 DB에 없으면 그대로).
// 사람 수 · 미리보기는 가상 종목방 DB, 값 · 등락률은 키움 현재가(DB live_quotes, 국내 종목만)에서 와요. 못 읽으면 시연용 값.
function withInfo(r: Room, info: Map<string, RoomInfo> | null, quotes: Map<string, Quote> | null): Room {
  const q = withQuote(r, quotes?.get(r.stockId));
  const x = info?.get(r.stockId);
  if (!x) return q;
  return { ...q, people: `${x.people.toLocaleString("ko-KR")}명 참여중`, nick: x.nick ?? "", message: x.message ?? "" };
}

const ALL_ROOM_IDS = [...MARKETS.kr.all, ...MARKETS.us.all].map((r) => r.stockId);
// 키움 현재가는 국내 종목만 받아요(미국 종목은 요청 형식 확인 전).
const KR_ROOM_IDS = MARKETS.kr.all.map((r) => r.stockId);

// 미국 국기 배지(15×11). 한국 배지(Flags.tsx의 KrBadge)와 같은 크기로 줄무늬만 그려요.
function UsBadge({ className = "" }: { className?: string }) {
  return (
    <span className={`block h-[11px] w-[15px] overflow-clip rounded-[2.5px] border-[0.5px] border-solid border-[#c9c9d2] bg-white ${className}`}>
      {[0, 3.4, 6.8].map((top) => (
        <span key={top} className="absolute left-0 h-[1.7px] w-full bg-[#d33b4a]" style={{ top }} />
      ))}
      <span className="absolute left-0 top-0 h-[5px] w-[6.5px] bg-[#33488f]" />
    </span>
  );
}

function rateColors(rate: string) {
  if (rate.startsWith("+")) return { color: "#e22d72", bg: "#ffeeee" };
  if (rate.startsWith("-")) return { color: "#1c4fde", bg: "#eaf1ff" };
  return { color: "#666", bg: "#f1f2f5" };
}

function Logo({ room }: { room: Room }) {
  if (room.logo === "skhynix") {
    return (
      <span className="relative block size-[44px] shrink-0 overflow-clip rounded-full border border-solid border-[#e6e6ec] bg-white">
        <Img
          src="/figma/04/logo-skhynix.png"
          width={29}
          height={24}
          className="absolute left-[6.5px] top-[9.25px] h-[23.5px] w-[29px] max-w-none object-contain"
        />
      </span>
    );
  }
  if (room.logo === "samsung") {
    return <Img src="/figma/04/logo-samsung.png" width={44} height={44} className="block size-[44px] shrink-0" />;
  }
  if (room.logo.startsWith("/")) {
    return (
      <Img
        src={room.logo}
        width={44}
        height={44}
        className="block size-[44px] shrink-0 rounded-full border border-solid border-[#e6e6ec] bg-white object-cover"
      />
    );
  }
  // 로고 그림이 없는 종목은 첫 글자 원이에요.
  return (
    <span className="flex size-[44px] shrink-0 items-center justify-center rounded-full bg-[#eef0f6] text-[17px] font-bold text-[#6b7086]">
      {room.name.slice(0, 1)}
    </span>
  );
}

function Preview({ nick: lastNick, message: lastMessage, stockId = null }: { nick: string; message: string; stockId?: string | null }) {
  // 방의 최근 글을 3초마다 한 줄씩 흘려보내요(12/10 동동 요청). 못 읽으면 넘겨받은 글 그대로예요.
  const rolling = useRollingLine(stockId);
  const nick = rolling?.nick ?? lastNick;
  const message = rolling?.message ?? lastMessage;
  return (
    <span className="flex h-[46px] w-full shrink-0 items-center overflow-hidden whitespace-nowrap rounded-[14px] bg-[#fafafc] pl-[20px] pr-[18px] text-[15px] tracking-[-0.3px]">
      {/* 글이 바뀌면(key) 새 글이 아래에서 올라와요(12/10 동동 요청, globals.css의 preview-roll) */}
      <span key={`${nick}\n${message}`} className="preview-roll flex min-w-0 flex-1 items-center">
        <span className="w-[98px] shrink-0 overflow-hidden text-ellipsis text-[#999]">{nick}</span>
        <span className="min-w-0 overflow-hidden text-ellipsis text-[#3e3e3f]">{message}</span>
      </span>
    </span>
  );
}

function RoomList({
  market,
  info,
  quotes,
  onClosed,
}: {
  market: Market;
  info: Map<string, RoomInfo> | null;
  quotes: Map<string, Quote> | null;
  onClosed: () => void;
}) {
  const m = MARKETS[market];
  const rooms = byPeople(m.all, info).map((r) => withInfo(r, info, quotes));
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const [pushed, setPushed] = useState(false);
  const [room, setRoom] = useState<Room | null>(null);
  // 위에 종목 채팅방이 열려 있을 때의 뒤로가기는 그 방만 닫아요.
  const roomOpen = useRef(false);

  useEffect(() => {
    window.history.pushState(null, "", window.location.href);
    const onPop = () => {
      if (!roomOpen.current) onClosed();
    };
    window.addEventListener("popstate", onPop);
    const t = setTimeout(() => setPushed(true), 0);
    closeRef.current?.focus();
    return () => {
      clearTimeout(t);
      window.removeEventListener("popstate", onPop);
    };
  }, [onClosed]);

  const close = () => (pushed ? window.history.back() : onClosed());
  const openRoom = (r: Room) => {
    roomOpen.current = true;
    setRoom(r);
  };
  const closeRoom = useCallback(() => {
    setRoom(null);
    // 같은 뒤로가기 신호를 이 목록이 다시 받지 않게 한 박자 뒤에 풀어요.
    setTimeout(() => (roomOpen.current = false), 0);
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !room) close();
      }}
      className="fixed inset-0 z-[70] mx-auto flex w-full max-w-[440px] flex-col bg-white pt-[env(safe-area-inset-top)] leading-[1.2] tracking-[-0.02em]"
    >
      <div className="flex h-[52px] shrink-0 items-center justify-end px-[16px]">
        <h2 id={titleId} className="sr-only">
          실시간 인기 채팅방 전체 · {m.tab}
        </h2>
        <button
          ref={closeRef}
          type="button"
          onClick={close}
          aria-label="닫고 커뮤니티 탭으로 돌아가기"
          className="flex size-[44px] items-center justify-center active:opacity-60"
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
            <path d="m2 2 16 16M18 2 2 18" stroke="#222" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[calc(24px+env(safe-area-inset-bottom))]">
        {/* 지수 */}
        <div className="flex px-[25px] pb-[18px]">
          {m.indexes.map((x, i) => (
            <div
              key={x.name}
              className={`flex min-w-0 flex-1 flex-col gap-[8px] pb-[30px] ${
                i > 0 ? "border-l border-solid border-[#e6e6ec] pl-[24px]" : ""
              }`}
            >
              <span className="flex items-center gap-[6px] text-[16px] font-bold text-[#222]">
                {x.name}
              </span>
              <span className="flex items-baseline gap-[10px] whitespace-nowrap">
                <IndexNumbers name={x.name} value={x.value} valueClass="text-[18px] font-bold text-[#666]" rateClass="text-[14px]" />
              </span>
            </div>
          ))}
        </div>

        <ul className="flex flex-col gap-[22px] px-[25px]">
          {/* '국내주식' · '해외주식' 방(모양만) */}
          <li className="flex flex-col gap-[10px]">
            <div className="flex items-center gap-[12px]">
              <span className="flex size-[44px] shrink-0 items-center justify-center rounded-full border border-solid border-[#e6e6ec] bg-white">
                {market === "kr" ? (
                  <Img src="/figma/03/flag-kr.svg" width={24} height={24} className="block size-[24px]" />
                ) : (
                  <span className="relative block h-[16px] w-[22px]">
                    <UsBadge className="absolute left-0 top-0 origin-top-left scale-[1.45]" />
                  </span>
                )}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                <span className="truncate text-[17.5px] font-medium text-[#222]">{m.marketRoom.name}</span>
                <span className="text-[14px] text-[#b6b6b6]">{m.marketRoom.people}</span>
              </span>
              <svg width="9" height="16" viewBox="0 0 9 16" fill="none" aria-hidden className="shrink-0">
                <path d="m1 1 7 7-7 7" stroke="#777" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <Preview nick={m.marketRoom.nick} message={m.marketRoom.message} />
          </li>

          {rooms.map((r) => {
            const c = rateColors(r.rate);
            return (
              <li key={r.name}>
                <button
                  type="button"
                  onClick={() => openRoom(r)}
                  aria-label={`${r.name} 채팅방 열기 · ${r.people}`}
                  className="flex w-full flex-col gap-[10px] text-left active:opacity-70"
                >
                  <span className="flex w-full items-center gap-[12px]">
                    <span className="relative block size-[46px] shrink-0">
                      <Logo room={r} />
                      {market === "us" && <UsBadge className="absolute left-[29px] top-[33px]" />}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                      <span className="truncate text-[17.5px] font-medium text-[#222]">{r.name}</span>
                      <span className="text-[14px] text-[#b6b6b6]">{r.people}</span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-[4px]">
                      <FlashCell
                        text={r.rate}
                        className="flex h-[29px] w-[100px] items-center justify-end rounded-[6px] px-[8px] text-[16px] font-medium"
                        style={{ color: c.color, backgroundColor: c.bg }}
                      />
                      <FlashCell text={r.price} className="whitespace-nowrap text-[14px] text-[#666] mr-[-2px] rounded-[3px] px-[2px]" />
                    </span>
                  </span>
                  <Preview nick={r.nick} message={r.message} stockId={r.stockId} />
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {room && (
        <HostStockChat
          name={room.name}
          code={room.code}
          stockId={room.stockId}
          price={withInfo(room, info, quotes).price}
          rate={withInfo(room, info, quotes).rate}
          people={withInfo(room, info, quotes).people}
          chat={room.chat}
          logo={room.logo}
          market={market}
          onClosed={closeRoom}
        />
      )}
    </div>
  );
}

// 04 카드 방 줄의 미리보기 채팅. 그 방의 최근 글을 3초마다 한 줄씩 흘려보내요(12/10 동동 요청, useRollingLine).
// 못 읽으면 넘겨받은 글(가장 새 글) 그대로예요.
function CardPreview({
  name,
  nick: lastNick,
  message: lastMessage,
  stockId,
  onOpen,
}: {
  name: string;
  nick: string;
  message: string;
  stockId: string;
  onOpen: () => void;
}) {
  const rolling = useRollingLine(stockId);
  const nick = rolling?.nick ?? lastNick;
  const message = rolling?.message ?? lastMessage;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${name} 채팅방 열기 · ${lastNick}: ${lastMessage}`}
      className="flex h-[46px] w-full shrink-0 items-center overflow-hidden whitespace-nowrap rounded-[14px] bg-[#fafafc] pl-[20px] pr-[18px] text-left text-[15px] font-normal leading-[1.2] tracking-[-0.3px] active:bg-[#f1f1f5]"
    >
      <span key={`${nick}\n${message}`} className="preview-roll flex min-w-0 flex-1 items-center">
        <span className="w-[92px] shrink-0 overflow-hidden text-ellipsis text-[#999]">{nick}</span>
        <span className="min-w-0 overflow-hidden text-ellipsis text-[#3e3e3f]">{message}</span>
      </span>
    </button>
  );
}

// 04 '실시간 인기 채팅방' 카드의 몸통: 탭 알약 · 방 세 줄 · '더보기'.
// 탭을 누르면 방이 바뀌고, 방(방 줄 · 미리보기 채팅)을 누르면 그 종목 채팅방이 열려요.
export function ChatRoomsBody() {
  const [market, setMarket] = useState<Market>("kr");
  const [room, setRoom] = useState<Room | null>(null);
  const [more, setMore] = useState(false);
  const closeRoom = useCallback(() => setRoom(null), []);
  const closeMore = useCallback(() => setMore(false), []);
  const m = MARKETS[market];
  const info = useRoomInfo(ALL_ROOM_IDS);
  const quotes = useLiveQuotes(KR_ROOM_IDS);
  const top = byPeople(m.all, info)
    .slice(0, m.top.length)
    .map((r) => withInfo(r, info, quotes));

  return (
    <>
      <div role="tablist" aria-label="시장" className="flex shrink-0 items-start gap-[7px]">
        {(Object.keys(MARKETS) as Market[]).map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={market === k}
            onClick={() => setMarket(k)}
            className={`relative flex h-[39px] shrink-0 items-center justify-center rounded-[19.5px] px-[22px] after:absolute after:inset-x-0 after:-inset-y-[3px] after:content-[''] ${
              market === k ? "bg-[#333]" : "bg-[#f8f8f8] active:bg-[#eee]"
            }`}
          >
            <span
              className={`whitespace-nowrap text-[15px] font-medium leading-[1.2] tracking-[-0.3px] ${
                market === k ? "text-white" : "text-[#999]"
              }`}
            >
              {MARKETS[k].tab}
            </span>
          </button>
        ))}
      </div>

      {top.map((r) => {
        const c = rateColors(r.rate);
        return (
          <div key={r.name} className="flex w-full shrink-0 flex-col items-start gap-[10px]">
            <button
              type="button"
              onClick={() => setRoom(r)}
              aria-label={`${r.name} 채팅방 열기 · ${r.people}`}
              className="flex w-full shrink-0 items-center gap-[10px] text-left active:opacity-70"
            >
              <span className="relative block size-[46px] shrink-0">
                <Logo room={r} />
                {market === "kr" ? (
                  <KrBadge className="absolute left-[29px] top-[33px]" />
                ) : (
                  <UsBadge className="absolute left-[29px] top-[33px]" />
                )}
              </span>
              {/* 이름 칸(피그마 186px)은 좁은 폰에서 줄어들어요 */}
              <span className="flex min-w-0 flex-col items-start gap-[2px] whitespace-nowrap leading-[1.2]">
                <span className="w-[186px] max-w-full overflow-hidden text-ellipsis text-[17.5px] font-medium tracking-[-0.35px] text-[#222]">
                  {r.name}
                </span>
                <span className="text-[14px] font-normal tracking-[-0.28px] text-[#b6b6b6]">{r.people}</span>
              </span>
              <span className="h-px min-w-px flex-[1_0_0]" />
              {/* 피그마에서 오른쪽 칸(100px)은 카드 안쪽 여백으로 11px 나가 있어요 */}
              <span className="mr-[-11px] flex shrink-0 flex-col items-end gap-[4px]">
                <FlashCell
                  text={r.rate}
                  className="flex h-[29px] w-[100px] shrink-0 items-center justify-end rounded-[6px] px-[8px] whitespace-nowrap text-[16px] font-medium leading-[1.2] tracking-[-0.32px]"
                  style={{ color: c.color, backgroundColor: c.bg }}
                />
                <FlashCell
                  text={r.price}
                  className="whitespace-nowrap text-[14px] font-normal leading-[1.2] tracking-[-0.28px] text-[#666] mr-[-2px] rounded-[3px] px-[2px]"
                />
              </span>
            </button>
            <CardPreview name={r.name} nick={r.nick} message={r.message} stockId={r.stockId} onOpen={() => setRoom(r)} />
          </div>
        );
      })}

      <button
        type="button"
        onClick={() => setMore(true)}
        aria-label={`실시간 인기 채팅방 ${m.tab} 더보기`}
        className="relative flex w-full shrink-0 items-center justify-center gap-[6px] pt-[4px] after:absolute after:inset-x-0 after:-inset-y-[12px] after:content-[''] active:opacity-60"
      >
        <span className="whitespace-nowrap text-[16px] font-normal leading-[1.2] tracking-[-0.32px] text-[#999]">
          더보기
        </span>
        <Img src="/figma/04/icon-chevron-gray.svg" width={16} height={16} className="block size-[16px] shrink-0" />
      </button>

      {room && (
        <HostStockChat
          name={room.name}
          code={room.code}
          stockId={room.stockId}
          price={withInfo(room, info, quotes).price}
          rate={withInfo(room, info, quotes).rate}
          people={withInfo(room, info, quotes).people}
          chat={room.chat}
          logo={room.logo}
          market={market}
          onClosed={closeRoom}
        />
      )}
      {more && <RoomList market={market} info={info} quotes={quotes} onClosed={closeMore} />}
    </>
  );
}
