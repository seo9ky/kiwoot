"use client";

import { useEffect, useRef, useState } from "react";
import { DEMO_PROFILES_ALL, DEMO_RISING_ALL, DEMO_TRADERS_ALL, DEMO_VIEW_RANK } from "@/lib/demo-community";
import { FollowToggle } from "./HostControls";
import { Img } from "./Img";

// 04 커뮤니티 탭 '팔로워 급상승 TOP3' · '손익금 상위 트레이더' · '주간 인기 프로필' 제목 줄의 화살표를 누르면 열리는
// 영웅문S# 목록 화면(12/9 동동 요청, 석이 확인 필요). 실제 앱 화면의 짜임만 코드로 그렸어요.
// 닉네임 · 팔로워 수 · 손익금 · 승률 등은 모두 지어낸 시연용 값이에요(lib/demo-community.ts, 제목 옆 '시연용' 표시).
// 실제 앱 이용자의 닉네임 · 프로필 사진 · 이름 · 값은 옮기지 않았어요. 프로필 그림은 피그마 04의 기본 그림이에요.
// 팔로우 버튼은 04와 같이 눌렀다는 표시만 해요. 뒤로(머리 줄 · 휴대폰 뒤로가기)를 누르면 04로 돌아와요.

export type HostListKind = "rising" | "traders" | "profiles";

const TITLES: Record<HostListKind, string> = {
  rising: "팔로워 급상승",
  traders: "손익금 상위 트레이더",
  profiles: "주간 인기 프로필",
};

const MEDAL = ["#f2b90f", "#9aa3b2", "#b98a6a"];

function Avatar({ kind, size }: { kind: "default" | "sample"; size: number }) {
  const big = size > 50;
  const src =
    kind === "sample"
      ? `/figma/04/profile-sample-${big ? 82 : 44}.png`
      : `/figma/04/profile-default-${big ? 82 : 44}.svg`;
  return <Img src={src} width={size} height={size} className="block shrink-0 rounded-full" style={{ width: size, height: size }} />;
}

// 1~3위 불꽃 모양 등수 표시
function Flame({ rank }: { rank: number }) {
  return (
    <svg aria-hidden viewBox="0 0 24 28" className="block h-[28px] w-[24px]">
      <path d="M12 1c1 5 8 8 8 16a8 8 0 0 1-16 0c0-4 2-6 3-8 1 2 2 3 3 3 0-4 1-8 2-11Z" fill={["#f03a3a", "#a9b1c2", "#b98a6a"][rank - 1]} />
      <text x="12" y="22" textAnchor="middle" fontSize="10" fontWeight="700" fill="#fff">
        {rank}
      </text>
    </svg>
  );
}

function Crown({ rank, size = 26 }: { rank: number; size?: number }) {
  return (
    <svg aria-hidden viewBox="0 0 26 22" style={{ width: size, height: (size * 22) / 26 }} className="block">
      <path d="M2 6l5.5 5L13 2l5.5 9L24 6l-2 14H4L2 6Z" fill={MEDAL[rank - 1]} />
      <text x="13" y="18" textAnchor="middle" fontSize="9" fontWeight="700" fill="#fff">
        {rank}
      </text>
    </svg>
  );
}

function RisingList() {
  return (
    <ul className="flex flex-col px-[24px] pt-[22px] pb-[24px]">
      {DEMO_RISING_ALL.map((p, i) => (
        <li key={p.name} className="flex h-[72px] items-center gap-[12px]">
          <span className="flex w-[26px] shrink-0 items-center justify-center text-[17px] leading-[1.2] text-[#222]">
            {i < 3 ? <Flame rank={i + 1} /> : i + 1}
          </span>
          <Avatar kind={p.profile} size={44} />
          <span className="flex min-w-0 flex-1 flex-col gap-[3px] leading-[1.2]">
            <span className="truncate text-[18px] font-medium tracking-[-0.36px] text-[#222]">{p.name}</span>
            <span className="text-[14px] tracking-[-0.28px] text-[#999]">{p.followers}</span>
          </span>
          <FollowToggle name={p.name} />
        </li>
      ))}
    </ul>
  );
}

function ProfileList() {
  return (
    <ul className="flex flex-col px-[24px] pt-[6px] pb-[24px]">
      {DEMO_PROFILES_ALL.map((p) => (
        <li key={p.name} className="flex h-[80px] items-center gap-[16px]">
          <span className="flex size-[52px] shrink-0 items-center justify-center rounded-full border border-solid border-[#dcdce2] bg-white">
            <Avatar kind={p.profile} size={44} />
          </span>
          <span className="min-w-0 flex-1 truncate text-[18px] font-medium leading-[1.2] tracking-[-0.36px] text-[#222]">{p.name}</span>
          <FollowToggle name={p.name} />
        </li>
      ))}
    </ul>
  );
}

function TraderList() {
  const podium = [DEMO_TRADERS_ALL[1], DEMO_TRADERS_ALL[0], DEMO_TRADERS_ALL[2]];
  return (
    <>
      {/* 시상대: 2위 · 1위 · 3위 */}
      <div className="flex items-end justify-center gap-[4px] bg-linear-to-b from-[#fff6e0] to-[#fffaf0] px-[20px] pt-[40px] pb-[22px]">
        {podium.map((t) => {
          const first = t.rank === 1;
          return (
            <div
              key={t.name}
              className={`relative flex min-w-0 flex-1 flex-col items-center gap-[6px] rounded-t-[20px] bg-white px-[4px] pb-[20px] ${
                first ? "pt-[30px]" : "pt-[22px]"
              }`}
            >
              <span className="absolute -top-[14px] left-1/2 -translate-x-1/2">
                <Crown rank={t.rank} />
              </span>
              <Avatar kind="default" size={first ? 58 : 48} />
              <span className="max-w-full truncate pt-[4px] text-[16px] font-medium leading-[1.2] tracking-[-0.32px] text-[#222]">{t.name}</span>
              <span className="max-w-full truncate text-[12px] leading-[1.2] tracking-[-0.24px] text-[#e22d72]">{t.pnl}</span>
            </div>
          );
        })}
      </div>
      <ul className="flex flex-col gap-[18px] px-[20px] pt-[26px] pb-[28px]">
        {DEMO_TRADERS_ALL.map((t) => (
          <li key={t.name} className="flex flex-col overflow-clip rounded-[18px] border border-solid border-[#e6e6ec] bg-white">
            <div className="flex flex-col gap-[14px] px-[18px] pt-[18px] pb-[16px]">
              <div className="flex items-start gap-[12px]">
                <span className="relative block shrink-0">
                  <Avatar kind="default" size={48} />
                  <span className="absolute -right-[6px] -bottom-[2px]">
                    <Crown rank={t.rank} size={20} />
                  </span>
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-[3px] pt-[2px] leading-[1.2]">
                  <span className="truncate text-[18px] font-medium tracking-[-0.36px] text-[#222]">{t.name}</span>
                  <span className="text-[14px] tracking-[-0.28px] text-[#999]">{t.followers}</span>
                </span>
                <FollowToggle name={t.name} />
              </div>
              {/* 누적 손익금 흐름 자리: 값이 아니라 모양만 그린 선이에요. 화면이 열리면 왼쪽에서 오른쪽으로 그려져요(12/9 동동 요청, app/globals.css의 host-draw). */}
              <svg aria-hidden viewBox="0 0 300 60" preserveAspectRatio="none" className="block h-[56px] w-full">
                <defs>
                  <linearGradient id={`tr-${t.rank}`} x1="0" x2="1" y1="0" y2="0">
                    <stop offset="0" stopColor="#1c4fde" />
                    <stop offset={t.rank === 2 ? "0.85" : "0.25"} stopColor={t.rank === 2 ? "#1c4fde" : "#e22d72"} />
                    <stop offset="1" stopColor="#e22d72" />
                  </linearGradient>
                </defs>
                <path
                  d={
                    t.rank === 1
                      ? "M4 46C70 44 120 40 160 30s50-18 80-18h56"
                      : t.rank === 2
                        ? "M4 34c60 0 110 0 150 8s60 12 90-4 40-22 52-28"
                        : "M4 44c50-2 90-14 130-12s70 10 100-2 48-14 62-16"
                  }
                  fill="none"
                  stroke={`url(#tr-${t.rank})`}
                  strokeWidth="3"
                  strokeLinecap="round"
                  pathLength={1}
                  className="host-draw"
                  style={{ animationDelay: `${(t.rank - 1) * 0.25}s` }}
                />
              </svg>
              <div className="flex items-center justify-between gap-[8px] whitespace-nowrap">
                <span className="text-[15px] leading-[1.2] tracking-[-0.3px] text-[#999]">누적 손익금</span>
                <span className="truncate text-[20px] font-bold leading-[1.2] tracking-[-0.4px] text-[#e22d72]">{t.pnl}</span>
              </div>
            </div>
            <dl className="flex bg-[#fafafc] px-[8px] py-[14px]">
              {[
                ["승률", t.win, "#222"],
                ["손익비", t.ratio, "#222"],
                ["최대낙폭", t.mdd, "#1c4fde"],
                ["샤프비율", t.sharpe, "#222"],
              ].map(([k, v, color]) => (
                <div key={k} className="flex min-w-0 flex-1 flex-col items-center gap-[6px] leading-[1.2]">
                  <dt className="text-[14px] tracking-[-0.28px] text-[#999]">{k}</dt>
                  <dd className="text-[15px] tracking-[-0.3px]" style={{ color }}>
                    {v}
                  </dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}

function HostList({ kind, onClosed }: { kind: HostListKind; onClosed: () => void }) {
  const [pushed, setPushed] = useState(false);
  const backRef = useRef<HTMLButtonElement>(null);

  // 휴대폰 뒤로가기로도 닫히게 기록을 한 칸 쌓아요(채팅방 목록과 같은 방식).
  useEffect(() => {
    window.history.pushState(null, "", window.location.href);
    window.addEventListener("popstate", onClosed);
    const t = setTimeout(() => setPushed(true), 0);
    backRef.current?.focus();
    return () => {
      clearTimeout(t);
      window.removeEventListener("popstate", onClosed);
    };
  }, [onClosed]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={TITLES[kind]}
      className="fixed inset-0 z-[60] mx-auto flex w-full max-w-[440px] flex-col bg-white pt-[calc(env(safe-area-inset-top)+8px)]"
    >
      <div className="relative flex h-[48px] w-full shrink-0 items-center justify-center px-[56px]">
        <button
          ref={backRef}
          type="button"
          onClick={() => (pushed ? window.history.back() : onClosed())}
          aria-label="뒤로"
          className="absolute top-1/2 left-[14px] flex size-[40px] -translate-y-1/2 items-center justify-center active:opacity-70"
        >
          <svg aria-hidden viewBox="0 0 24 24" className="block size-[24px]" fill="none">
            <path d="M15 4 7 12l8 8" stroke="#222" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <h2 className="flex min-w-0 items-center gap-[6px]">
          <span className="truncate text-[20px] font-bold leading-[1.2] tracking-[-0.4px] text-[#222]">{TITLES[kind]}</span>
          <span className="shrink-0 rounded-[6px] bg-[#eeeef2] px-[5px] py-px text-[11px] font-medium leading-[15px] tracking-[-0.22px] text-[#666]">
            시연용
          </span>
        </h2>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
        {kind === "rising" && <RisingList />}
        {kind === "traders" && <TraderList />}
        {kind === "profiles" && <ProfileList />}
      </div>
    </div>
  );
}

// 제목 줄의 화살표. 누르면 목록 화면이 04 위에 열려요.
export function ListLink({ kind }: { kind: HostListKind }) {
  const [open, setOpen] = useState(false);
  const [close] = useState(() => () => setOpen(false));
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`${TITLES[kind]} 전체 보기`}
        className="relative block size-[16px] shrink-0 after:absolute after:-inset-[12px] after:content-[''] active:opacity-70"
      >
        <Img src="/figma/04/icon-chevron.svg" width={16} height={16} className="block size-[16px]" />
      </button>
      {open && <HostList kind={kind} onClosed={close} />}
    </>
  );
}

// ── 03 '지금 이 순간'의 더보기 → 실시간조회순위(12/9 동동 요청, 석이 확인 필요) ─────────
// 실제 앱 화면의 짜임(남색 머리 줄 · 조건 줄 · 표)만 코드로 그렸어요. 값은 03 · 04에 이미 있는 시연용 값이에요(DEMO_VIEW_RANK).
// 누를 수 있는 곳은 뒤로와 새로고침(아이콘이 한 바퀴 돎)뿐이고, 탭 · 조건 단추는 모양만 있어요.
function RankScreen({ onClosed }: { onClosed: () => void }) {
  const [pushed, setPushed] = useState(false);
  const [turns, setTurns] = useState(0);
  const backRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    window.history.pushState(null, "", window.location.href);
    window.addEventListener("popstate", onClosed);
    const t = setTimeout(() => setPushed(true), 0);
    backRef.current?.focus();
    return () => {
      clearTimeout(t);
      window.removeEventListener("popstate", onClosed);
    };
  }, [onClosed]);

  const box = "flex h-[42px] shrink-0 items-center justify-center rounded-[6px] border border-solid border-[#b9b9c2] bg-white text-[15px] leading-[1.2] tracking-[-0.3px] text-[#555]";
  const th = "flex items-center justify-center px-[2px] text-center text-[13.5px] leading-[1.2] tracking-[-0.4px] text-[#444] max-[400px]:text-[11.5px] max-[400px]:tracking-[-0.6px]";
  const cols = "grid grid-cols-[40px_minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1.05fr)_minmax(0,0.9fr)]";
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="실시간조회순위"
      className="fixed inset-0 z-[60] mx-auto flex w-full max-w-[440px] flex-col bg-white"
    >
      <div className="flex h-[calc(env(safe-area-inset-top)+64px)] w-full shrink-0 items-center gap-[14px] bg-[#2d2b69] pt-[env(safe-area-inset-top)] pr-[14px] pl-[10px]">
        <button
          ref={backRef}
          type="button"
          onClick={() => (pushed ? window.history.back() : onClosed())}
          aria-label="뒤로"
          className="flex size-[40px] shrink-0 items-center justify-center active:opacity-70"
        >
          <svg aria-hidden viewBox="0 0 24 24" className="block size-[26px]" fill="none">
            <path d="M11 5 4 12l7 7M4 12h17" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="flex min-w-0 flex-1 items-center gap-[22px] overflow-hidden whitespace-nowrap text-[17px] leading-[1.2] tracking-[-0.34px] text-[#a9a8cf]">
          <span>국내관심</span>
          <h2 className="text-[18px] font-bold text-white">실시간조회순위</h2>
          <span>키움상위</span>
          <span>실시간순위</span>
        </div>
        <span aria-hidden className="flex shrink-0 flex-col gap-[5px] px-[4px]">
          {[0, 1, 2].map((i) => (
            <span key={i} className="size-[4px] rounded-full bg-white" />
          ))}
        </span>
      </div>
      <div className="flex w-full shrink-0 items-center gap-[7px] px-[10px] pt-[10px]">
        <span className={`${box} w-[44px]`}>유의</span>
        <span className={`${box} min-w-0 flex-1 justify-between! px-[10px]`}>
          <span className="truncate">30초 간격</span>
          <span aria-hidden className="border-x-[5px] border-t-[6px] border-solid border-x-transparent border-t-[#666]" />
        </span>
        <span className={`${box} w-[76px] border-[#8a4dff]! text-[#6a42de]! max-[400px]:w-[52px]`}>ETF</span>
        <span className={`${box} w-[76px] gap-[6px] max-[400px]:w-[66px]`}>
          <span aria-hidden className="flex flex-col gap-[3px]">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-px w-[14px] bg-[#888]" />
            ))}
          </span>
          목록
        </span>
        <button
          type="button"
          onClick={() => setTurns((n) => n + 1)}
          aria-label="새로고침"
          className={`${box} w-[44px] border-[#d05a86]! active:opacity-70`}
        >
          <svg
            aria-hidden
            viewBox="0 0 24 24"
            fill="none"
            className="block size-[22px] transition-transform duration-[600ms] motion-reduce:transition-none"
            style={{ transform: `rotate(${turns * 360}deg)` }}
          >
            <path d="M19 9a7.5 7.5 0 0 0-13.5-1.5M5 15a7.5 7.5 0 0 0 13.5 1.5" stroke="#d05a86" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M5 4v4h4M19 20v-4h-4" stroke="#d05a86" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
      <p className="flex w-full shrink-0 items-center justify-end gap-[6px] px-[12px] py-[9px] text-[14px] leading-[1.2] tracking-[-0.28px] text-[#555]">
        기준 : 당일
        <span className="shrink-0 rounded-[6px] bg-[#eeeef2] px-[5px] py-px text-[11px] font-medium leading-[15px] tracking-[-0.22px] text-[#666]">
          시연용
        </span>
      </p>
      <div className={`${cols} h-[38px] w-full shrink-0 border-y border-solid border-[#d9d9df] bg-[#f3f3f6]`}>
        {["순위", "종목명", "기준시점주가", "기준시점등락률", "30초전대비율"].map((h) => (
          <span key={h} className={th}>
            {h}
          </span>
        ))}
      </div>
      <ol className="min-h-0 w-full flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
        {DEMO_VIEW_RANK.map((r, i) => {
          const color = r.up ? "text-[#e22d72]" : "text-[#222]";
          return (
            <li key={r.name} className={`${cols} min-h-[54px] border-b border-solid border-[#e6e6ec] ${i % 2 ? "bg-[#f8f8fa]" : "bg-white"}`}>
              <span className="flex flex-col items-center justify-center border-r border-solid border-[#e6e6ec] text-[15px] leading-[1.25] text-[#222]">
                {i + 1}
                <span className="text-[#888]">-</span>
              </span>
              <span className="flex min-w-0 items-center border-r border-solid border-[#e6e6ec] px-[5px] text-[16px] leading-[1.25] tracking-[-0.4px] break-all text-[#222]">
                {r.name}
              </span>
              <span className={`flex min-w-0 items-center justify-end border-r border-solid border-[#e6e6ec] px-[5px] text-[16px] tracking-[-0.3px] ${color}`}>
                {r.price}
              </span>
              <span className={`flex min-w-0 items-center justify-end border-r border-solid border-[#e6e6ec] px-[5px] text-[16px] tracking-[-0.3px] ${color}`}>
                {r.rate}
              </span>
              <span className="flex min-w-0 items-center justify-end px-[5px] text-[16px] tracking-[-0.3px] text-[#222]">0.00%</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// 03 '지금 이 순간' 카드 맨 아래의 '더보기'(모양은 피그마 그대로)
export function RankMore() {
  const [open, setOpen] = useState(false);
  const [close] = useState(() => () => setOpen(false));
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="지금 이 순간 더보기"
        className="flex w-full shrink-0 items-center justify-center gap-[6px] pt-[4px] active:opacity-70"
      >
        <span className="text-[16px] leading-[1.2] tracking-[-0.32px] whitespace-nowrap text-[#999]">더보기</span>
        <Img src="/figma/03/icon-more-chevron.svg" width={16} height={16} className="block size-[16px]" />
      </button>
      {open && <RankScreen onClosed={close} />}
    </>
  );
}

// ── 03 맨 아래 '홈 화면 편집' → 홈 설정(12/9 동동 요청, 석이 확인 필요) ─────────────
// 실제 앱 화면의 짜임을 코드로 그렸어요. 국내 · 해외 탭, 항목 체크, 초기화는 눌렀다는 표시만 해요.
// 순서 바꾸기: 오른쪽 줄 세 개를 누른 채 위아래로 끌면 그 줄이 따라오고 다른 줄이 자리를 비켜요(12/9 동동 요청).
// 순서 · 체크는 이 화면을 보는 동안만 기억하고, '저장'을 눌러도 03 화면은 바뀌지 않아요(닫히기만 해요).
// 국내 항목은 03 국내 화면의 카드 제목, 해외 항목은 실제 앱 화면의 항목 이름이에요.
const HOME_ITEMS = {
  국내: ["지금 이 순간", "즐겨보는 종목", "오늘의 시장", "서비스 바로가기", "신규 상장 종목", "랭킹", "서비스 둘러보기"],
  해외: ["서비스 둘러보기", "지금 이 순간", "즐겨보는 종목", "오늘의 시장", "대표ETF 종목", "서비스 바로가기", "랭킹"],
} as const;
type HomeTab = keyof typeof HOME_ITEMS;
/** 홈 설정 한 줄의 높이(px). 끌어서 순서를 바꿀 때 몇 칸 움직였는지 이 값으로 세요. */
const HOME_ROW = 58;
const homeOrder = () => ({ 국내: [...HOME_ITEMS.국내], 해외: [...HOME_ITEMS.해외] }) as Record<HomeTab, string[]>;

function HomeSettings({ onClosed }: { onClosed: () => void }) {
  const [pushed, setPushed] = useState(false);
  const [tab, setTab] = useState<HomeTab>("국내");
  const [off, setOff] = useState<Record<string, boolean>>({});
  const [order, setOrder] = useState(homeOrder);
  // 끄는 줄: 이름 · 처음 누른 높이 · 처음 자리 · 지금까지 움직인 거리
  const [drag, setDrag] = useState<{ name: string; startY: number; from: number; dy: number } | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    window.history.pushState(null, "", window.location.href);
    window.addEventListener("popstate", onClosed);
    const t = setTimeout(() => setPushed(true), 0);
    closeRef.current?.focus();
    return () => {
      clearTimeout(t);
      window.removeEventListener("popstate", onClosed);
    };
  }, [onClosed]);

  const close = () => (pushed ? window.history.back() : onClosed());
  const items = order[tab];

  const dragStart = (e: React.PointerEvent<HTMLButtonElement>, name: string) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ name, startY: e.clientY, from: items.indexOf(name), dy: 0 });
  };
  const dragMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!drag) return;
    const dy = e.clientY - drag.startY;
    const to = Math.max(0, Math.min(items.length - 1, drag.from + Math.round(dy / HOME_ROW)));
    const at = items.indexOf(drag.name);
    if (to !== at) {
      const next = items.filter((n) => n !== drag.name);
      next.splice(to, 0, drag.name);
      setOrder((o) => ({ ...o, [tab]: next }));
    }
    setDrag({ ...drag, dy });
  };
  const dragEnd = () => setDrag(null);
  // 키보드: 줄 세 개에 초점을 두고 위 · 아래 화살표로 한 칸씩 옮겨요.
  const moveBy = (name: string, step: number) => {
    const at = items.indexOf(name);
    const to = at + step;
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    [next[at], next[to]] = [next[to], next[at]];
    setOrder((o) => ({ ...o, [tab]: next }));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="홈 설정"
      className="fixed inset-0 z-[60] mx-auto flex w-full max-w-[440px] flex-col bg-white pt-[calc(env(safe-area-inset-top)+8px)]"
    >
      <div className="flex h-[52px] w-full shrink-0 items-center justify-end px-[20px]">
        <button ref={closeRef} type="button" onClick={close} aria-label="닫기" className="flex size-[40px] items-center justify-center active:opacity-70">
          <svg aria-hidden viewBox="0 0 24 24" className="block size-[24px]" fill="none">
            <path d="M5 5l14 14M19 5 5 19" stroke="#222" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <h2 className="shrink-0 px-[24px] pb-[38px] text-[26px] font-bold leading-[1.2] tracking-[-0.52px] text-[#222]">홈 설정</h2>
      <div className="flex w-full shrink-0 items-end justify-between border-b border-solid border-[#e6e6ec] pr-[24px] pl-[18px]">
        <div role="tablist" className="flex items-end gap-[10px]">
          {(Object.keys(HOME_ITEMS) as HomeTab[]).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`-mb-px border-b-2 border-solid px-[8px] pb-[10px] text-[19px] leading-[1.2] tracking-[-0.38px] ${
                tab === t ? "border-[#222] font-bold text-[#222]" : "border-transparent text-[#999]"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            setOff({});
            setOrder(homeOrder());
          }}
          className="flex items-center gap-[6px] pb-[12px] text-[15px] leading-[1.2] tracking-[-0.3px] text-[#444] active:opacity-70">
          <svg aria-hidden viewBox="0 0 16 16" className="block size-[16px]" fill="none">
            <path d="M13.5 8A5.5 5.5 0 1 1 11 3.400M11 1v3H8" stroke="#666" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          초기화
        </button>
      </div>
      <p className="shrink-0 px-[20px] pt-[26px] pb-[14px] text-[15px] leading-[1.2] tracking-[-0.3px] text-[#999]">순서 편집</p>
      <ul className="min-h-0 w-full flex-1 overflow-y-auto px-[24px]">
        {items.map((name, i) => {
          const key = `${tab}:${name}`;
          const on = !off[key];
          const held = drag?.name === name;
          // 끄는 줄은 손가락을 따라오게, 이미 바뀐 자리만큼은 빼고 옮겨요.
          const shift = held ? drag.dy - (i - drag.from) * HOME_ROW : 0;
          return (
            <li
              key={key}
              className={`relative flex h-[58px] items-center gap-[12px] rounded-[12px] ${
                held ? "z-[1] bg-white shadow-[0px_4px_16px_0px_rgba(0,0,0,0.14)]" : drag ? "transition-transform duration-150" : ""
              }`}
              style={held ? { transform: `translateY(${shift}px)` } : undefined}
            >
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                aria-label={name}
                onClick={() => setOff((o) => ({ ...o, [key]: on }))}
                className={`flex size-[28px] shrink-0 items-center justify-center rounded-full border-solid ${
                  on ? "border-0 bg-[#333]" : "border border-[#cfcfd6] bg-white"
                }`}
              >
                <svg aria-hidden viewBox="0 0 16 16" className="block size-[16px]" fill="none">
                  <path d="m3.5 8.5 3 3 6-6.5" stroke={on ? "#fff" : "#cfcfd6"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <span className="min-w-0 flex-1 truncate text-[17px] leading-[1.2] tracking-[-0.34px] text-[#333] select-none">{name}</span>
              <button
                type="button"
                aria-label={`${name} 순서 바꾸기 · 누른 채 위아래로 끌어요`}
                onPointerDown={(e) => dragStart(e, name)}
                onPointerMove={dragMove}
                onPointerUp={dragEnd}
                onPointerCancel={dragEnd}
                onKeyDown={(e) => {
                  if (e.key === "ArrowUp") moveBy(name, -1);
                  else if (e.key === "ArrowDown") moveBy(name, 1);
                  else return;
                  e.preventDefault();
                }}
                className={`-mr-[10px] flex h-[52px] w-[40px] shrink-0 touch-none flex-col items-center justify-center gap-[4px] select-none ${
                  held ? "cursor-grabbing" : "cursor-grab"
                }`}
              >
                {[0, 1, 2].map((n) => (
                  <span key={n} className={`h-[1.5px] w-[16px] ${held ? "bg-[#666]" : "bg-[#c4c4cc]"}`} />
                ))}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="flex w-full shrink-0 gap-[10px] px-[24px] pt-[12px] pb-[calc(env(safe-area-inset-bottom)+24px)]">
        <button type="button" onClick={close} className="h-[66px] w-[36%] shrink-0 rounded-[18px] bg-[#e6e6ea] text-[19px] font-bold tracking-[-0.38px] text-[#333] active:opacity-80">
          취소
        </button>
        <button type="button" onClick={close} className="h-[66px] min-w-0 flex-1 rounded-[18px] bg-[#23225c] text-[19px] font-bold tracking-[-0.38px] text-white active:opacity-80">
          저장
        </button>
      </div>
    </div>
  );
}

// 03 맨 아래의 '홈 화면 편집'(모양은 피그마 그대로)
export function HomeEditButton() {
  const [open, setOpen] = useState(false);
  const [close] = useState(() => () => setOpen(false));
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-[56px] w-full items-center justify-center gap-[6px] active:opacity-70"
      >
        <span className="text-[16px] leading-[1.2] tracking-[-0.32px] text-[#999]">홈 화면 편집</span>
        <Img src="/figma/03/icon-home-edit.svg" width={18} height={18} className="block size-[18px]" />
      </button>
      {open && <HomeSettings onClosed={close} />}
    </>
  );
}
