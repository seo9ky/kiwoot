"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { markPost, parseHostPosts } from "@/lib/host-posts";
import { storageGet, storageSet } from "@/lib/safe-storage";
import { AlertCenter, CommentSheet, ShareSheet, type DiscussionPost, type MyComment } from "./HostMenuScreens";
import { Img } from "./Img";
import { useLiveQuotes } from "./host-room-data";
import { DEMO_HOLDINGS, holdingsFor, pctText, usdOf, usdText, wonText, type HoldingRow } from "@/lib/demo-account";
import { INDEX_STEP_MS, wavePrice } from "@/lib/demo-index";

// 영웅문S# 기존 영역(03 주식 탭 · 04 커뮤니티 탭)에서 누르면 반응하는 곳들(12/8 동동 요청, 석이 확인).
// 모두 눌렀다는 표시만 해요. 실제 알림 · 새로고침 · 공감 · 스크랩 기능은 없고, DB에도 쓰지 않아요.
// 값은 시연용(lib/demo-community.ts)이에요.

// ── 머리 줄의 종(알림) ─────────────────────────────────────────
// 누르면 종에 금지 표시(빗금)가 생기고, 다시 누르면 사라져요. 03 · 04가 같은 상태를 보게 이 브라우저에 남겨요.
// 저장소가 막힌 환경에서는 이 탭에서만 기억해요.
// 누를 때마다 화면 가운데에 안내가 2초 떠요: 종만 보이면 '알림이 설정되었어요', 금지 표시가 붙으면 '알림이 해제되었어요'.
// 12/10 석이 요청: 키웃키웃 화면(05 · 07 · 08 · 키무새 프로필)의 머리 줄에도 같은 종을 둬요(scope "nest").
// 키웃키웃 종은 영웅문S# 종과 따로 기억하고, 안내 글에 '둥지'를 붙여요.
// 12/10 석이 요청: 키웃키웃 종이 켜져 있으면 새 둥지가 열릴 때 화면 위에 알림창이 떠요(components/NestOpenAlert.tsx,
// 키와 신호 이름은 lib/nest-alert.ts의 NEST_BELL_KEY · NEST_BELL_EVENT와 같아요). 영웅문S# 종은 전처럼 표시만 해요.
type BellScope = "host" | "nest";
const BELL: Record<BellScope, { key: string; event: string; on: string; off: string }> = {
  host: { key: "kiwoot-host-bell-off", event: "kiwoot:host-bell", on: "알림이 설정되었어요", off: "알림이 해제되었어요" },
  nest: { key: "kiwoot-nest-bell-off", event: "kiwoot:nest-bell", on: "둥지 알림이 설정되었어요", off: "둥지 알림이 해제되었어요" },
};
const bellMemory: Record<BellScope, boolean | null> = { host: null, nest: null };

export function BellButton({ scope = "host" }: { scope?: BellScope }) {
  const cfg = BELL[scope];
  const subscribe = useCallback(
    (onChange: () => void) => {
      window.addEventListener("storage", onChange);
      window.addEventListener(cfg.event, onChange);
      return () => {
        window.removeEventListener("storage", onChange);
        window.removeEventListener(cfg.event, onChange);
      };
    },
    [cfg.event],
  );
  // 서버에서는 모르니 켜진 종(피그마 그대로)으로 그려요.
  const off = useSyncExternalStore(subscribe, () => bellMemory[scope] ?? storageGet(cfg.key) === "1", () => false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2000);
    return () => clearTimeout(t);
  }, [toast]);

  function press() {
    const next = !off;
    bellMemory[scope] = storageSet(cfg.key, next ? "1" : "0") ? null : next;
    window.dispatchEvent(new Event(cfg.event));
    setToast(next ? cfg.off : cfg.on);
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

// ── '팔로워 급상승 TOP3' · 프로필 카드의 팔로우 버튼 ─────────────
// 누르면 파란 '팔로우'가 회색 테두리의 '팔로잉'으로 바뀌고, 다시 누르면 돌아와요(12/9 동동 요청, 실제 앱 모양).
// 누른 닉네임을 이 브라우저(localStorage `kiwoot-host-follows`)에 남겨요(12/9 동동 요청: 다른 화면에 다녀오거나 목록을 열면
// 풀려 있던 것을 고침). 04 카드와 목록 화면의 같은 닉네임은 같이 바뀌어요. 저장소가 막힌 환경에서는 이 탭에서만 기억해요.
// 누르거나 취소하면 화면 아래에 알림이 2초 떠요(12/10 석이 요청: '○○ 님을 팔로우했어요.' · '○○ 님 팔로우를 취소했어요.').
// 실제로 팔로우하지 않고 팔로워 수도 바뀌지 않아요(시연용 값). 01 설정 창의 '새 이용자로'에서 같이 지워요.
const FOLLOW_KEY = "kiwoot-host-follows";
const FOLLOW_EVENT = "kiwoot:host-follows";
let followMemory: string | null = null;

function subscribeFollow(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(FOLLOW_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(FOLLOW_EVENT, onChange);
  };
}
// 닉네임들을 줄바꿈으로 이은 글 하나로 남겨요(닉네임에는 줄바꿈이 없어요).
const followRaw = () => followMemory ?? storageGet(FOLLOW_KEY) ?? "";

export function FollowToggle({ name }: { name: string }) {
  // 서버에서는 모르니 '팔로우'로 그려요.
  const raw = useSyncExternalStore(subscribeFollow, followRaw, () => "");
  const on = raw.split("\n").includes(name);
  // 누를 때마다 화면 아래에 안내가 2초 떠요(12/10 석이 요청, 둥지 게시물의 스크랩 · 하트 알림과 같은 모양).
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2000);
    return () => clearTimeout(t);
  }, [toast]);
  const toggle = () => {
    const rest = followRaw().split("\n").filter((n) => n && n !== name);
    const next = (on ? rest : [...rest, name]).join("\n");
    followMemory = storageSet(FOLLOW_KEY, next) ? null : next;
    window.dispatchEvent(new Event(FOLLOW_EVENT));
    setToast(on ? `${name} 님 팔로우를 취소했어요.` : `${name} 님을 팔로우했어요.`);
  };
  return (
    <>
    <button
      type="button"
      onClick={toggle}
      aria-pressed={on}
      aria-label={on ? `${name} 팔로잉 · 누르면 취소` : `${name} 팔로우`}
      className={`relative flex h-[38px] w-[68px] shrink-0 items-center justify-center rounded-[19px] border border-solid bg-white after:absolute after:-inset-[4px] after:content-[''] active:opacity-70 ${
        on ? "border-[#dcdce2]" : "border-[#3f8dfb]"
      }`}
    >
      <span
        className={`whitespace-nowrap text-[15px] font-normal leading-[1.2] tracking-[-0.3px] ${
          on ? "text-[#333]" : "text-[#3f8dfb]"
        }`}
      >
        {on ? "팔로잉" : "팔로우"}
      </span>
    </button>
    {toast &&
      createPortal(
        <p
          role="status"
          className="fixed bottom-[calc(env(safe-area-inset-bottom)+104px)] left-1/2 z-[95] flex w-[calc(100%-48px)] max-w-[392px] -translate-x-1/2 items-center justify-center rounded-[24px] bg-[#222]/90 px-[20px] py-[14px] text-center text-[15px] leading-[18px] font-medium tracking-[-0.02em] text-white shadow-[0px_4px_16px_0px_rgba(0,0,0,0.12)]"
        >
          {toast}
        </p>,
        document.body,
      )}
    </>
  );
}

// ── '지금 주목받고 있는 토론' 카드 아래 줄 ──────────────────────
// 하트는 빨갛게 차고(수 +1), 스크랩은 보라색이 돼요. 색은 둥지 게시물(components/PostActions.tsx)과 같아요.
// 누른 좋아요 · 스크랩과 내 댓글은 이 브라우저(localStorage `kiwoot-host-posts`, 계산은 lib/host-posts.ts)에 남겨요
// (12/9 동동 요청: 프로필 홈의 '최근활동' · '투자정보' 탭에 보이게). 서버 · DB에는 쓰지 않아요.
// 저장소가 막힌 환경에서는 이 탭에서만 기억해요. 01 설정 창의 '새 이용자로'에서 같이 지워요.
const POSTS_KEY = "kiwoot-host-posts";
const POSTS_EVENT = "kiwoot:host-posts";
let postsMemory: string | null = null;

function subscribePosts(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(POSTS_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(POSTS_EVENT, onChange);
  };
}
const postsRaw = () => postsMemory ?? storageGet(POSTS_KEY) ?? "";

export function DiscussionActions({ likes, comments, post }: { likes: string; comments: string; post: DiscussionPost }) {
  // 서버에서는 모르니 아무것도 안 누른 모양으로 그려요.
  const raw = useSyncExternalStore(subscribePosts, postsRaw, () => "");
  const mark = useMemo(() => parseHostPosts(raw)[post.title], [raw, post.title]);
  const liked = Boolean(mark?.liked);
  const scrapped = Boolean(mark?.scrapped);
  const mine: MyComment[] = mark?.comments ?? [];
  const change = (c: { liked?: boolean; scrapped?: boolean; comment?: string }) => {
    const next = JSON.stringify(markPost(parseHostPosts(postsRaw()), post, c, new Date().toISOString()));
    postsMemory = storageSet(POSTS_KEY, next) ? null : next;
    window.dispatchEvent(new Event(POSTS_EVENT));
  };
  // 댓글 화면(12/9 동동 요청): 댓글 아이콘을 누르면 원문과 댓글이 있는 화면이 열려요. 내가 쓴 글은 수에 더해요.
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [closeComments] = useState(() => () => setCommentsOpen(false));
  const commentBase = Number(comments.replace(/,/g, ""));
  const commentShown = Number.isFinite(commentBase) ? (commentBase + mine.length).toLocaleString("ko-KR") : comments;
  const base = Number(likes.replace(/,/g, ""));
  const shown = Number.isFinite(base) ? (base + (liked ? 1 : 0)).toLocaleString("ko-KR") : likes;
  const sub = "whitespace-nowrap text-[14px] font-normal leading-[1.2] tracking-[-0.28px]";

  return (
    <div className="flex w-full shrink-0 items-center gap-[6px]">
      <button
        type="button"
        onClick={() => change({ liked: !liked })}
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
      <button
        type="button"
        onClick={() => setCommentsOpen(true)}
        aria-label={`댓글 ${commentShown} · 누르면 원문과 댓글`}
        aria-haspopup="dialog"
        className="relative flex shrink-0 items-center gap-[6px] after:absolute after:-inset-[10px] after:content-[''] active:opacity-70"
      >
        <Img src="/figma/04/icon-comment.svg" width={20} height={20} className="block size-[20px] shrink-0" />
        <span aria-hidden className={`${sub} text-[#b6b6b6]`}>
          {commentShown}
        </span>
      </button>
      {commentsOpen && (
        <CommentSheet post={post} count={commentShown} mine={mine} onAdd={(text) => change({ comment: text })} onClosed={closeComments} />
      )}
      <span className="h-px min-w-px flex-[1_0_0]" />
      <button
        type="button"
        onClick={() => change({ scrapped: !scrapped })}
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
// 누르면 금액을 '-원'으로 가리고, 다시 누르면 돌아와요.
// 카드 모양은 피그마 03 그대로예요(components/intro/HeroesHome.tsx에서 옮김).
const A3 = "/figma/03";
// 시연용 가짜 계좌번호(피그마 03 그대로)
const ACCOUNT_NO = "1234-5678";
// 평가금액 · 평가손익 · 보유종목은 지어낸 계좌예요(12/10 석이 요청, lib/demo-account.ts). 영웅문S# 기존 영역이라 화면에 표시는
// 두지 않아요(루트 CLAUDE.md 3절 8번 · docs/decisions.md). 국내는 삼성전자 · SK하이닉스, 해외는 엔비디아를 들고 있고,
// 평가금액 · 손익은 보유종목에서 계산해요(국내 현재가는 키움 현재가, 못 읽으면 적어 둔 값). 손익은 오르면 빨강, 내리면 파랑.
const HOLDING_IDS = DEMO_HOLDINGS.filter((h) => h.market === "kr").map((h) => h.stockId);
const pnlColor = (n: number) => (n > 0 ? "text-[#e22d72]" : n < 0 ? "text-[#1c4fde]" : "text-[#222]");

export function AccountCard({ market = "kr" }: { market?: "kr" | "us" }) {
  const [hidden, setHidden] = useState(false);
  const [copied, setCopied] = useState(0);
  // 펼침은 국내 · 해외가 따로 기억해요(12/9 동동 요청): 국내에서 펼쳐도 해외는 접힌 채예요.
  const [open, setOpen] = useState({ kr: false, us: false });
  const expanded = open[market];
  // 국내 · 해외는 따로예요(12/10 동동이 정함): 국내 화면은 국내 보유종목(삼성전자 · SK하이닉스)과 그 합계,
  // 해외 화면은 해외 보유종목(엔비디아 · 테슬라)과 그 합계만 보여요.
  const quotes = useLiveQuotes(HOLDING_IDS);
  // 현재가가 움직여요(12/10 동동 요청, 석이 확인 필요): 국내 종목은 키움 현재가를 읽으면 그 값 그대로(10초마다),
  // 못 읽은 국내 종목과 해외 종목은 적어 둔 지어낸 값 둘레에서 3초마다 조금씩 움직이는 지어낸 값이에요(lib/demo-index.ts의 wavePrice).
  // 평가금액 · 평가손익은 이 현재가로 다시 계산돼요. 처음 그릴 때는 적어 둔 값 그대로예요.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const read = () => setNow(Date.now());
    const first = setTimeout(read, 0);
    const t = setInterval(read, INDEX_STEP_MS);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  const live = useMemo(() => {
    const m = new Map<string, number>();
    if (now !== null) for (const h of DEMO_HOLDINGS) m.set(h.stockId, wavePrice(h.stockId, h.price, h.market, now));
    quotes?.forEach((q, id) => m.set(id, q.price));
    return m;
  }, [quotes, now]);
  const book = holdingsFor(market, live);
  // 보유종목 정렬(12/10 동동 요청): '더보기' 자리의 버튼을 누르면 보유금액순(기본, 평가금액 큰 순) ↔ 보유수량순(수량 많은 순)으로 바뀌어요.
  // 화면을 보는 동안만 기억해요. 같은 값이면 원래 순서 그대로예요.
  const [sort, setSort] = useState<"value" | "qty">("value");
  const rows = book.rows
    .map((r, i) => ({ r, i }))
    .sort((a, b) => (sort === "value" ? b.r.value - a.r.value : b.r.qty - a.r.qty) || a.i - b.i)
    .map(({ r }) => r);
  // 해외 화면의 원화 · 달러 보기(12/10 동동 요청): 평가금액 줄의 '원화' 글자를 누르면 '달러'로, 다시 누르면 '원화'로 바뀌어요. 기본은 원화이고 화면을 보는 동안만 기억해요.
  // 달러는 환율을 곱하기 전 값(수량 × 현재가), 원화는 지어낸 환율을 곱한 값이에요.
  const [unit, setUnit] = useState<"krw" | "usd">("krw");
  const usd = market === "us" && unit === "usd";
  const usdSum = book.rows.reduce((s, r) => ({ value: s.value + usdOf(r).value, pnl: s.pnl + usdOf(r).pnl }), { value: 0, pnl: 0 });
  const blank = usd ? "-" : "-원";
  const amount = hidden ? blank : usd ? usdText(usdSum.value) : wonText(book.value);
  const pnl = hidden ? blank : usd ? usdText(usdSum.pnl, true) : wonText(book.pnl, true);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(0), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  // 복사 아이콘: 시연용 가짜 계좌번호를 복사하고 아래에 안내를 2초 띄워요(12/9 동동 요청). 복사가 막힌 환경에서도 안내는 떠요.
  function copy() {
    navigator.clipboard?.writeText(ACCOUNT_NO).catch(() => {});
    setCopied((n) => n + 1);
  }

  return (
    <div className="flex w-full shrink-0 flex-col items-start gap-[9px] rounded-[26px] bg-white px-[25px] pt-[27px] pb-[21px]">
      <div className="flex w-full items-center gap-[10px]">
        <span className="flex shrink-0 items-center justify-center whitespace-nowrap rounded-[12px] bg-[#f0ebfc] px-[13.5px] max-[400px]:px-[9px] py-px text-[15px] font-medium leading-[22px] tracking-[-0.3px] text-[#6a42de]">
          내계좌
        </span>
        <span className="truncate text-[17px] font-medium leading-[1.2] tracking-[-0.34px] text-[#222]">{ACCOUNT_NO} [위탁종합]</span>
        <Img src={`${A3}/icon-account-chevron.svg`} width={24} height={19} className="block h-[19.2px] w-[24.2px] shrink-0" />
        <span className="h-px min-w-px flex-1" />
        <button
          type="button"
          onClick={copy}
          aria-label="계좌번호 복사"
          className="relative block h-[20px] w-[24px] shrink-0 after:absolute after:-inset-y-[10px] after:-inset-x-[4px] after:content-[''] active:opacity-70"
        >
          <Img src={`${A3}/icon-copy.svg`} width={24} height={20} className="block h-[20px] w-[24px]" />
        </button>
        <button
          type="button"
          onClick={() => setHidden((v) => !v)}
          aria-pressed={hidden}
          aria-label={hidden ? "금액 가림 · 누르면 보여요" : "금액 보임 · 누르면 가려요"}
          className="relative block size-[22px] shrink-0 after:absolute after:-inset-y-[10px] after:-right-[10px] after:-left-[4px] after:content-[''] active:opacity-70"
        >
          <Img src={`${A3}/icon-eye.svg`} width={22} height={22} className="block size-[22px]" />
        </button>
      </div>
      <span className="h-px w-full bg-[#e2e2e2]" />
      <div className="flex h-[37px] w-full items-center justify-between pt-[11px] whitespace-nowrap">
        <span className="flex items-center gap-[8px]">
          <span className="text-[16.5px] leading-[20px] tracking-[-0.33px] text-[#999]">{market === "us" ? "해외주식" : "국내주식"} 평가금액</span>
          {market === "us" && (
            <button
              type="button"
              onClick={() => setUnit((u) => (u === "krw" ? "usd" : "krw"))}
              aria-label={`금액 단위: ${unit === "krw" ? "원화" : "달러"} · 누르면 ${unit === "krw" ? "달러" : "원화"}로 바꿔요`}
              className="relative text-[13.5px] font-bold leading-[18px] tracking-[-0.27px] text-[#6a42de] after:absolute after:-inset-y-[12px] after:-inset-x-[8px] after:content-[''] active:opacity-70"
            >
              {unit === "krw" ? "원화" : "달러"}
            </button>
          )}
        </span>
        <span className="text-[19px] font-bold leading-[23px] tracking-[-0.38px] text-[#222]">{amount}</span>
      </div>
      <div className="flex w-full items-center justify-between whitespace-nowrap">
        <span className="text-[16.5px] leading-[20px] tracking-[-0.33px] text-[#999]">총 평가손익</span>
        <span className={`text-[19px] font-bold leading-[23px] tracking-[-0.38px] ${hidden ? "text-[#222]" : pnlColor(book.pnl)}`}>{pnl}</span>
      </div>
      {/* 펼치면 보유종목 현황이 나와요(12/9 동동 요청, 국내 · 해외 같은 모양). 12/10 석이: 지어낸 보유종목(lib/demo-account.ts)을 보여요. 실제 앱의 도구 줄(종목진단 · 계산기 · 알림 · 감시주문)은 동동 요청으로 뺐어요. */}
      {expanded && (
        <div className="flex w-full flex-col gap-[16px] pt-[14px]">
          <div className="flex w-full items-center justify-between whitespace-nowrap">
            <span className="text-[19px] font-medium leading-[1.2] tracking-[-0.38px] text-[#222]">보유종목 현황</span>
            <button
              type="button"
              onClick={() => setSort((s) => (s === "value" ? "qty" : "value"))}
              aria-label={`정렬: ${sort === "value" ? "보유금액순" : "보유수량순"} · 누르면 ${sort === "value" ? "보유수량순" : "보유금액순"}으로 바꿔요`}
              className="relative flex items-center gap-[4px] text-[15px] leading-[1.2] tracking-[-0.3px] text-[#666] after:absolute after:-inset-[10px] after:content-[''] active:opacity-70"
            >
              {sort === "value" ? "보유금액순" : "보유수량순"}
              <svg aria-hidden viewBox="0 0 16 16" className="block size-[16px]" fill="none">
                <path d="M5 2.5v11m0 0L2.5 11M5 13.5 7.5 11M11 13.5v-11m0 0L8.5 5M11 2.5 13.5 5" stroke="#666" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
          <ul className="flex w-full flex-col">
            {rows.map((r) => (
              <HoldingLine key={r.stockId} r={r} hidden={hidden} usd={usd} />
            ))}
          </ul>
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((o) => ({ ...o, [market]: !o[market] }))}
        aria-expanded={expanded}
        className="flex w-full items-center justify-center gap-[6px] pt-[10px] active:opacity-70"
      >
        <span className="text-[16px] leading-[1.2] tracking-[-0.32px] text-[#999]">{expanded ? "접기" : "상세 종목 보기"}</span>
        <Img
          src={`${A3}/icon-expand.svg`}
          width={21}
          height={21}
          className={`block size-[20.8px] ${expanded ? "rotate-180" : ""}`}
        />
      </button>
      {/* 실제 앱처럼 화면 아래(한 줄 띠 바로 위)에 뜨는 어두운 안내 */}
      {copied > 0 && (
        <p
          role="status"
          className="fixed bottom-[calc(env(safe-area-inset-bottom)+96px)] left-1/2 z-[70] w-max max-w-[calc(100%-48px)] -translate-x-1/2 rounded-[10px] bg-[#333]/95 px-[14px] py-[9px] text-center text-[15px] leading-[20px] tracking-[-0.3px] whitespace-nowrap text-white"
        >
          계좌번호가 복사되었습니다.
        </p>
      )}
    </div>
  );
}

// 보유종목 한 줄: 로고 · 이름 · 수량과 평균 단가 / 평가금액 · 평가손익(수익률)
function HoldingLine({ r, hidden, usd = false }: { r: HoldingRow; hidden: boolean; usd?: boolean }) {
  const avg = r.market === "us" ? `$${r.avg.toFixed(2)}` : wonText(r.avg);
  const blank = usd ? "-" : "-원";
  const value = usd ? usdText(usdOf(r).value) : wonText(r.value);
  const pnl = usd ? usdText(usdOf(r).pnl, true) : wonText(r.pnl, true);
  return (
    <li className="flex w-full items-center gap-[10px] border-b border-solid border-[#f0f0f3] py-[12px] last:border-b-0">
      <Img
        src={`/logos/stocks/${r.stockId}.png`}
        width={40}
        height={40}
        className="block size-[40px] shrink-0 rounded-[20px] border border-solid border-[#e6e6ec] bg-white object-cover"
      />
      <span className="flex min-w-0 flex-col gap-[3px]">
        <span className="truncate text-[17px] font-medium leading-[1.2] tracking-[-0.34px] text-[#222]">{r.name}</span>
        <span className="truncate text-[13.5px] leading-[1.2] tracking-[-0.27px] text-[#999]">
          {r.qty}주 · 평균 {hidden ? "-" : avg}
        </span>
      </span>
      <span className="h-px min-w-px flex-1" />
      <span className="flex shrink-0 flex-col items-end gap-[3px] whitespace-nowrap">
        <span className="text-[16.5px] font-bold leading-[1.2] tracking-[-0.33px] text-[#222]">{hidden ? blank : value}</span>
        <span className={`text-[13.5px] leading-[1.2] tracking-[-0.27px] ${hidden ? "text-[#999]" : pnlColor(r.pnl)}`}>
          {hidden ? blank : `${pnl} (${pctText(r.pnlPct)})`}
        </span>
      </span>
    </li>
  );
}

// ── 03 국기 줄(국내 · 해외 바꾸기, 12/9 동동 요청 · 석이 확인 필요) ─────────────
// 태극기 · 성조기를 누르면 내계좌의 첫 줄과 그 아래 카드가 국내 · 해외로 바뀌어요. 화면을 보는 동안만 기억해요.
// 태극기는 동동이 준 그림(flag-kr-full.png, 가운데를 정사각형으로 자름), 성조기 · 시계는 코드로 그린 도형이에요.
// 해외 쪽은 실제 앱 화면의 짜임만 옮겼고 값은 넣지 않았어요.
export function MarketSwitch({ banner, kr, us }: { banner: ReactNode; kr: ReactNode; us: ReactNode }) {
  const [market, setMarket] = useState<"kr" | "us">("kr");
  const isUs = market === "us";
  const cell = "flex size-[34px] items-center justify-center rounded-[17px] transition-colors duration-200";
  return (
    <>
      <div className="flex h-[55px] w-full shrink-0 items-center justify-between gap-[8px] pt-[11px] pl-[5px]">
        <div className="flex min-w-0 shrink-0 items-center gap-[8px]">
          <div role="tablist" aria-label="시장" className="flex h-[44px] w-[84px] shrink-0 items-center justify-between rounded-[22px] bg-[#e3ddf2] px-[5px]">
            <button type="button" role="tab" aria-selected={!isUs} aria-label="국내" onClick={() => setMarket("kr")} className={`${cell} ${isUs ? "" : "bg-white"}`}>
              <Img
                src={`${A3}/flag-kr-full.png`}
                width={24}
                height={24}
                className={`block size-[24px] rounded-[12px] border border-solid border-[#e3e5ea] object-cover ${isUs ? "opacity-50 grayscale" : ""}`}
              />
            </button>
            <button type="button" role="tab" aria-selected={isUs} aria-label="해외" onClick={() => setMarket("us")} className={`${cell} ${isUs ? "bg-white" : ""}`}>
              <span
                className={`relative block size-[24px] overflow-clip rounded-[12px] border-[1.5px] border-solid border-[#d6d9e0] bg-white ${
                  isUs ? "" : "opacity-50 mix-blend-luminosity"
                }`}
              >
                {[-1.5, 5.37, 12.25, 19.12].map((top) => (
                  <span key={top} className="absolute left-[-1.5px] h-[3.491px] w-[24px] bg-[#d33b4a]" style={{ top }} />
                ))}
                <span className="absolute top-[-1.5px] left-[-1.5px] h-[10.364px] w-[11.455px] bg-[#33488f]" />
              </span>
            </button>
          </div>
          {/* 국기 옆 장 표시(실제 앱 모양, 12/9 동동 요청). 글자만 있고 시각에 따라 바뀌지 않아요. */}
          <span className="flex shrink-0 items-center gap-[6px] text-[15px] leading-[1.2] tracking-[-0.3px] whitespace-nowrap text-[#333]">
            <span className={`size-[7px] rounded-full ${isUs ? "bg-[#f5802a]" : "bg-[#2fc6b4]"}`} />
            {isUs ? "주간거래" : "정규장"}
          </span>
        </div>
        {isUs ? (
          <span className="flex min-w-0 items-center gap-[4px]">
            <span className="truncate rounded-[6px] bg-linear-to-t from-[#e3d9fb] from-45% to-transparent to-45% px-[3px] text-[16px] font-bold leading-[22px] tracking-[-0.32px] text-[#5a2fd0] max-[400px]:text-[14px]">
              미국주식 거래시간 연장
            </span>
            <svg aria-hidden viewBox="0 0 34 34" className="block size-[34px] shrink-0">
              <circle cx="17" cy="17" r="13" fill="#fff" stroke="#b56cf0" strokeWidth="4" />
              <path d="M17 10v7.5l5 3" stroke="#6a42de" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            </svg>
          </span>
        ) : (
          banner
        )}
      </div>
      <AccountCard market={market} />
      {isUs ? us : kr}
    </>
  );
}

// ── 상품 탭 '연금 | 중개형ISA'(12/9 동동 요청) ─────────────────────
// 누른 쪽 글씨만 굵어져요. 아래 칸은 바뀌지 않아요(값이 없는 흐린 자리).
export function AssetTabs() {
  const [on, setOn] = useState<"연금" | "중개형ISA">("연금");
  return (
    <div role="tablist" className="flex items-center gap-[12px] whitespace-nowrap text-[20px] leading-[1.2] tracking-[-0.4px]">
      {(["연금", "중개형ISA"] as const).map((t, i) => (
        <span key={t} className="flex items-center gap-[12px]">
          {i > 0 && <i className="h-[16px] w-px bg-[#d0d0d8]" aria-hidden />}
          <button
            type="button"
            role="tab"
            aria-selected={on === t}
            onClick={() => setOn(t)}
            className={`relative after:absolute after:-inset-y-[12px] after:-inset-x-[6px] after:content-[''] ${
              on === t ? "font-bold text-[#222]" : "text-[#aaa]"
            }`}
          >
            {t}
          </button>
        </span>
      ))}
    </div>
  );
}

// ── 머리 줄의 점 세 개(03 · 04 · 상품 · 혜택, 12/9 동동 요청 · 석이 확인 필요) ─────────
// 누르면 뒤가 어두워지고 오른쪽 위에 영웅문S# 설정 메뉴가 떠요. 실제 앱 메뉴의 짜임을 코드로 그린 것이에요.
// 초기 홈 화면 고르기와 '하단 메뉴 변경' 켜고 끄기는 눌렀다는 표시만 하고(이 메뉴를 보는 화면에서만 기억), 나머지 줄은 모양만 있어요.
// 어두운 곳을 누르면 닫혀요.
const HOMES = ["AI 홈", "국내 홈", "해외 홈"] as const;

export function MoreMenu() {
  const [open, setOpen] = useState(false);
  const [home, setHome] = useState<(typeof HOMES)[number]>("AI 홈");
  const [bottom, setBottom] = useState(false);
  // MY알림 · 화면 공유를 누르면 메뉴가 닫히고 그 화면이 떠요(HostMenuScreens.tsx).
  const [screen, setScreen] = useState<"alerts" | "share" | null>(null);
  const [closeScreen] = useState(() => () => setScreen(null));
  const go = (to: "alerts" | "share") => {
    setOpen(false);
    setScreen(to);
  };
  // 초기 홈 화면을 고르면 화면 아래에 안내가 2초 떠요(12/9 동동 요청, 실제 앱 문구). 실제로 설정이 바뀌지는 않아요.
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2000);
    return () => clearTimeout(t);
  }, [toast]);

  const pick = (h: (typeof HOMES)[number]) => {
    setHome(h);
    setToast(`${h}이 초기 홈화면으로 설정되었습니다.`);
  };
  const row = "flex h-[52px] w-full items-center justify-between text-[18px] leading-[1.2] tracking-[-0.36px] text-[#222]";
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="더보기"
        aria-haspopup="dialog"
        aria-expanded={open}
        className="relative block h-[30px] w-[15px] shrink-0 after:absolute after:-inset-[8px] after:content-[''] active:opacity-70"
      >
        <Img src="/figma/04/icon-more.svg" width={15} height={30} className="block h-[30px] w-[15px]" />
      </button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label="초기 홈 화면 설정" className="fixed inset-0 z-[80] mx-auto w-full max-w-[440px]">
          <button type="button" aria-label="닫기" onClick={() => setOpen(false)} className="absolute inset-0 block size-full bg-black/35" />
          <div className="absolute top-[calc(env(safe-area-inset-top)+56px)] right-[16px] flex w-[270px] max-w-[calc(100%-32px)] flex-col rounded-[18px] bg-white px-[24px] pt-[24px] pb-[14px] shadow-[0px_6px_24px_0px_rgba(0,0,0,0.18)]">
            <h2 className="pb-[10px] text-[20px] font-bold leading-[1.3] tracking-[-0.4px] text-[#222]">초기 홈 화면 설정</h2>
            <div role="radiogroup" aria-label="초기 홈 화면" className="flex flex-col pb-[8px]">
              {HOMES.map((h) => (
                <button
                  key={h}
                  type="button"
                  role="radio"
                  aria-checked={home === h}
                  onClick={() => pick(h)}
                  className="flex h-[46px] items-center gap-[10px] text-[18px] leading-[1.2] tracking-[-0.36px] text-[#222]"
                >
                  <span
                    className={`flex size-[24px] shrink-0 items-center justify-center rounded-full border-solid ${
                      home === h ? "border-[7px] border-[#333] bg-white" : "border border-[#d5d5dc] bg-white"
                    }`}
                  />
                  {h}
                </button>
              ))}
            </div>
            <div className={row}>
              하단 메뉴 변경
              <button
                type="button"
                role="switch"
                aria-checked={bottom}
                aria-label="하단 메뉴 변경"
                onClick={() => setBottom((v) => !v)}
                className={`relative flex h-[28px] w-[58px] shrink-0 items-center rounded-[14px] text-[12px] font-bold leading-none text-white transition-colors duration-200 ${
                  bottom ? "justify-start bg-[#6a42de] pl-[9px]" : "justify-end bg-[#e4e4ea] pr-[7px]"
                }`}
              >
                {bottom ? "ON" : "OFF"}
                <span className={`absolute top-[4px] size-[20px] rounded-full bg-white transition-[left] duration-200 ${bottom ? "left-[34px]" : "left-[4px]"}`} />
              </button>
            </div>
            <div className={row}>
              SOR 사용설정
              <span className="font-medium text-[#6a42de]">[ON]</span>
            </div>
            <div className={row}>
              시세 설정
              <span className="font-medium text-[#6a42de]">[통합]</span>
            </div>
            <span className="my-[10px] h-px w-full bg-[#e2e2e2]" />
            <button type="button" onClick={() => go("alerts")} className={`${row} justify-start gap-[10px] active:opacity-70`}>
              <svg aria-hidden viewBox="0 0 28 28" className="block size-[28px] shrink-0">
                <path d="M14 4a7 7 0 0 0-7 7v5l-2 4h18l-2-4v-5a7 7 0 0 0-7-7Z" fill="#ffc21a" />
                <circle cx="14" cy="22.5" r="2.5" fill="#f2702c" />
              </svg>
              MY알림
            </button>
            <button type="button" onClick={() => go("share")} className={`${row} justify-start gap-[10px] active:opacity-70`}>
              <svg aria-hidden viewBox="0 0 28 28" className="block size-[28px] shrink-0">
                <circle cx="14" cy="14" r="13" fill="#3f8dfb" />
                <path d="M15 8.5 21 14l-6 5.5V16c-3.5 0-6 1-8 3.5C7.5 15 10 12 15 11.5V8.5Z" fill="#fff" />
              </svg>
              화면 공유
            </button>
          </div>
          {toast && (
            <p
              role="status"
              className="absolute bottom-[calc(env(safe-area-inset-bottom)+96px)] left-1/2 w-max max-w-[calc(100%-32px)] -translate-x-1/2 rounded-[10px] bg-[#333]/95 px-[14px] py-[9px] text-center text-[15px] leading-[20px] tracking-[-0.3px] whitespace-nowrap text-white max-[400px]:text-[13.5px]"
            >
              {toast}
            </p>
          )}
        </div>
      )}
      {screen === "alerts" && <AlertCenter onClosed={closeScreen} />}
      {screen === "share" && <ShareSheet onClosed={closeScreen} />}
    </>
  );
}
