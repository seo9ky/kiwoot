"use client";

import { IndexNumbers } from "@/components/community/IndexTick";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { DEMO_COMMENTS, DEMO_ROOM_INDEXES } from "@/lib/demo-community";
import { storageGet, storageSet } from "@/lib/safe-storage";
import { HeroesLoading } from "@/components/intro/HeroesLoading";
import { PhoneHome } from "@/components/intro/PhoneHome";
import { useViewRank } from "./host-room-data";
import { Img } from "./Img";
import { FlashCell } from "./quote-flash";
import { hostFace } from "@/lib/room";

// 머리 줄 점 세 개 메뉴(HostControls.tsx의 MoreMenu)의 'MY알림' · '화면 공유'를 누르면 뜨는 화면(12/9 동동 요청, 석이 확인 필요).
// 실제 앱 화면의 짜임만 코드로 그렸어요. 실제 알림 · 공유 기능은 없고, 서버 · DB · 다른 앱으로 아무것도 보내지 않아요.
// 카카오톡 · 문자 아이콘은 회사 로고를 옮기지 않고 색 원과 말풍선 · 봉투 도형으로 그렸어요.


// 휴대폰 뒤로가기로도 닫히게 기록을 한 칸 쌓아요(채팅방 목록과 같은 방식). 돌려주는 함수로 닫아요.
function useBackClose(onClosed: () => void) {
  const [pushed, setPushed] = useState(false);
  useEffect(() => {
    window.history.pushState(null, "", window.location.href);
    window.addEventListener("popstate", onClosed);
    const t = setTimeout(() => setPushed(true), 0);
    return () => {
      clearTimeout(t);
      window.removeEventListener("popstate", onClosed);
    };
  }, [onClosed]);
  return () => (pushed ? window.history.back() : onClosed());
}

// ── MY알림 → 알림센터 ─────────────────────────────────────────
// 최근 알림 세 줄은 실제 앱에 있는 알림 이름의 모양만 옮긴 시연용 글이에요(숫자 없음).
// 머리 줄의 탭 네 개(알림센터 · 알림내역 · 국내주식알림 · 해외주식알림)를 오가요(12/9 동동 요청, 실제 앱의 그 뒤 탭과 아래 메뉴 줄은 뺌).
// 알림내역: 알림 이름 일곱 줄(시연용 글, 실제 앱의 리서치 글 제목은 옮기지 않음). '모두읽기'를 누르면 빨간 점이 사라져요.
// 국내 · 해외주식알림: 켜고 끄기는 눌렀다는 표시만 하고(화면을 보는 동안만 기억), '저장'은 알림센터 탭으로 돌아가요. 실제 알림 설정은 바뀌지 않아요.
const ALERT_TABS = [
  { id: "center", name: "알림센터" },
  { id: "history", name: "알림내역" },
  { id: "kr", name: "국내주식알림" },
  { id: "us", name: "해외주식알림" },
] as const;
type AlertTab = (typeof ALERT_TABS)[number]["id"];
const ALERT_HISTORY = [
  { name: "국내증시 당일 종가안내", kind: "스마트알림" },
  { name: "(5차)장중 외국인/기관 매매상위 종목", kind: "스마트알림" },
  { name: "(4차)장중 외국인/기관 매매상위 종목", kind: "스마트알림" },
  { name: "(3차)장중 외국인/기관 매매상위 종목", kind: "스마트알림" },
  { name: "(2차)장중 외국인/기관 매매상위 종목", kind: "스마트알림" },
  { name: "(1차)장중 외국인/기관 매매상위 종목", kind: "스마트알림" },
  { name: "12월 9일 AI가 들려드리는 해외 증시 시황 리포트 도착~!", kind: "혜택/서비스안내" },
];
type AlertRow = { name: string; sub?: string; gear?: boolean; off?: boolean; checks?: string[] };
type AlertGroup = { head: string; rows: AlertRow[] };
const ALERT_KR: { subs: string[]; link: string; groups: AlertGroup[] } = {
  subs: ["스마트알림", "시세알림", "미체결알림"],
  link: "스마트 알림내역보기",
  groups: [
    {
      head: "시세/투자",
      rows: [
        { name: "투자정보(시황, 보유/알림 종목)", gear: true },
        { name: "개별종목 당일종가", checks: ["KRX 정규장 종가", "애프터마켓 종가"] },
        { name: "국내지수 당일종가", sub: "(코스피/코스닥/코스피 200)" },
        { name: "외국인/기관 상위종목" },
        { name: "신규 상장 종목 알림(코스피/코스닥)" },
        { name: "52주 신고가/신저가 종목 알림" },
      ],
    },
    { head: "감시주문", rows: [{ name: "주식 스탑로스자동주문 실행 안내" }] },
  ],
};
const ALERT_US: typeof ALERT_KR = {
  subs: ["스마트알림", "시세알림"],
  link: "해외주식 알림내역보기",
  groups: [
    {
      head: "시세/투자",
      rows: [
        { name: "미국 증시 전일 종가안내", sub: "(나스닥, 다우존스, S&P500)" },
        { name: "아시아 증시 전일 종가안내", sub: "(상해A, 심천A, 항셍종합, 니케이225)" },
        { name: "유럽 증시 전일 종가안내", sub: "(유로스톡스50, 독일DAX, 프랑스CAC40)" },
        { name: "선물 종가 알림", sub: "(금, WTI, 통화, 미국채 등)", gear: true },
      ],
    },
    { head: "환율 알림", rows: [{ name: "환율 시세 알림", gear: true }] },
    { head: "배당 알림", rows: [{ name: "배당락일 안내", off: true }] },
  ],
};
const ALERTS = ["국내증시 당일 종가안내", "(5차)장중 외국인/기관 매매상위 종목", "(4차)장중 외국인/기관 매매상위 종목"];
const ALERT_SETTINGS = [
  { name: "카카오톡", desc: "주식, 계좌, 금융상품 알림 설정을 통해 카카오톡으로 통보", icon: "mail" },
  { name: "국내주식", desc: "종목별 시세/뉴스/공시, 지수, 자동감시, 미체결 및 수익률 알림 설정", icon: "bars" },
  { name: "해외주식", desc: "종목별 시세/뉴스/공시, 지수, 자동감시 알림 설정", icon: "globe" },
] as const;

function Chevron({ color = "#888" }: { color?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="block size-[16px] shrink-0" fill="none">
      <path d="m6 3 5 5-5 5" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function AlertCenter({ onClosed }: { onClosed: () => void }) {
  const close = useBackClose(onClosed);
  const backRef = useRef<HTMLButtonElement>(null);
  useEffect(() => backRef.current?.focus(), []);
  const [tab, setTab] = useState<AlertTab>("center");
  const tabsRef = useRef<HTMLDivElement>(null);
  // 고른 탭이 머리 줄 안에 보이게 옆으로 밀어요.
  useEffect(() => {
    tabsRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [tab]);
  return (
    <div role="dialog" aria-modal="true" aria-label="알림센터" className="fixed inset-0 z-[80] mx-auto flex w-full max-w-[440px] flex-col bg-[#f5f5f7]">
      <div className="flex h-[calc(env(safe-area-inset-top)+64px)] w-full shrink-0 items-center gap-[10px] bg-[#2d2b69] pt-[env(safe-area-inset-top)] pr-[14px] pl-[10px]">
        <button ref={backRef} type="button" onClick={close} aria-label="뒤로" className="flex size-[40px] shrink-0 items-center justify-center active:opacity-70">
          <svg aria-hidden viewBox="0 0 24 24" className="block size-[26px]" fill="none">
            <path d="M11 5 4 12l7 7M4 12h17" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div ref={tabsRef} role="tablist" className="flex h-full min-w-0 flex-1 items-center gap-[22px] overflow-x-auto whitespace-nowrap text-[17px] leading-[1.2] tracking-[-0.34px] text-[#a9a8cf] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {ALERT_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`h-full shrink-0 active:opacity-70 ${tab === t.id ? "text-[18px] font-bold text-white" : ""}`}
            >
              {t.name}
            </button>
          ))}
        </div>
        <span aria-hidden className="flex shrink-0 flex-col gap-[5px] px-[4px]">
          {[0, 1, 2].map((i) => (
            <span key={i} className="size-[4px] rounded-full bg-white" />
          ))}
        </span>
      </div>
      {tab === "history" && <AlertHistory />}
      {tab === "kr" && <AlertToggles key="kr" data={ALERT_KR} onHistory={() => setTab("history")} onSave={() => setTab("center")} />}
      {tab === "us" && <AlertToggles key="us" data={ALERT_US} onHistory={() => setTab("history")} onSave={() => setTab("center")} />}
      {tab === "center" && (
      <div className="min-h-0 w-full flex-1 overflow-y-auto pb-[calc(env(safe-area-inset-bottom)+20px)]">
        <section className="flex flex-col gap-[14px] px-[16px] pt-[24px] pb-[28px]">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-[6px]">
              <h3 className="text-[17px] leading-[1.2] tracking-[-0.34px] text-[#222]">최근 알림 내역</h3>
            </span>
            <button type="button" onClick={() => setTab("history")} className="flex items-center gap-[2px] text-[14px] leading-[1.2] tracking-[-0.28px] text-[#666] active:opacity-70">
              더보기
              <Chevron />
            </button>
          </div>
          <ul className="flex flex-col rounded-[6px] border border-solid border-[#dedee4] bg-white px-[16px] shadow-[0px_2px_4px_0px_rgba(0,0,0,0.06)]">
            {ALERTS.map((a, i) => (
              <li key={a} className={`flex flex-col gap-[8px] py-[18px] pl-[12px] ${i > 0 ? "border-t border-solid border-[#e6e6ec]" : ""}`}>
                <span className="relative text-[17px] leading-[1.25] tracking-[-0.34px] text-[#222]">
                  <span aria-hidden className="absolute top-[3px] -left-[11px] size-[4px] rounded-full bg-[#d02a6b]" />
                  {a}
                </span>
                <span className="flex items-center gap-[6px] text-[13.5px] leading-[1.2] text-[#aaa]">
                  2026-12-09
                  <i aria-hidden className="h-[11px] w-px bg-[#d5d5dc]" />
                  스마트알림
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section className="flex flex-col gap-[14px] bg-white px-[16px] pt-[24px] pb-[24px]">
          <div className="flex items-center justify-between">
            <h3 className="text-[17px] leading-[1.2] tracking-[-0.34px] text-[#222]">알림설정</h3>
            <span className="flex items-center gap-[2px] text-[14px] leading-[1.2] tracking-[-0.28px] text-[#888]">
              알림해지
              <Chevron />
            </span>
          </div>
          {ALERT_SETTINGS.map((s) => (
            <button
              type="button"
              key={s.name}
              onClick={() => (s.icon === "bars" ? setTab("kr") : s.icon === "globe" ? setTab("us") : undefined)}
              className="flex w-full items-center gap-[18px] text-left rounded-[4px] border border-solid border-[#cfcfd6] bg-white py-[18px] pr-[14px] pl-[28px] max-[400px]:pl-[16px]">
              <svg aria-hidden viewBox="0 0 44 40" className="block h-[40px] w-[44px] shrink-0" fill="none">
                {s.icon === "mail" && (
                  <>
                    <rect x="4" y="8" width="32" height="22" rx="2" stroke="#2d2b69" strokeWidth="1.6" />
                    <path d="m5 10 15 11 15-11" stroke="#2d2b69" strokeWidth="1.6" strokeLinejoin="round" />
                    <path d="M24 24h17v9h-9l-4 3v-3h-4z" fill="#3a2a22" />
                    <path d="M28 28.500h9" stroke="#f2c21a" strokeWidth="2" strokeLinecap="round" />
                  </>
                )}
                {s.icon === "bars" && (
                  <>
                    <path d="M6 34V24h7v10M17 34V19h7v15M28 34V14h7v20M4 34h34" stroke="#2d2b69" strokeWidth="1.6" strokeLinejoin="round" />
                    <path d="m6 17 10-7 6 3 12-9m0 0h-5m5 0v5" stroke="#f2a81a" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </>
                )}
                {s.icon === "globe" && (
                  <>
                    <circle cx="20" cy="20" r="13" stroke="#2d2b69" strokeWidth="1.6" />
                    <ellipse cx="20" cy="20" rx="6" ry="13" stroke="#2d2b69" strokeWidth="1.6" />
                    <path d="M7 20h26" stroke="#2d2b69" strokeWidth="1.6" />
                    <path d="m14 31 8-6 5 2 11-9m0 0h-5m5 0v5" stroke="#f2a81a" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </>
                )}
              </svg>
              <span className="flex min-w-0 flex-1 flex-col gap-[6px]">
                <span className="text-[18px] font-bold leading-[1.2] tracking-[-0.36px] text-[#222]">{s.name}</span>
                <span className="text-[14.5px] leading-[1.35] tracking-[-0.29px] text-[#666]">{s.desc}</span>
              </span>
              <Chevron color="#666" />
            </button>
          ))}
        </section>
      </div>
      )}
    </div>
  );
}

function Tri() {
  return (
    <svg aria-hidden viewBox="0 0 10 6" className="block h-[6px] w-[10px] shrink-0">
      <path d="M0 0h10L5 6z" fill="#555" />
    </svg>
  );
}

// 알림내역 탭
function AlertHistory() {
  const [read, setRead] = useState(false);
  const box = "flex h-[44px] items-center rounded-[4px] border border-solid border-[#b9b9c2] bg-white text-[15px] leading-[1.2] tracking-[-0.3px] text-[#333]";
  return (
    <div className="flex min-h-0 w-full flex-1 flex-col bg-white">
      <div className="flex shrink-0 flex-col gap-[8px] border-b border-solid border-[#d5d5dc] px-[10px] pt-[10px] pb-[10px]">
        <div className={`${box} relative justify-center`}>
          <svg aria-hidden viewBox="0 0 20 20" className="absolute left-[10px] block size-[20px]" fill="none">
            <rect x="2.5" y="4" width="15" height="13" rx="1.5" stroke="#999" strokeWidth="1.2" />
            <path d="M2.5 8h15M6 2.5v3M14 2.5v3m-6.5 6.5 1.8 1.8 3.2-3.3" stroke="#999" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          2026.12.09 ~ 2026.12.09
        </div>
        <div className="flex gap-[8px]">
          <button type="button" onClick={() => setRead(true)} className={`${box} w-[44px] shrink-0 justify-center text-center text-[13px] leading-[1.25] active:opacity-70`}>
            모두
            <br />
            읽기
          </button>
          <span className={`${box} w-[100px] shrink-0 justify-between px-[10px]`}>
            전체
            <Tri />
          </span>
          <span className={`${box} min-w-0 flex-1 justify-between bg-[#f1f1f4]! px-[14px] text-[#999]!`}>
            알림내역
            <Tri />
          </span>
          <Spin />
        </div>
      </div>
      <ul className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-[calc(env(safe-area-inset-bottom)+20px)] pl-[20px] pr-[10px]">
        {ALERT_HISTORY.map((a, i) => (
          <li key={a.name} className={`flex flex-col gap-[7px] py-[16px] ${i > 0 ? "border-t border-solid border-[#e3e3e8]" : ""}`}>
            <span className="relative text-[17px] leading-[1.25] tracking-[-0.34px] text-[#222]">
              {!read && <span aria-hidden className="absolute top-[3px] -left-[11px] size-[4px] rounded-full bg-[#d02a6b]" />}
              {a.name}
            </span>
            <span className="flex items-center gap-[10px] text-[14px] leading-[1.2] text-[#aaa]">
              2026-12-09
              <i aria-hidden className="h-[11px] w-px bg-[#d5d5dc]" />
              {a.kind}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// 알림내역의 새로고침: 누를 때마다 아이콘만 한 바퀴 돌아요(목록은 그대로).
function Spin() {
  const [turns, setTurns] = useState(0);
  return (
    <button type="button" aria-label="새로고침" onClick={() => setTurns((n) => n + 1)} className="flex size-[44px] shrink-0 items-center justify-center rounded-[4px] border border-solid border-[#c9477f] bg-white active:opacity-70">
      <svg aria-hidden viewBox="0 0 24 24" className="block size-[24px] transition-transform duration-[600ms] motion-reduce:transition-none" style={{ transform: `rotate(${turns * 360}deg)` }} fill="none">
        <path d="M4 11a8 8 0 0 1 14.5-3.5M20 13a8 8 0 0 1-14.5 3.5M19 3.5v4h-4M5 20.5v-4h4" stroke="#c9477f" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

function Gear() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="block size-[22px] shrink-0" fill="none">
      <circle cx="12" cy="12" r="3" stroke="#aaa" strokeWidth="1.2" />
      <path d="M12 3.5l1.3 2.2 2.5-.6 1 2.3 2.400 1-.6 2.5L20.5 12l-1.9 1.3.6 2.5-2.400 1-1 2.3-2.5-.6L12 20.5l-1.3-2-2.5.6-1-2.3-2.400-1 .6-2.5L3.5 12l1.9-1.100-.6-2.5 2.400-1 1-2.3 2.5.6z" stroke="#aaa" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

// 국내 · 해외주식알림 탭. 켜고 끄기 · 체크 · 작은 탭은 눌렀다는 표시만 해요.
function AlertToggles({ data, onHistory, onSave }: { data: typeof ALERT_KR; onHistory: () => void; onSave: () => void }) {
  const [sub, setSub] = useState(0);
  const [off, setOff] = useState<Record<string, boolean>>(() => Object.fromEntries(data.groups.flatMap((g) => g.rows.filter((r) => r.off).map((r) => [r.name, true]))));
  const [checked, setChecked] = useState<Record<string, boolean>>({ "KRX 정규장 종가": true });
  return (
    <div className="flex min-h-0 w-full flex-1 flex-col bg-white">
      <div role="tablist" className="flex h-[50px] w-full shrink-0 border-b border-solid border-[#b9b6d6]">
        {data.subs.map((name, i) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={sub === i}
            onClick={() => setSub(i)}
            className={`-mb-px min-w-0 flex-1 text-[17px] leading-[1.2] tracking-[-0.34px] whitespace-nowrap active:opacity-70 ${
              sub === i ? "border-b-2 border-solid border-[#22215c] font-bold text-[#22215c]" : "text-[#666]"
            }`}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="min-h-0 w-full flex-1 overflow-y-auto">
        <button type="button" onClick={onHistory} className="flex h-[64px] w-full items-center justify-between px-[10px] text-[17px] font-bold leading-[1.2] tracking-[-0.34px] text-[#222] active:opacity-70">
          {data.link}
          <Chevron />
        </button>
        {data.groups.map((g) => (
          <section key={g.head} className="flex flex-col">
            <h3 className="flex h-[32px] items-center bg-[#f1f1f4] px-[10px] text-[14.5px] leading-[1.2] tracking-[-0.29px] text-[#333]">{g.head}</h3>
            <ul className="flex flex-col px-[10px]">
              {g.rows.map((r, i) => {
                const on = !off[r.name];
                return (
                  <li key={r.name} className={`flex flex-col gap-[12px] py-[18px] ${i > 0 ? "border-t border-solid border-[#e3e3e8]" : ""}`}>
                    <span className="flex items-center gap-[10px]">
                      <span className="min-w-0 flex-1 text-[16px] leading-[1.3] tracking-[-0.32px] text-[#222]">
                        {r.name}
                        {r.sub && (
                          <>
                            <br />
                            {r.sub}
                          </>
                        )}
                      </span>
                      {r.gear && <Gear />}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={on}
                        aria-label={r.name}
                        onClick={() => setOff((o) => ({ ...o, [r.name]: on }))}
                        className={`relative flex h-[26px] w-[50px] shrink-0 items-center rounded-[13px] border border-solid text-[11px] font-medium leading-none ${
                          on ? "justify-start border-[#22215c] bg-[#22215c] pl-[7px] text-white" : "justify-end border-[#aaa] bg-white pr-[5px] text-[#888]"
                        }`}
                      >
                        {on ? "ON" : "OFF"}
                        <span aria-hidden className={`absolute top-[2px] size-[20px] rounded-full ${on ? "right-[2px] bg-white" : "left-[2px] bg-[#d5d5dc]"}`} />
                      </button>
                    </span>
                    {r.checks && (
                      <span className="flex items-center gap-[14px] max-[400px]:gap-[6px]">
                        {r.checks.map((c) => (
                          <button
                            key={c}
                            type="button"
                            role="checkbox"
                            aria-checked={!!checked[c]}
                            onClick={() => setChecked((v) => ({ ...v, [c]: !v[c] }))}
                            className="flex min-w-0 flex-1 items-center gap-[8px] text-left text-[16px] leading-[1.2] tracking-[-0.32px] whitespace-nowrap text-[#222] active:opacity-70 max-[400px]:text-[14px]"
                          >
                            <svg aria-hidden viewBox="0 0 22 22" className="block size-[22px] shrink-0" fill="none">
                              <circle cx="11" cy="11" r="10" fill={checked[c] ? "#22215c" : "#fff"} stroke={checked[c] ? "#22215c" : "#bbb"} />
                              <path d="m6.5 11 3.2 3.2 5.8-6" stroke={checked[c] ? "#fff" : "#ccc"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                            <span className="min-w-0 flex-1 truncate">{c}</span>
                            <Gear />
                          </button>
                        ))}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <button type="button" onClick={onSave} className="h-[calc(env(safe-area-inset-bottom)+60px)] w-full shrink-0 bg-[#22215c] pb-[env(safe-area-inset-bottom)] text-[19px] font-bold tracking-[-0.38px] text-white active:opacity-80">
        저장
      </button>
    </div>
  );
}

// ── 화면 공유 → 공유하기 ───────────────────────────────────────
// 카카오톡 · SMS 두 가지만 있어요(실제 앱의 '더보기'는 동동 요청으로 뺌).
// 카카오톡: 휴대폰이 묻는 창 모양('열려고 합니다' · 취소/열기)이 뜨고, '취소'는 닫혀요. '열기'는 아래 KakaoLaunch(흉내)예요. 다른 앱을 열지 않아요.
// SMS: 새 메시지 창 모양이 뜨고, '받는 사람'을 쓰고 보내기 화살표를 누르면 보낸 화면(SmsSent)으로 넘어가요. 문자를 실제로 보내지 않아요. 붙는 그림 자리는 화면 모양의 회색 칸이에요.
type ShareStep = "pick" | "kakao" | "sms" | "launch" | "sent";

function AppIcon({ kind, size }: { kind: "kakao" | "sms"; size: number }) {
  return (
    <svg aria-hidden viewBox="0 0 72 72" style={{ width: size, height: size }} className="block shrink-0" fill="none">
      {kind === "kakao" ? (
        <>
          <circle cx="36" cy="36" r="36" fill="#fbe300" />
          <path d="M36 18c-11.6 0-21 7.3-21 16.3 0 5.8 3.9 10.9 9.8 13.800l-2 7.4 8.3-5.400c1.6.3 3.2.4 4.9.4 11.6 0 21-7.3 21-16.300S47.6 18 36 18Z" fill="#3a2a22" />
        </>
      ) : (
        <>
          <circle cx="36" cy="36" r="36" fill="#5fd630" />
          <rect x="17" y="23" width="38" height="26" rx="3" fill="#fff" />
          <path d="m19 26 17 13 17-13M19 46l12-11M53 46 41 35" stroke="#5fd630" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
}

// 카카오톡 '열기'를 누른 뒤(12/9 동동 요청, 석이 확인 필요): 01 휴대폰 홈 화면이 잠깐 보이고(0.8초), 카카오톡 아이콘 자리에서
// 노란 화면이 커지며 열린 뒤(0.9초), '보낼 곳 고르기' 화면이 떠요. 모두 이 창 안에서 그린 흉내예요.
// 실제 카카오톡을 열지 않고 아무것도 보내지 않아요. 홈 화면은 01(PhoneHome, 석이가 피그마에 넣은 그림)을 그대로 쓰고,
// 카카오톡 화면은 실제 모양 · 로고를 옮기지 않고 노란 바탕 · 말풍선 도형 · 회색 칸으로 그렸어요. 닫으면 영웅문S#으로 돌아와요.
function KakaoLaunch({ close }: { close: () => void }) {
  const [phase, setPhase] = useState<"home" | "open" | "app">("home");
  useEffect(() => {
    const t = setTimeout(() => setPhase((p) => (p === "home" ? "open" : "app")), phase === "home" ? 800 : 900);
    return () => clearTimeout(t);
  }, [phase]);
  return (
    <div className="absolute inset-0 overflow-hidden bg-black">
      {phase !== "app" && (
        <div aria-hidden inert className="pointer-events-none absolute inset-0">
          <PhoneHome />
        </div>
      )}
      {phase === "open" && (
        <div role="status" aria-label="카카오톡 여는 중" className="host-app-open absolute inset-0 flex items-center justify-center bg-[#fbe300]">
          <svg aria-hidden viewBox="0 0 72 72" className="block size-[96px]">
            <path d="M36 18c-11.6 0-21 7.3-21 16.3 0 5.8 3.9 10.9 9.8 13.8l-2 7.4 8.3-5.4c1.6.3 3.200.4 4.9.4 11.6 0 21-7.3 21-16.3S47.6 18 36 18Z" fill="#3a2a22" />
          </svg>
        </div>
      )}
      {phase === "app" && (
        <div className="absolute inset-0 flex flex-col bg-white pt-[env(safe-area-inset-top)]">
          <div className="relative flex h-[56px] w-full shrink-0 items-center justify-center border-b border-solid border-[#eeeef2]">
            <button type="button" onClick={close} aria-label="닫고 영웅문S#으로 돌아가기" className="absolute top-1/2 left-[8px] flex size-[44px] -translate-y-1/2 items-center justify-center active:opacity-70">
              <svg aria-hidden viewBox="0 0 24 24" className="block size-[22px]" fill="none">
                <path d="M5 5l14 14M19 5 5 19" stroke="#222" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </button>
            <span className="flex items-center gap-[6px]">
              <h2 className="text-[18px] font-bold leading-[1.2] tracking-[-0.36px] text-[#111]">보낼 곳 고르기</h2>
            </span>
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-[18px] overflow-y-auto px-[18px] pt-[18px]">
            {/* 보낼 것 미리보기: 실제 화면을 찍지 않고 회색 칸으로 그려요(SMS 창과 같은 모양). */}
            <div className="flex items-center gap-[12px] rounded-[14px] bg-[#f6f6f8] p-[12px]">
              <span aria-hidden className="flex h-[56px] w-[44px] shrink-0 flex-col justify-center gap-[5px] rounded-[8px] bg-[#f4f1ff] px-[6px]">
                <span className="h-[5px] w-[60%] rounded-[3px] bg-[#d9d2ee]" />
                <span className="h-[14px] w-full rounded-[4px] bg-white" />
                <span className="h-[10px] w-full rounded-[4px] bg-white" />
              </span>
              <span className="text-[16px] leading-[1.3] tracking-[-0.32px] text-[#111]">영웅문S#_홈</span>
            </div>
            <div aria-hidden className="flex h-[44px] w-full shrink-0 items-center rounded-[10px] bg-[#f3f3f6] px-[14px]">
              <span className="h-[10px] w-[34%] rounded-[5px] bg-[#dcdce2]" />
            </div>
            <ul aria-hidden className="flex flex-col">
              {[58, 42, 66, 50, 38, 60].map((w, i) => (
                <li key={i} className="flex items-center gap-[14px] py-[10px]">
                  <span className="size-[46px] shrink-0 rounded-[18px] bg-[#e6e6ec]" />
                  <span className="h-[12px] rounded-[6px] bg-[#e6e6ec]" style={{ width: `${w}%` }} />
                  <span className="min-w-0 flex-1" />
                  <span className="size-[22px] shrink-0 rounded-full border border-solid border-[#d5d5dc]" />
                </li>
              ))}
            </ul>
          </div>
          <div className="shrink-0 px-[18px] pt-[10px] pb-[calc(env(safe-area-inset-bottom)+16px)]">
            <button type="button" onClick={close} className="h-[54px] w-full rounded-[12px] bg-[#fbe300] text-[17px] font-bold tracking-[-0.34px] text-[#3a2a22] active:opacity-80">
              영웅문S#으로 돌아가기
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// 붙는 화면 그림 자리(12/10 동동 요청: 회색 칸 대신 글이 보이게): 03 영웅문S# 홈(해외)의 윗부분을 작게 그려요.
// 동동이 준 캡처의 짜임 · 글(애프터마켓 · 미국주식 거래시간 연장 · 로그인하고 내 자산 확인하기 · 서비스 둘러보기 · 지금 이 순간)을
// 코드로 옮긴 것이고, 실제 화면을 찍은 그림은 쓰지 않아요. 값(시세 · 금액)은 없어요. 아이콘은 단순한 도형이에요.
function SharePreview() {
  const row = (color: string, title: string, desc: string) => (
    <span className="flex items-center gap-[7px]">
      <span className="size-[13px] shrink-0 rounded-[3px]" style={{ background: color }} />
      <span className="flex min-w-0 flex-col gap-[2px]">
        <span className="flex items-center gap-[3px] text-[9.5px] leading-[1.2] font-medium text-[#222]">
          {title}
          <span className="flex size-[9px] items-center justify-center rounded-full bg-[#d6336c] text-[6px] leading-none font-bold text-white">N</span>
        </span>
        <span className="truncate text-[7px] leading-[1.2] text-[#9a9aa0]">{desc}</span>
      </span>
    </span>
  );
  return (
    <div aria-hidden className="flex flex-col gap-[7px] overflow-hidden rounded-[14px] bg-[#f1effd] px-[10px] pt-[8px]">
      <span className="flex items-center justify-between gap-[6px]">
        <span className="flex min-w-0 items-center gap-[4px]">
          <span className="flex h-[13px] w-[26px] shrink-0 items-center justify-end rounded-[7px] bg-[#e2e0ee] pr-[1px]">
            <span className="size-[11px] rounded-full bg-[linear-gradient(180deg,#3c5aa8_0%,#3c5aa8_45%,#e0485a_45%,#e0485a_100%)]" />
          </span>
          <span className="size-[3px] shrink-0 rounded-full bg-[#b58be8]" />
          <span className="truncate text-[7.5px] leading-[1.2] font-medium text-[#222]">애프터마켓</span>
        </span>
        <span className="shrink-0 rounded-[3px] bg-[#e6dcfa] px-[2px] text-[7.5px] leading-[1.3] font-bold text-[#6a3fd0]">미국주식 거래시간 연장</span>
      </span>
      <span className="flex h-[40px] items-center justify-center gap-[6px] rounded-[12px] bg-white">
        <span className="relative size-[14px] shrink-0 rounded-[5px] bg-[#d9d9de]">
          <span className="absolute -right-[2px] -bottom-[2px] size-[8px] rounded-full border-[1.5px] border-solid border-[#6a3fd0] bg-white" />
        </span>
        <span className="text-[9px] leading-[1.2] font-medium text-[#222]">로그인하고 내 자산 확인하기 &gt;</span>
      </span>
      <span className="flex flex-col gap-[9px] rounded-[12px] bg-white px-[10px] py-[11px]">
        <span className="text-[10.5px] leading-[1.2] font-bold text-[#222]">서비스 둘러보기</span>
        {row("#4fbf93", "오늘의 주문", "매도·매수주문을 한화면에서 빠르게!")}
        <span className="h-px w-full bg-[#eeeef2]" />
        {row("#c9d3e6", "투자정보", "실시간 주요 뉴스와 투자정보를 한번에!")}
      </span>
      <span className="flex items-center justify-between rounded-t-[12px] bg-white px-[10px] pt-[11px] pb-[5px]">
        <span className="text-[10.5px] leading-[1.2] font-bold text-[#222]">지금 이 순간</span>
        <svg viewBox="0 0 24 24" className="block size-[9px]" fill="none" stroke="#888" strokeWidth="2.4" strokeLinecap="round">
          <path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v4h-4" />
        </svg>
      </span>
    </div>
  );
}

// SMS 보낸 화면(12/10 동동 요청, 동동이 준 캡처의 짜임): 보내기 화살표를 누르면 대화 화면 모양으로 넘어가고,
// 붙인 화면 칸과 파란 말풍선이 아래(쓰던 자리)에서 제자리로 올라와요(0.5초, globals.css의 host-sms-send).
// 올라온 뒤 말풍선 아래에 '전송됨'이 떠요. 모두 이 창 안에서 그린 흉내라 실제 문자는 보내지 않고, 받는 사람도 저장하지 않아요.
// 휴대폰 문자 앱의 이름 · 로고는 옮기지 않았어요. 뒤로를 누르면 영웅문S#으로 돌아와요.
function SmsSent({ names, time, close }: { names: string[]; time: string; close: () => void }) {
  const first = names[0] ?? "";
  const title = names.length > 1 ? `${first} 외 ${names.length - 1}명` : first;
  // 이어서 보낸 글(12/10 동동 요청): 아래 입력 줄에 쓰고 화살표 · Enter를 누르면 파란 말풍선으로 붙어요.
  // 이 화면을 보는 동안만 기억하고 어디에도 저장하거나 보내지 않아요.
  const [more, setMore] = useState<string[]>([]);
  const [text, setText] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const ready = text.trim().length > 0;
  const sendMore = () => {
    const line = text.trim();
    if (!line) return;
    setMore((m) => [...m, line]);
    setText("");
  };
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [more.length]);
  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-white pt-[env(safe-area-inset-top)]">
      <div className="relative flex h-[112px] w-full shrink-0 flex-col items-center justify-end">
        <button type="button" onClick={close} aria-label="닫고 영웅문S#으로 돌아가기" className="absolute top-[12px] left-[16px] flex h-[44px] w-[56px] items-center justify-center rounded-[22px] border border-solid border-[#e3e3e8] bg-white shadow-[0px_2px_8px_0px_rgba(0,0,0,0.08)] active:opacity-70">
          <svg aria-hidden viewBox="0 0 24 24" className="block size-[22px]" fill="none">
            <path d="M15 5l-7 7 7 7" stroke="#111" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <span aria-hidden className="flex size-[58px] items-center justify-center rounded-full bg-gradient-to-b from-[#a9b4d8] to-[#7e86bd] text-[26px] leading-none font-bold text-white">
          {Array.from(first)[0]}
        </span>
        <h2 className="-mt-[6px] max-w-[70%] truncate rounded-[16px] border border-solid border-[#e9e9ee] bg-white px-[14px] py-[5px] text-[15px] leading-[1.2] font-bold text-[#111] shadow-[0px_2px_8px_0px_rgba(0,0,0,0.06)]">{title}</h2>
      </div>
      <p className="mt-[22px] shrink-0 text-center text-[12px] leading-[1.4] text-[#8e8e93]">
        문자 메시지
        <br />
        (오늘) {time}
      </p>
      <div ref={listRef} className="flex min-h-0 flex-1 flex-col items-end gap-[6px] overflow-y-auto px-[16px] pt-[14px] pb-[8px]">
        <div className="host-sms-send flex w-[64%] flex-col items-end gap-[6px]">
          <div className="w-full">
            <SharePreview />
          </div>
          <span className="rounded-[20px] rounded-br-[6px] bg-[#3b96f7] px-[16px] pt-[10px] pb-[26px] text-[17px] leading-[1.3] text-white">영웅문S#_홈</span>
          {more.length === 0 && (
            <span role="status" className="host-sms-sent pr-[4px] text-[11px] leading-[1.2] text-[#8e8e93]">
              전송됨
            </span>
          )}
        </div>
        {more.map((line, i) => (
          <div key={i} className="host-sms-more flex max-w-[78%] flex-col items-end gap-[6px]">
            <span className="rounded-[20px] rounded-br-[6px] bg-[#3b96f7] px-[16px] py-[9px] text-[17px] leading-[1.3] break-words whitespace-pre-wrap text-white [overflow-wrap:anywhere]">{line}</span>
            {i === more.length - 1 && (
              <span role="status" className="host-sms-sent pr-[4px] text-[11px] leading-[1.2] text-[#8e8e93]">
                전송됨
              </span>
            )}
          </div>
        ))}
      </div>
      {/* 아래 입력 줄: 왼쪽 '+'는 모양만 있어요 */}
      <div className="flex shrink-0 items-center gap-[10px] px-[16px] pt-[8px] pb-[calc(env(safe-area-inset-bottom)+14px)]">
        <span aria-hidden className="flex size-[42px] shrink-0 items-center justify-center rounded-full border border-solid border-[#e3e3e8] bg-white text-[26px] leading-none font-light text-[#111]">
          +
        </span>
        <div className="flex h-[42px] min-w-0 flex-1 items-center gap-[6px] rounded-[21px] border border-solid border-[#e3e3e8] bg-white pr-[6px] pl-[16px]">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, 200))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                sendMore();
              }
            }}
            aria-label="문자 메시지"
            placeholder="문자 메시지"
            enterKeyHint="send"
            autoComplete="off"
            className="h-full min-w-0 flex-1 border-0 bg-transparent text-[16px] text-[#111] outline-none placeholder:text-[#b9b9c0]"
          />
          {ready && (
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={sendMore} aria-label="보내기" className="flex size-[30px] shrink-0 items-center justify-center rounded-full bg-[#0a84ff] active:opacity-70">
              <svg aria-hidden viewBox="0 0 24 24" className="block size-[18px]" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 19V6M6.5 11.5 12 6l5.5 5.5" />
              </svg>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// SMS 창의 '받는 사람' 줄(12/10 동동 요청): 이름이나 번호를 쓰고 Enter · '+'를 누르면 파란 알약으로 붙어요(다섯 명까지).
// 알약을 누르면 빠져요. 쓴 것은 이 창을 보는 동안만 기억하고 어디에도 저장하거나 보내지 않아요(문자를 보내는 기능은 없어요).
const SMS_TO_MAX = 5;
function SmsTo({ onNames }: { onNames: (names: string[]) => void }) {
  const [people, setPeople] = useState<string[]>([]);
  const [text, setText] = useState("");
  // 받는 사람이 있으면(알약이 있거나 쓰는 중이면) 아래 보내기 화살표가 파래져요.
  // 쓰는 중인 글도 받는 사람으로 쳐요(알약으로 붙이지 않고 바로 보내기를 눌러도 되게).
  const typed = text.trim();
  const key = [...people, ...(typed && !people.includes(typed) ? [typed] : [])].join("\n");
  useEffect(() => onNames(key ? key.split("\n") : []), [key, onNames]);
  const full = people.length >= SMS_TO_MAX;
  const add = () => {
    const name = text.trim();
    if (!name || full) return;
    setPeople((p) => (p.includes(name) ? p : [...p, name]));
    setText("");
  };
  return (
    <div className="flex min-h-[50px] items-center gap-[8px] rounded-[25px] border border-solid border-[#e3e3e8] bg-white py-[7px] pr-[8px] pl-[18px] shadow-[0px_2px_8px_0px_rgba(0,0,0,0.05)]">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-[6px] gap-y-[6px]">
        <span className="shrink-0 text-[16px] leading-[1.2] text-[#999]">받는 사람:</span>
        {people.map((name) => (
          <button key={name} type="button" onClick={() => setPeople((p) => p.filter((n) => n !== name))} aria-label={`${name} 빼기`} className="flex h-[30px] max-w-full items-center rounded-[15px] bg-[#e5f0ff] px-[10px] text-[16px] leading-[1.2] text-[#0a6cff] active:opacity-70">
            <span className="truncate">{name}</span>
          </button>
        ))}
        {!full && (
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, 20))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                add();
              } else if (e.key === "Backspace" && !text) setPeople((p) => p.slice(0, -1));
            }}
            onBlur={add}
            aria-label="받는 사람"
            enterKeyHint="done"
            autoComplete="off"
            className="h-[30px] min-w-[80px] flex-1 border-0 bg-transparent text-[16px] leading-[1.2] text-[#111] outline-none"
          />
        )}
      </div>
      <button type="button" onClick={add} aria-label="받는 사람 더하기" className="flex size-[34px] shrink-0 items-center justify-center self-start rounded-full bg-[#ebebef] text-[22px] leading-none text-[#111] active:opacity-70">
        +
      </button>
    </div>
  );
}

export function ShareSheet({ onClosed }: { onClosed: () => void }) {
  const close = useBackClose(onClosed);
  const [step, setStep] = useState<ShareStep>("pick");
  const [smsTo, setSmsTo] = useState<string[]>([]);
  const [sentAt, setSentAt] = useState("");
  const smsReady = smsTo.length > 0;
  const send = () => {
    if (!smsReady) return;
    const now = new Date();
    setSentAt(`${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`);
    setStep("sent");
  };
  return (
    <div role="dialog" aria-modal="true" aria-label="공유하기" className="fixed inset-0 z-[80] mx-auto flex w-full max-w-[440px] items-center justify-center">
      <button type="button" aria-label="닫기" onClick={close} className="absolute inset-0 block size-full bg-black/40" />
      {step === "pick" && (
        <div className="relative w-[calc(100%-44px)] rounded-[12px] bg-white">
          <div className="relative flex h-[66px] items-center justify-center border-b border-solid border-[#d5d5dc]">
            <h2 className="text-[22px] font-bold leading-[1.2] tracking-[-0.44px] text-[#222]">공유하기</h2>
            <button type="button" onClick={close} aria-label="닫기" className="absolute top-1/2 right-[14px] flex size-[40px] -translate-y-1/2 items-center justify-center active:opacity-70">
              <svg aria-hidden viewBox="0 0 24 24" className="block size-[24px]" fill="none">
                <path d="M4 4l16 16M20 4 4 20" stroke="#555" strokeWidth="1.3" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          <div className="flex items-start justify-center gap-[44px] px-[24px] pt-[48px] pb-[46px]">
            {(
              [
                ["kakao", "카카오톡"],
                ["sms", "SMS"],
              ] as const
            ).map(([kind, name]) => (
              <button key={kind} type="button" onClick={() => setStep(kind)} className="flex flex-col items-center gap-[10px] active:opacity-70">
                <AppIcon kind={kind} size={72} />
                <span className="text-[15px] leading-[1.2] tracking-[-0.3px] text-[#333]">{name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {step === "kakao" && (
        <div role="alertdialog" aria-label="카카오톡 열기" className="relative flex w-[calc(100%-80px)] max-w-[360px] flex-col gap-[22px] rounded-[30px] bg-[#f4f4f6]/95 px-[18px] pt-[26px] pb-[18px] shadow-[0px_8px_30px_0px_rgba(0,0,0,0.2)] backdrop-blur-[10px]">
          <p className="px-[14px] text-[17px] leading-[1.45] tracking-[-0.34px] text-[#111]">
            ‘영웅문S#’에서 ‘카카오톡’을(를)
            <br />
            열려고 합니다.
          </p>
          <div className="flex gap-[10px]">
            <button type="button" onClick={close} className="h-[52px] min-w-0 flex-1 rounded-[26px] bg-[#d9d9de] text-[17px] font-medium text-[#111] active:opacity-80">
              취소
            </button>
            <button type="button" onClick={() => setStep("launch")} className="h-[52px] min-w-0 flex-1 rounded-[26px] bg-[#0a84ff] text-[17px] font-medium text-white active:opacity-80">
              열기
            </button>
          </div>
        </div>
      )}
      {step === "launch" && <KakaoLaunch close={close} />}
      {step === "sms" && (
        <div className="absolute inset-x-0 top-[calc(env(safe-area-inset-top)+52px)] bottom-0 flex flex-col gap-[16px] rounded-t-[34px] bg-[#fbfbfd] px-[18px] pt-[26px]">
          <div className="relative flex h-[44px] items-center justify-center">
            <h2 className="text-[18px] font-bold leading-[1.2] tracking-[-0.36px] text-[#111]">새로운 메시지</h2>
            <button type="button" onClick={close} aria-label="닫기" className="absolute top-0 right-0 flex size-[44px] items-center justify-center rounded-full border border-solid border-[#e3e3e8] bg-white shadow-[0px_2px_8px_0px_rgba(0,0,0,0.08)] active:opacity-70">
              <svg aria-hidden viewBox="0 0 24 24" className="block size-[20px]" fill="none">
                <path d="M5 5l14 14M19 5 5 19" stroke="#111" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          <SmsTo onNames={setSmsTo} />
          <div className="flex items-end gap-[10px]">
          {/* 왼쪽 '+'는 모양만 있어요 */}
          <span aria-hidden className="flex size-[42px] shrink-0 items-center justify-center rounded-full border border-solid border-[#e3e3e8] bg-white text-[26px] leading-none font-light text-[#b9b9c0] shadow-[0px_2px_8px_0px_rgba(0,0,0,0.05)]">
            +
          </span>
          <div className="relative flex min-w-0 flex-1 flex-col gap-[10px] rounded-[22px] border border-solid border-[#dedee4] bg-white p-[12px] shadow-[0px_2px_8px_0px_rgba(0,0,0,0.05)]">
            {/* 붙는 화면 그림 자리: 실제 화면을 찍지 않고 03 화면 모양만 회색 칸으로 그려요. */}
            <SharePreview />
            <span className="px-[4px] pb-[30px] text-[17px] leading-[1.3] text-[#111]">영웅문S#_홈</span>
            {/* 보내기 화살표: 받는 사람이 있으면 파란색이 되고(12/10 동동 요청), 누르면 '보낸 화면'으로 넘어가요. 실제 문자는 보내지 않아요. */}
            <button
              type="button"
              onClick={send}
              disabled={!smsReady}
              aria-label="보내기"
              className={`absolute right-[8px] bottom-[8px] flex h-[30px] w-[42px] items-center justify-center rounded-[15px] transition-colors active:opacity-70 ${smsReady ? "bg-[#0a84ff]" : "bg-[#ebebef]"}`}
            >
              <svg aria-hidden viewBox="0 0 24 24" className="block size-[18px]" fill="none" stroke={smsReady ? "#fff" : "#b9b9c0"} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 19V6M6.5 11.5 12 6l5.5 5.5" />
              </svg>
            </button>
          </div>
          </div>
        </div>
      )}
      {step === "sent" && <SmsSent names={smsTo} time={sentAt} close={close} />}
    </div>
  );
}

// ── 머리 줄의 '일반 | 간편' 알약 → 간편모드 안내(12/9 동동 요청, 석이 확인 필요) ─────────
// 누르면 아래에서 검은 안내 칸이 떠요(실제 앱 화면의 짜임과 문구). '취소'는 닫혀요.
// '간편모드 전환하기'를 누르면 화면 가운데에 '간편모드로 전환할게요'가 1.2초 뜨고, 02 로딩 화면이 2초 덮인 뒤
// 바로 간편모드 화면(SimpleHome)으로 바뀌어요. 그 화면의 '일반 | 간편' 알약 → '일반모드로 전환할까요?' → '모드 전환하기'도
// 같은 식으로 '일반모드로 전환할게요' → 로딩 → 일반모드예요(12/9 동동 요청: 01 홈 화면으로 나가지 않아요).
// 로딩 화면은 실제 앱의 그림(공식 캐릭터) 대신 우리 02 로딩 화면(components/intro/HeroesLoading.tsx)을 그대로 써요.
// 모드는 이 브라우저(localStorage 'kiwoot-host-simple')에 남기고, 01 설정 창의 '새 이용자로'에서 같이 지워요.
// 저장소가 막힌 환경에서는 이 탭에서만 기억해요. 안내 칸의 휴대폰 그림은 값 · 로고 없이 회색 칸으로만 그려요.
const MODE_KEY = "kiwoot-host-simple";
const MODE_EVENT = "kiwoot:host-mode";
let modeMemory: boolean | null = null;

function subscribeMode(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(MODE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(MODE_EVENT, onChange);
  };
}
const isSimple = () => modeMemory ?? storageGet(MODE_KEY) === "1";

export function ModePill() {
  // 서버에서는 모르니 일반모드로 그려요.
  const simple = useSyncExternalStore(subscribeMode, isSimple, () => false);
  const [sheet, setSheet] = useState<"ask" | "back" | null>(null);
  const [close] = useState(() => () => setSheet(null));
  // 바꾸는 중: 안내 글(toast) → 로딩(loading) → 끝
  const [switching, setSwitching] = useState<{ next: boolean; step: "toast" | "loading" } | null>(null);

  useEffect(() => {
    if (switching?.step !== "toast") return;
    const t = setTimeout(() => setSwitching((s) => (s ? { ...s, step: "loading" } : s)), 1200);
    return () => clearTimeout(t);
  }, [switching?.step]);

  const switchTo = (next: boolean) => {
    setSheet(null);
    setSwitching({ next, step: "toast" });
  };
  // 로딩이 다 차면 모드를 바꾸고 로딩을 걷어요.
  const finish = () => {
    if (!switching) return;
    const next = switching.next;
    modeMemory = storageSet(MODE_KEY, next ? "1" : "0") ? null : next;
    window.dispatchEvent(new Event(MODE_EVENT));
    setSwitching(null);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setSheet("ask")}
        aria-label="일반 모드 · 누르면 간편모드 안내"
        aria-haspopup="dialog"
        className="flex shrink-0 items-center overflow-clip rounded-[18px] border border-solid border-[#dfe0e5] bg-white p-[3px] active:opacity-80"
      >
        <span className="flex items-center rounded-[15px] bg-linear-to-r from-[#6e5cff] to-[#c643fe] px-[8px] py-[4px] text-[14px] font-bold leading-[20px] tracking-[-0.28px] whitespace-nowrap text-white">
          일반
        </span>
        <span className="flex items-center px-[8px] py-[4px] text-[14px] font-medium leading-[20px] tracking-[-0.28px] whitespace-nowrap text-[#383b40]">
          간편
        </span>
      </button>
      {simple && <SimpleHome onPill={() => setSheet("back")} />}
      {sheet === "ask" && !simple && <ModeAsk onClosed={close} onSwitch={() => switchTo(true)} />}
      {sheet === "back" && simple && <NormalSheet onCancel={close} onSwitch={() => switchTo(false)} />}
      {switching?.step === "toast" && (
        <div className="fixed inset-0 z-[90] mx-auto flex w-full max-w-[440px] items-center justify-center bg-black/35">
          <p role="status" className="rounded-[24px] bg-[#222]/85 px-[24px] py-[14px] text-[16px] font-medium leading-[20px] whitespace-nowrap text-white backdrop-blur-[3px]">
            {switching.next ? "간편모드로 전환할게요" : "일반모드로 전환할게요"}
          </p>
        </div>
      )}
      {switching?.step === "loading" && (
        <div className="fixed inset-0 z-[90] mx-auto w-full max-w-[440px] overflow-hidden bg-[#08091a]">
          <HeroesLoading onDone={finish} />
        </div>
      )}
    </>
  );
}

function ModeAsk({ onClosed, onSwitch }: { onClosed: () => void; onSwitch: () => void }) {
  const close = useBackClose(onClosed);
  return <ModeSheet close={close} onSwitch={onSwitch} />;
}

function ModeSheet({ close, onSwitch }: { close: () => void; onSwitch: () => void }) {
  return (
    <div role="dialog" aria-modal="true" aria-label="간편모드" className="fixed inset-0 z-[80] mx-auto flex w-full max-w-[440px] flex-col justify-end">
      <button type="button" aria-label="닫기" onClick={close} className="absolute inset-0 block size-full bg-black/35" />
      <div className="relative flex w-full flex-col overflow-clip rounded-t-[14px] bg-black pb-[calc(env(safe-area-inset-bottom)+24px)]">
        <div className="relative h-[366px] w-full overflow-clip">
          {/* 보라색 빗면 · 버튼은 실제 앱 캡처에서 뽑은 색이에요(12/9에 잠깐 글씨와 같은 마젠타로 바꿨다가 동동 요청으로 되돌림). 안내 글씨는 실제 앱의 파란색 대신 영웅문S# 아래 '메뉴' 버튼의 마젠타(#b43a6b, HostChrome.tsx와 같은 색)예요(12/9 동동 요청). */}
          <span aria-hidden className="absolute inset-0 bg-[#8a51de] [clip-path:polygon(100%_2%,100%_100%,17%_100%)]" />
          <div className="relative flex flex-col px-[36px] pt-[50px] max-[400px]:px-[24px]">
            <p className="text-[17px] leading-[1.35] tracking-[-0.34px] text-white">
              간단하고 EASY한
              <br />
              UI와 엄선된 서비스
            </p>
            <h2 className="pt-[8px] text-[30px] leading-[1.25] tracking-[-0.6px] text-white">간편모드</h2>
            <p className="pt-[28px] text-[18px] leading-[1.35] tracking-[-0.36px] text-[#b43a6b]">
              모드 전환 시
              <br />
              앱이 종료 돼요!
            </p>
            <p className="pt-[22px] text-[18px] leading-[1.35] tracking-[-0.36px] text-[#b43a6b]">앱을 재실행해주세요.</p>
          </div>
          {/* 휴대폰 그림 자리(값 · 로고 없는 회색 칸) */}
          <div aria-hidden className="absolute top-[98px] right-[34px] flex h-[290px] w-[196px] flex-col gap-[10px] rounded-t-[26px] border-[3px] border-b-0 border-solid border-[#e9e6f3] bg-[#f5f5f7] px-[12px] pt-[18px] max-[400px]:right-[16px] max-[400px]:w-[164px]">
            <span className="flex items-center justify-between">
              <span className="h-[12px] w-[52px] rounded-[6px] bg-[#cfcfd8]" />
              <span className="h-[12px] w-[44px] rounded-[6px] bg-[#e3e3e8]" />
            </span>
            <span className="flex gap-[6px]">
              <span className="h-[18px] w-[36px] rounded-[9px] bg-[#8a51de]" />
              <span className="h-[18px] w-[36px] rounded-[9px] bg-white" />
            </span>
            <span className="flex gap-[6px]">
              {[0, 1].map((i) => (
                <span key={i} className="flex h-[46px] min-w-0 flex-1 flex-col justify-center gap-[6px] rounded-[8px] bg-white px-[8px]">
                  <span className="h-[6px] w-[40%] rounded-[3px] bg-[#e3e3e8]" />
                  <span className="h-[8px] w-[72%] rounded-[4px] bg-[#cfcfd8]" />
                </span>
              ))}
            </span>
            <span className="flex min-h-0 flex-1 flex-col gap-[10px] rounded-t-[10px] bg-white px-[10px] pt-[12px]">
              <span className="h-[10px] w-[56%] rounded-[5px] bg-[#cfcfd8]" />
              <span className="h-px w-full bg-[#eeeef2]" />
              {[0, 1, 2].map((i) => (
                <span key={i} className="flex items-center gap-[8px]">
                  <span className="size-[20px] shrink-0 rounded-full bg-[#e3e3e8]" />
                  <span className="h-[8px] w-[46%] rounded-[4px] bg-[#e3e3e8]" />
                  <span className="h-px flex-1" />
                  <span className="h-[8px] w-[22%] rounded-[4px] bg-[#f3c6d8]" />
                </span>
              ))}
            </span>
          </div>
        </div>
        <div className="relative flex gap-[12px] px-[24px] pt-[14px]">
          <button type="button" onClick={close} className="h-[56px] w-[36%] shrink-0 rounded-[14px] border border-solid border-[#444] bg-black text-[18px] font-medium tracking-[-0.36px] text-[#686868] active:opacity-80">
            취소
          </button>
          <button type="button" onClick={onSwitch} className="h-[56px] min-w-0 flex-1 rounded-[14px] bg-[#8a51de] text-[18px] font-bold tracking-[-0.36px] whitespace-nowrap text-white active:opacity-80 max-[400px]:text-[16px]">
            간편모드 전환하기
          </button>
        </div>
      </div>
    </div>
  );
}

// 간편모드 화면(실제 앱 '탐색' 화면의 짜임). 값은 03 · 04에 이미 있는 시연용 값이에요(DEMO_ROOM_INDEXES · DEMO_VIEW_RANK의 위 다섯 줄, '시연용' 표시).
// 실제 앱의 지수 · 순위 · 가격은 옮기지 않았고, 키움 로고는 넣지 않았어요. 누를 수 있는 곳은 '일반 | 간편' 알약뿐이에요.
// 12/10: 랭킹 다섯 줄의 가격 · 등락률은 키움 현재가(DB live_quotes)를 읽어요. 못 읽으면 시연용 값이고 순서는 그대로예요.
const SIMPLE_LOGOS: Record<string, string> = {
  삼성전자: "/logos/stocks/K0002.png",
  SK하이닉스: "/logos/stocks/K0001.png",
  엑스게이트: "/figma/03/logo-xgate.png",
  LG씨엔에스: "/logos/stocks/K0039.png",
  아이씨티케이: "/logos/stocks/K0162.png",
};

function SimpleHome({ onPill }: { onPill: () => void }) {
  const rank = useViewRank();
  const nav = [
    ["탐색", "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 0c-3 3-3 15 0 18m0-18c3 3 3 15 0 18M3.5 9h17M3.5 15h17"],
    ["관심", "m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1.1 5.800L12 16.800l-5.3 2.8 1.1-5.8-4.3-4.1 5.9-.800L12 3.500Z"],
    ["자산", "M12 3a9 9 0 1 0 9 9h-9V3Z"],
    ["혜택", "M4 12V5h7l9 9-7 7-9-9Zm4.5-3.500h.01"],
    ["메뉴", "M4 4h16v16H4V4Zm8 0v16M4 12h16"],
  ] as const;
  return (
    <div role="dialog" aria-modal="true" aria-label="간편모드 화면" className="fixed inset-0 z-[80] mx-auto flex w-full max-w-[440px] flex-col bg-[#f5f5f7] pt-[calc(env(safe-area-inset-top)+8px)]">
      <div className="flex h-[64px] w-full shrink-0 items-center gap-[14px] px-[24px] max-[400px]:px-[16px]">
        <h2 className="text-[28px] font-bold leading-[1.2] tracking-[-0.56px] text-[#222]">탐색</h2>
        <span className="h-px min-w-px flex-1" />
        <button
          type="button"
          onClick={onPill}
          aria-label="간편 모드 · 누르면 일반모드 안내"
          className="flex shrink-0 items-center overflow-clip rounded-[18px] border border-solid border-[#dfe0e5] bg-white p-[3px] active:opacity-80"
        >
          <span className="flex items-center px-[8px] py-[4px] text-[14px] font-medium leading-[20px] tracking-[-0.28px] whitespace-nowrap text-[#383b40]">일반</span>
          <span className="flex items-center rounded-[15px] bg-linear-to-r from-[#6e5cff] to-[#c643fe] px-[8px] py-[4px] text-[14px] font-bold leading-[20px] tracking-[-0.28px] whitespace-nowrap text-white">
            간편
          </span>
        </button>
        <svg aria-hidden viewBox="0 0 28 28" className="block size-[28px] shrink-0" fill="none">
          <circle cx="12.5" cy="12.5" r="8" stroke="#222" strokeWidth="2" />
          <path d="m19 19 5 5" stroke="#222" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <svg aria-hidden viewBox="0 0 28 28" className="block size-[28px] shrink-0" fill="none">
          <path d="M7 12a7 7 0 0 1 14 0v5l2 3H5l2-3v-5ZM11.5 23.500a2.5 2.5 0 0 0 5 0" stroke="#222" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <div className="min-h-0 w-full flex-1 overflow-y-auto">
        <div className="flex gap-[8px] px-[24px] pt-[8px] max-[400px]:px-[16px]">
          {["국내", "미국", "ETF"].map((t, i) => (
            <span
              key={t}
              className={`flex h-[46px] items-center rounded-[23px] px-[20px] text-[16px] font-bold leading-[1.2] tracking-[-0.32px] ${
                i === 0 ? "bg-[#7a3fe0] text-white" : "bg-white text-[#222]"
              }`}
            >
              {t}
            </span>
          ))}
        </div>
        <div className="flex gap-[18px] px-[30px] pt-[24px] pb-[30px] max-[400px]:px-[20px]">
          {DEMO_ROOM_INDEXES.map((x, i) => (
            <span key={x.name} className={`flex flex-col gap-[6px] whitespace-nowrap ${i > 0 ? "border-l border-solid border-[#d5d5dc] pl-[18px]" : ""}`}>
              <span className="text-[14px] leading-[1.2] tracking-[-0.28px] text-[#333]">{x.name} ›</span>
              <span className="flex items-baseline gap-[6px]">
                <IndexNumbers name={x.name} value={x.value} valueClass="text-[17px] font-bold leading-[1.2] tracking-[-0.34px] text-[#222]" rateClass="text-[14px] leading-[1.2]" />
              </span>
            </span>
          ))}
        </div>
        <section className="flex flex-col rounded-t-[26px] bg-white px-[26px] pt-[34px] pb-[24px] max-[400px]:px-[18px]">
          <h3 className="pb-[20px] text-[23px] font-bold leading-[1.2] tracking-[-0.46px] text-[#222]">실시간 랭킹 TOP5</h3>
          <div className="flex gap-[26px] overflow-hidden border-b-2 border-solid border-[#eeeef2] whitespace-nowrap text-[17px] leading-[1.2] tracking-[-0.34px] text-[#666]">
            {["많이보는", "많이사는", "많이파는", "가격급등"].map((t, i) => (
              <span key={t} className={`-mb-[2px] pb-[10px] ${i === 0 ? "border-b-2 border-solid border-[#7a3fe0] font-bold text-[#7a3fe0]" : ""}`}>
                {t}
              </span>
            ))}
          </div>
          <ol className="flex flex-col pt-[10px]">
            {rank.slice(0, 5).map((r, i) => (
              <li key={r.name} className="flex flex-col">
                <div className="flex h-[68px] items-center gap-[12px]">
                  <span className="w-[14px] shrink-0 text-center text-[16px] leading-[1.2] text-[#333]">{i + 1}</span>
                  <Img
                    src={SIMPLE_LOGOS[r.name]}
                    width={46}
                    height={46}
                    className="block size-[46px] shrink-0 rounded-full border border-solid border-[#e6e6ec] bg-white object-cover"
                  />
                  <span className="min-w-0 flex-1 truncate text-[19px] font-medium leading-[1.2] tracking-[-0.38px] text-[#222]">{r.name}</span>
                  <span className={`flex shrink-0 flex-col items-end gap-[3px] ${r.up ? "text-[#e22d72]" : r.rate.startsWith("-") ? "text-[#1c4fde]" : "text-[#333]"}`}>
                    <FlashCell text={`${r.price}원`} className="text-[18px] font-bold leading-[1.2] tracking-[-0.36px] mr-[-2px] rounded-[3px] px-[2px]" />
                    <FlashCell text={r.rate} className="text-[14px] leading-[1.2] mr-[-2px] rounded-[3px] px-[2px]" />
                  </span>
                  <svg aria-hidden viewBox="0 0 24 24" className="block size-[22px] shrink-0" fill="none">
                    <path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1.1 5.800L12 16.800l-5.3 2.8 1.1-5.8-4.3-4.1 5.9-.800L12 3.500Z" stroke="#c4c4cc" strokeWidth="1.4" strokeLinejoin="round" />
                  </svg>
                </div>
                {i === 1 && (
                  <span className="mb-[6px] ml-[26px] flex h-[48px] items-center justify-between rounded-[12px] bg-linear-to-r from-[#fff6e4] via-[#eaf4ff] to-[#f1eaff] px-[18px] text-[15px] leading-[1.2] tracking-[-0.3px] text-[#333]">
                    🔥 지금 핫한 채팅방이에요
                    <Chevron color="#555" />
                  </span>
                )}
              </li>
            ))}
          </ol>
        </section>
      </div>
      <div className="flex w-full shrink-0 items-start justify-around border-t border-solid border-[#e6e6ec] bg-white pt-[12px] pb-[calc(env(safe-area-inset-bottom)+14px)]">
        {nav.map(([name, d], i) => (
          <span key={name} className={`flex flex-col items-center gap-[6px] text-[13px] leading-[1.2] ${i === 0 ? "font-bold text-[#7a3fe0]" : "text-[#222]"}`}>
            <svg aria-hidden viewBox="0 0 24 24" className="block size-[26px]" fill="none">
              <path d={d} stroke={i === 0 ? "#7a3fe0" : "#222"} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {name}
          </span>
        ))}
      </div>
    </div>
  );
}

// '일반모드로 전환할까요?' 칸. 가운데 그림은 주문 화면 짜임(값 없는 회색 칸)과 '간편모드 ⇄ 일반모드' 알약이에요.
function NormalSheet({ onCancel, onSwitch }: { onCancel: () => void; onSwitch: () => void }) {
  return (
    <div role="dialog" aria-modal="true" aria-label="일반모드로 전환" className="fixed inset-0 z-[81] mx-auto flex w-full max-w-[440px] flex-col justify-end">
      <button type="button" aria-label="닫기" onClick={onCancel} className="absolute inset-0 block size-full bg-black/40" />
      <div className="relative flex w-full flex-col rounded-t-[18px] bg-white px-[24px] pt-[18px] pb-[calc(env(safe-area-inset-bottom)+24px)]">
        <button type="button" onClick={onCancel} aria-label="닫기" className="-mr-[8px] flex size-[40px] items-center justify-center self-end active:opacity-70">
          <svg aria-hidden viewBox="0 0 24 24" className="block size-[22px]" fill="none">
            <path d="M5 5l14 14M19 5 5 19" stroke="#333" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
        <h2 className="text-[23px] font-bold leading-[1.3] tracking-[-0.46px] text-[#16151a]">일반모드로 전환할까요?</h2>
        {/* 휴대폰 그림: 실제 앱 주문 화면의 짜임만(종목 이름 · 값은 회색 칸). 색은 실제 앱 캡처에서 뽑았어요. */}
        <div aria-hidden className="relative mx-auto mt-[26px] mb-[40px] h-[214px] w-[204px]">
          <div className="flex h-full w-full flex-col overflow-clip rounded-t-[20px] border-[3px] border-b-0 border-solid border-[#e6e6ee] bg-white">
            <span className="flex h-[32px] w-full shrink-0 items-center gap-[7px] overflow-hidden bg-[#32336b] pl-[8px] text-[8.5px] leading-none whitespace-nowrap text-[#b9b9d6]">
              <svg viewBox="0 0 12 12" className="block size-[10px] shrink-0" fill="none">
                <path d="M11 6H2m0 0 3.5-3.5M2 6l3.5 3.5" stroke="#b9b9d6" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span>키움주문</span>
              <b className="text-white">호가주문</b>
              <span>자동감시주문</span>
              <span>체결확인</span>
            </span>
            <span className="flex flex-col gap-[6px] px-[6px] pt-[7px]">
              <span className="flex gap-[4px]">
                <span className="flex h-[28px] min-w-0 flex-1 flex-col justify-center gap-[4px] rounded-[3px] border border-solid border-[#d9d9e0] px-[6px]">
                  <span className="h-[6px] w-[46%] rounded-[2px] bg-[#c9c9d2]" />
                  <span className="h-[4px] w-[78%] rounded-[2px] bg-[#e6e6ec]" />
                </span>
                <span className="h-[28px] w-[20px] rounded-[3px] border border-solid border-[#d9d9e0]" />
                <span className="flex h-[28px] w-[48px] flex-col items-end justify-center gap-[4px] pr-[2px]">
                  <span className="h-[7px] w-[40px] rounded-[2px] bg-[#f0b3c9]" />
                  <span className="h-[4px] w-[34px] rounded-[2px] bg-[#f6d3df]" />
                </span>
                <span className="h-[28px] w-[20px] rounded-[3px] border border-solid border-[#d9d9e0]" />
              </span>
              <span className="flex gap-[4px]">
                <span className="h-[20px] w-[26px] rounded-[3px] border border-solid border-[#d9d9e0]" />
                <span className="h-[20px] min-w-0 flex-1 rounded-[3px] border border-solid border-[#d9d9e0]" />
                {[0, 1, 2].map((i) => (
                  <span key={i} className="h-[20px] w-[22px] rounded-[3px] border border-solid border-[#d9d9e0]" />
                ))}
              </span>
              <span className="flex gap-[4px] pt-[4px]">
                <span className="h-[18px] w-[26px] rounded-[3px] border border-solid border-[#9db4ee]" />
                <span className="h-[18px] min-w-0 flex-1 rounded-[3px] border border-solid border-[#d9d9e0]" />
                <span className="h-[18px] w-[28px] rounded-[3px] border border-solid border-[#d9d9e0]" />
                <span className="h-[18px] w-[24px] rounded-[3px] border border-solid border-[#d9d9e0]" />
                <span className="h-[18px] w-[26px] rounded-[3px] border border-solid border-[#f0a9c2]" />
              </span>
            </span>
            <span className="mt-[6px] flex min-h-0 flex-1 flex-col border-t border-solid border-[#e3e3ea]">
              {[0, 1, 2, 3, 4].map((i) => (
                <span key={i} className="flex h-[19px] shrink-0 border-b border-solid border-[#ececf2]">
                  <span className="h-full w-[14%] bg-[#eaf0fd]" />
                  <span className="flex h-full w-[20%] items-center justify-end border-l border-solid border-[#ececf2] pr-[4px]">
                    <span className="h-[4px] w-[10px] rounded-[2px] bg-[#d5d5dc]" />
                  </span>
                  <span className="flex h-full w-[26%] items-center justify-center border-l border-solid border-[#ececf2]">
                    <span className="h-[6px] w-[30px] rounded-[2px] bg-[#f0b3c9]" />
                  </span>
                  <span className="flex h-full min-w-0 flex-1 items-center gap-[4px] border-l border-solid border-[#ececf2] pl-[4px]">
                    <span className="h-[4px] w-[14px] rounded-[2px] bg-[#d5d5dc]" />
                    <span className={`h-[4px] w-[18px] rounded-[2px] ${i < 3 ? "bg-[#f6d3df]" : "bg-[#c9d6f7]"}`} />
                  </span>
                  <span className="h-full w-[12%] bg-[#fdeef3]" />
                </span>
              ))}
            </span>
          </div>
          <span className="absolute -bottom-[18px] left-1/2 flex h-[42px] w-[238px] max-w-[calc(100vw-48px)] -translate-x-1/2 items-center justify-center gap-[18px] rounded-[21px] border-[1.5px] border-solid border-[#0a0a1a] bg-linear-to-r from-[#9054e8] to-[#77b3fb] text-[17px] font-bold tracking-[-0.34px] whitespace-nowrap shadow-[0px_2px_0px_0px_#0a0a1a]">
            <span className="text-white/55">간편모드</span>
            <svg viewBox="0 0 20 16" className="block h-[14px] w-[18px]" fill="none">
              <path d="M2 5h15m0 0-3.5-3.5M18 11H3m0 0 3.5 3.5" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="text-white">일반모드</span>
          </span>
        </div>
        <p className="text-[17px] leading-[1.55] tracking-[-0.34px] text-[#131315]">
          주식 매매에 특화된 키움만의 강력한 트레이딩 툴, 일반모드로 전환 시 앱 재실행이 필요해요.
        </p>
        <p className="pt-[12px] pb-[26px] text-[15.5px] leading-[1.6] tracking-[-0.31px] text-[#7038c8]">
          아래 버튼을 누르면 앱이 <b>종료되어요.</b>
          <br />
          종료된 후 앱을 <b>재실행해주세요.</b>
        </p>
        <button type="button" onClick={onSwitch} className="h-[62px] w-full rounded-[18px] bg-[#7d3bdd] text-[18px] font-bold tracking-[-0.36px] text-white active:opacity-80">
          모드 전환하기
        </button>
      </div>
    </div>
  );
}

// ── 04 '지금 주목받고 있는 토론' 카드의 댓글 화면(12/9 동동 요청, 석이 확인 필요) ─────────
// 카드의 댓글 아이콘을 누르면 영웅문S# 토론 글 화면이 열려요(실제 앱 화면의 짜임: 뒤로 · 종목 이름 · 점 세 개,
// 원문, '댓글 N · 최신순', 댓글 줄, 맨 위로 버튼, 아래 입력창). 원문은 04 카드의 시연용 글 그대로이고,
// 댓글은 지어낸 시연용 글이에요(DEMO_COMMENTS, 새 글이 위). 실제 앱 이용자의 닉네임 · 사진 · 글은 옮기지 않았어요.
// 입력한 글은 이 화면을 보는 동안만 기억해요('나'). 서버 · DB · 다른 사람에게 보내지 않고,
// 둥지 채팅 · 둥지 지킴이와 이어지지 않아요. 글은 200자까지예요. 줄마다의 하트 · 답글 · 점 세 개, '최신순', '#'은 모양만 있어요.
export type MyComment = { text: string };
export type DiscussionPost = {
  author: string;
  profile: "default" | "sample";
  meta: string;
  tag: string;
  title: string;
  body: readonly string[];
  likes: string;
};

// 그림이 없는 글쓴이 · 댓글 쓴 사람은 새 얼굴에서 이름으로 골라요(12/10 석이 요청, lib/room.ts의 hostFace). 내 댓글 · 입력창은 기본 프로필 그림 그대로예요.
const SAMPLE_FACE = "/figma/04/profile-sample-44.png";

function Dots() {
  return (
    <span aria-hidden className="flex shrink-0 items-center gap-[4px]">
      {[0, 1, 2].map((i) => (
        <span key={i} className="size-[4px] rounded-full bg-[#9a9aa2]" />
      ))}
    </span>
  );
}

export function CommentSheet({
  post,
  count,
  mine,
  onAdd,
  onClosed,
}: {
  post: DiscussionPost;
  count: string;
  mine: MyComment[];
  onAdd: (text: string) => void;
  onClosed: () => void;
}) {
  const close = useBackClose(onClosed);
  const [text, setText] = useState("");
  const [down, setDown] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const commentsRef = useRef<HTMLDivElement>(null);

  // 내 글을 올리면 댓글 맨 위(새 글 자리)가 보이게 해요.
  useEffect(() => {
    if (mine.length > 0) commentsRef.current?.scrollIntoView({ block: "start" });
  }, [mine.length]);

  const send = () => {
    const t = text.trim();
    if (!t) return;
    onAdd(t);
    setText("");
  };
  const rows = [...mine.map((m) => ({ nick: "나", text: m.text, time: "방금" })).reverse(), ...[...DEMO_COMMENTS].reverse()];
  return (
    <div role="dialog" aria-modal="true" aria-label={`${post.title} · 댓글`} className="fixed inset-0 z-[80] mx-auto flex w-full max-w-[440px] flex-col bg-white pt-[env(safe-area-inset-top)]">
      <div className="relative flex h-[56px] w-full shrink-0 items-center justify-center">
        <button type="button" onClick={close} aria-label="뒤로" className="absolute top-1/2 left-[10px] flex size-[44px] -translate-y-1/2 items-center justify-center active:opacity-70">
          <svg aria-hidden viewBox="0 0 24 24" className="block size-[24px]" fill="none">
            <path d="m15 4-8 8 8 8" stroke="#222" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <span className="flex items-center gap-[6px]">
          <h2 className="text-[19px] font-bold leading-[1.2] tracking-[-0.38px] text-[#222]">{post.tag.replace(/^#/, "")}</h2>
        </span>
        <span className="absolute top-1/2 right-[22px] -translate-y-1/2">
          <Dots />
        </span>
      </div>
      <div ref={scrollRef} onScroll={(e) => setDown(e.currentTarget.scrollTop > 200)} className="relative min-h-0 w-full flex-1 overflow-y-auto">
        {/* 원문(04 카드의 글 그대로) */}
        <article className="flex flex-col gap-[14px] px-[22px] pt-[14px] pb-[22px]">
          <div className="flex items-center gap-[12px]">
            <Img src={post.profile === "sample" ? SAMPLE_FACE : hostFace(post.author)} width={44} height={44} className="block size-[44px] shrink-0 rounded-full object-cover" />
            <span className="flex min-w-0 flex-1 flex-col gap-[4px] leading-[1.2]">
              <span className="text-[17px] font-medium tracking-[-0.34px] text-[#222]">{post.author}</span>
              <span className="flex gap-[4px] text-[14px] tracking-[-0.28px]">
                <span className="text-[#b6b6b6]">{post.meta}</span>
                <span className="text-[#3f8dfb]">{post.tag}</span>
              </span>
            </span>
          </div>
          <h3 className="text-[19px] font-bold leading-[1.35] tracking-[-0.38px] text-[#222]">{post.title}</h3>
          <div className="flex flex-col text-[16px] leading-[1.6] tracking-[-0.32px] break-words text-[#333]">
            {post.body.map((p, i) => (
              <p key={i} className="min-h-[12px]">
                {p}
              </p>
            ))}
          </div>
          <div className="flex items-center gap-[6px] pt-[4px] text-[14px] leading-[1.2] text-[#b6b6b6]">
            <svg aria-hidden viewBox="0 0 20 20" className="block size-[20px] shrink-0" fill="none">
              <path d="M10 16.5C4 12.5 2.5 9.8 2.5 7.3C2.5 5.2 4.1 3.6 6.1 3.6C7.6 3.6 9 4.4 10 5.8C11 4.4 12.4 3.6 13.9 3.6C15.9 3.6 17.5 5.2 17.5 7.3C17.5 9.8 16 12.5 10 16.5Z" stroke="#B6B6B6" strokeWidth="1.6" strokeLinejoin="round" />
            </svg>
            {post.likes}
          </div>
        </article>
        <div aria-hidden className="h-[8px] w-full bg-[#f3f3f6]" />
        <div ref={commentsRef} className="flex items-center justify-between px-[22px] pt-[18px] pb-[6px]">
          <span className="text-[16px] font-bold leading-[1.2] tracking-[-0.32px] text-[#222]">댓글 {count}</span>
          <span className="flex items-center gap-[6px] text-[15px] leading-[1.2] tracking-[-0.3px] text-[#333]">
            최신순
            <svg aria-hidden viewBox="0 0 16 16" className="block size-[14px]" fill="none">
              <path d="M5 13V3m0 10-2.5-2.5M11 3v10m0-10 2.5 2.5" stroke="#333" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </div>
        <ul className="flex flex-col px-[22px] pb-[24px]">
          {rows.map((c, i) => (
            <li key={`${c.nick}-${c.time}-${i}`} className={`flex flex-col gap-[16px] py-[22px] ${i > 0 ? "border-t border-solid border-[#e6e6ec]" : ""}`}>
              <span className="flex items-center gap-[12px]">
                <Img src={c.nick === "나" ? "/figma/04/profile-default-44.svg" : hostFace(c.nick)} width={40} height={40} className="block size-[40px] shrink-0 rounded-full object-cover" />
                <span className="flex min-w-0 flex-1 flex-col gap-[4px] leading-[1.2]">
                  <span className={`text-[16px] font-medium tracking-[-0.32px] ${c.nick === "나" ? "text-[#6a42de]" : "text-[#222]"}`}>{c.nick}</span>
                  <span className="text-[13.5px] text-[#aaa]">{c.time}</span>
                </span>
              </span>
              <span className="text-[16px] leading-[1.5] tracking-[-0.32px] break-words text-[#333]">{c.text}</span>
              <span aria-hidden className="flex items-center gap-[6px] text-[14px] leading-[1.2] text-[#999]">
                <svg viewBox="0 0 20 20" className="block size-[20px] shrink-0" fill="none">
                  <path d="M10 16.5C4 12.5 2.5 9.8 2.5 7.3C2.5 5.2 4.1 3.6 6.1 3.6C7.6 3.6 9 4.4 10 5.8C11 4.4 12.4 3.6 13.9 3.6C15.9 3.6 17.5 5.2 17.5 7.3C17.5 9.8 16 12.5 10 16.5Z" stroke="#999" strokeWidth="1.4" strokeLinejoin="round" />
                </svg>
                0
                <svg viewBox="0 0 20 20" className="ml-[10px] block size-[20px] shrink-0" fill="none">
                  <path d="M10 3a7 7 0 1 0 3.4 13.1L17 17l-.9-3.4A7 7 0 0 0 10 3Z" stroke="#999" strokeWidth="1.4" strokeLinejoin="round" />
                  <path d="M7 10h.01M10 10h.01M13 10h.01" stroke="#999" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
                <span className="h-px min-w-px flex-1" />
                <Dots />
              </span>
            </li>
          ))}
        </ul>
      </div>
      {down && (
        <button
          type="button"
          aria-label="맨 위로"
          onClick={() => scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" })}
          className="absolute right-[22px] bottom-[calc(env(safe-area-inset-bottom)+84px)] flex size-[52px] items-center justify-center rounded-full bg-white shadow-[0px_2px_10px_0px_rgba(0,0,0,0.16)] active:opacity-80"
        >
          <svg aria-hidden viewBox="0 0 24 24" className="block size-[22px]" fill="none">
            <path d="M12 19V5m0 0-6 6m6-6 6 6" stroke="#222" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        className="flex shrink-0 items-center gap-[10px] border-t border-solid border-[#d9d9de] bg-white px-[10px] pt-[10px] pb-[calc(env(safe-area-inset-bottom)+10px)]"
      >
        <Img src="/figma/04/profile-default-44.svg" width={36} height={36} className="block size-[36px] shrink-0 rounded-full" />
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={200}
          placeholder="댓글을 입력해주세요"
          aria-label="댓글 입력"
          className="h-[40px] min-w-0 flex-1 bg-transparent text-[16px] leading-[1.2] tracking-[-0.32px] text-[#222] outline-none placeholder:text-[#b6b6b6]"
        />
        {text.trim() ? (
          <button type="submit" className="h-[40px] shrink-0 rounded-[8px] bg-[#3f8dfb] px-[14px] text-[15px] font-bold text-white active:opacity-80">
            등록
          </button>
        ) : (
          <span aria-hidden className="flex size-[40px] shrink-0 items-center justify-center rounded-[8px] bg-[#f1f1f4] text-[20px] leading-none text-[#555]">
            #
          </span>
        )}
      </form>
    </div>
  );
}
