"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  DEMO_CHAT_ROOMS,
  DEMO_CHAT_ROOMS_MORE,
  DEMO_CHAT_ROOMS_US,
  DEMO_CHAT_ROOMS_US_MORE,
} from "@/lib/demo-community";
import { Img } from "./Img";

// 04 커뮤니티의 글쓰기(펜) 버튼과 영웅문S# 토론 글쓰기 화면(12/9 동동 요청, 석이 확인 필요).
// 실제 앱 화면의 짜임(취소 · 검색 · 등록, 종목 안내 줄, 제목 · 본문 입력, 글자 수, 아래 도구 줄 여섯 칸)을 코드로 그린 것이에요.
// 쓴 글은 이 화면을 보는 동안만 기억하고, 서버 · DB · 다른 사람에게 보내지 않아요(둥지 채팅 · 둥지 지킴이와 이어지지 않아요).
// 펜 버튼을 누르면 글쓰기 화면 위에 '종목검색' 시트가 먼저 떠요(12/9 동동 요청: 종목을 고른 뒤 글쓰기). 종목을 고르면 시트가 닫히고
// 고른 종목이 '○○에 글 남기는 중'으로 보여요. 고를 수 있는 종목은 04 채팅방 목록에 이미 있는 종목들이에요(lib/demo-community.ts, 이름 · 코드는 섹터 DB 파일에서).
// '최근 조회' · '실시간 조회 상위' 알약은 그 목록에서 고른 자리 채움이고 실제 조회 순위가 아니에요(숫자 없음).
// '등록': 종목이 없으면 실제 앱의 안내 글('토론을 등록할 종목을 지정해주세요.'), 본문이 비었으면 '내용을 입력해주세요.'가 잠깐 뜨고,
// 둘 다 있으면 '게시글을 등록하시겠습니까?' 창이 뜨고 '확인'을 누르면 화면이 닫혀요(제목은 선택). 글은 어디에도 올라가지 않아요.
// 아래 도구 줄(이미지 · 투표 · 수익률 · 거래내역 · 종목태그 · 차트인증)은 모양만 있고, 아이콘은 단순한 선으로 그렸어요.

// 고를 수 있는 종목: 04 채팅방 목록의 종목(국내 · 해외). 이름이 같은 것은 한 번만.
const STOCKS: string[] = Array.from(
  new Set(
    [
      ...DEMO_CHAT_ROOMS_US,
      ...DEMO_CHAT_ROOMS,
      ...DEMO_CHAT_ROOMS_US_MORE,
      ...DEMO_CHAT_ROOMS_MORE,
    ].map((r) => r.name),
  ),
);
const RECENT = STOCKS.slice(0, 1);
const TOP = STOCKS.slice(0, 3);

const BODY_MAX = 1500;
const TITLE_MAX = 40;

// 피그마에서 글쓰기 버튼은 화면 왼쪽에서 364px, 한 줄 띠 위 13px에 떠 있어요.
export function WriteButton() {
  const [open, setOpen] = useState(false);
  const onClosed = useCallback(() => setOpen(false), []);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="토론 글쓰기"
        aria-haspopup="dialog"
        className="absolute bottom-[calc(120px+env(safe-area-inset-bottom))] right-[20px] flex size-[56px] items-center justify-center overflow-clip rounded-[28px] bg-[#222] shadow-[0px_4px_12px_0px_rgba(0,0,0,0.18)] active:opacity-80"
      >
        <Img src="/figma/04/icon-write.svg" width={24} height={24} className="block size-[24px] shrink-0" />
      </button>
      {open && <WriteScreen onClosed={onClosed} />}
    </>
  );
}

function WriteScreen({ onClosed }: { onClosed: () => void }) {
  // 휴대폰의 뒤로 가기로도 닫혀요.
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
  const close = () => (pushed ? window.history.back() : onClosed());

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [stock, setStock] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false); // '게시글을 등록하시겠습니까?' 창
  const [picking, setPicking] = useState(true); // 처음에 종목검색 시트가 먼저 떠요
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const say = (text: string) => {
    setNotice(text);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setNotice(null), 2000);
  };
  const submit = () => {
    if (!stock) return say("토론을 등록할 종목을 지정해주세요.");
    if (!body.trim()) return say("내용을 입력해주세요.");
    setNotice(null);
    setConfirming(true);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="토론 글쓰기"
      className="fixed inset-0 z-[80] mx-auto flex w-full max-w-[440px] flex-col bg-white pt-[env(safe-area-inset-top)] tracking-[-0.02em]"
    >
      <div className="flex h-[58px] shrink-0 items-center justify-between px-[22px]">
        <button type="button" onClick={close} className="relative text-[17px] leading-[1.2] text-[#222] after:absolute after:-inset-[12px] after:content-[''] active:opacity-60">
          취소
        </button>
        <span className="flex items-center gap-[22px]">
          <button type="button" onClick={() => setPicking(true)} aria-label="종목검색" className="relative flex size-[22px] items-center justify-center after:absolute after:-inset-[10px] after:content-[''] active:opacity-60">
            <svg aria-hidden viewBox="0 0 24 24" className="block size-[22px]" fill="none" stroke="#777" strokeWidth="1.8" strokeLinecap="round">
              <circle cx="11" cy="11" r="6.5" />
              <path d="M16 16l4 4" />
            </svg>
          </button>
          <button type="button" onClick={submit} className="relative text-[17px] leading-[1.2] text-[#222] after:absolute after:-inset-[12px] after:content-[''] active:opacity-60">
            등록
          </button>
        </span>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-[22px]">
        {stock ? (
          <button type="button" onClick={() => setPicking(true)} aria-label={`고른 종목 ${stock}, 바꾸기`} className="shrink-0 self-start text-left text-[13px] leading-[1.3] font-medium text-[#888] active:opacity-70">
            <b className="font-bold text-[#222]">{stock}</b>에 글 남기는 중
          </button>
        ) : (
          <p className="text-[13px] leading-[1.3] font-medium text-[#555]">토론을 등록할 종목을 지정해주세요.</p>
        )}
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value.slice(0, TITLE_MAX))}
          maxLength={TITLE_MAX}
          aria-label="제목"
          placeholder="제목을 입력해 주세요. (선택)"
          className="mt-[10px] h-[54px] w-full shrink-0 border-0 border-b border-solid border-[#dcdce0] bg-transparent px-[10px] text-[18px] text-[#222] outline-none placeholder:text-[#b5b5ba]"
        />
        <div className="relative mt-[22px] shrink-0">
          {/* 본문이 비어 있을 때 보이는 안내 두 덩어리(실제 앱 글) */}
          {body === "" && (
            <div aria-hidden className="pointer-events-none absolute inset-0 flex flex-col gap-[26px] text-[17px] leading-[1.55] text-[#b5b5ba]">
              <p>생각을 남겨주세요.</p>
              <p>광고, 욕설, 비방 등의 글을 남기면 사전 통보 없이 삭제될 수 있으며, 커뮤니티 활동에 제한이 될 수 있어요.</p>
            </div>
          )}
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value.slice(0, BODY_MAX))}
            maxLength={BODY_MAX}
            aria-label="본문"
            rows={6}
            className="relative block min-h-[150px] w-full resize-none border-0 bg-transparent p-0 text-[17px] leading-[1.55] text-[#222] outline-none"
          />
        </div>
        <p className="mt-[6px] shrink-0 text-right text-[14px] leading-[1.2] text-[#b5b5ba]">
          ({body.length}/{BODY_MAX})
        </p>
      </div>

      {notice && (
        <p role="status" className="pointer-events-none absolute inset-x-[24px] bottom-[calc(92px+env(safe-area-inset-bottom))] rounded-[12px] bg-[#333]/95 px-[16px] py-[13px] text-center text-[14px] leading-[1.3] text-white">
          {notice}
        </p>
      )}

      {/* 아래 도구 줄: 모양만 */}
      <ul aria-hidden className="flex shrink-0 items-start border-0 border-t border-solid border-[#dcdce0] bg-white pt-[10px] pb-[calc(10px+env(safe-area-inset-bottom))]">
        {TOOLS.map((t) => (
          <li key={t.name} className={`flex min-w-0 flex-1 flex-col items-center gap-[6px] ${t.dim ? "opacity-40" : ""}`}>
            <svg viewBox="0 0 24 24" className="block size-[22px]" fill="none" stroke="#555" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              {t.icon}
            </svg>
            <span className="text-[13px] leading-[1.2] whitespace-nowrap text-[#444] max-[380px]:text-[12px]">{t.name}</span>
          </li>
        ))}
      </ul>

      {confirming && (
        <div role="alertdialog" aria-modal="true" aria-label="게시글 등록 확인" className="absolute inset-0 z-[2] flex items-center justify-center bg-black/40 px-[30px]">
          <div className="w-full rounded-[24px] bg-white px-[18px] pt-[26px] pb-[18px]">
            <h2 className="text-[19px] leading-[1.3] font-bold text-[#333]">게시글을 등록하시겠습니까?</h2>
            <p className="mt-[14px] text-[15px] leading-[1.45] text-[#333]">내가 쓴 모든 게시물은 프로필에서 확인 가능해요</p>
            <div className="mt-[30px] flex gap-[8px]">
              <button type="button" onClick={() => setConfirming(false)} className="h-[50px] w-[76px] shrink-0 rounded-[14px] bg-[#e8e9ec] text-[16px] font-bold text-[#333] active:opacity-70">
                취소
              </button>
              {/* 확인: 화면이 닫혀요. 글은 어디에도 올라가지 않아요 */}
              <button type="button" onClick={close} className="h-[50px] min-w-0 flex-1 rounded-[14px] bg-[#1f1f63] text-[16px] font-bold text-white active:opacity-80">
                확인
              </button>
            </div>
          </div>
        </div>
      )}

      {picking && (
        <StockPicker
          onPick={(name) => {
            setStock(name);
            setPicking(false);
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </div>
  );
}

// 종목검색 시트: 글쓰기 화면 위에 아래에서 올라온 흰 시트(실제 앱 화면의 짜임). 검색어가 이름에 든 종목만 보여요.
function StockPicker({ onPick, onClose }: { onPick: (name: string) => void; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const found = q ? STOCKS.filter((n) => n.toLowerCase().includes(q)) : [];
  const chip = "flex h-[34px] shrink-0 items-center rounded-[17px] bg-[#eef4ff] px-[14px] text-[15px] leading-[1.2] font-medium whitespace-nowrap text-[#2d7df0] active:opacity-70";

  return (
    <div role="dialog" aria-modal="true" aria-label="종목검색" className="absolute inset-0 z-[1] flex flex-col">
      <button type="button" aria-label="닫기" onClick={onClose} className="absolute inset-0 block size-full bg-black/40" />
      <div className="relative mt-[calc(env(safe-area-inset-top)+46px)] flex min-h-0 flex-1 flex-col rounded-t-[26px] bg-white px-[22px] pt-[30px]">
        <div className="flex shrink-0 items-center justify-between">
          <h2 className="text-[24px] leading-[1.2] font-bold text-[#222]">종목검색</h2>
          <button type="button" onClick={onClose} aria-label="닫기" className="flex size-[40px] items-center justify-center active:opacity-60">
            <svg aria-hidden viewBox="0 0 24 24" className="block size-[24px]" fill="none" stroke="#222" strokeWidth="1.8" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <label className="mt-[22px] flex h-[48px] shrink-0 items-center gap-[10px] rounded-[12px] bg-[#f2f3f5] px-[16px]">
          <svg aria-hidden viewBox="0 0 24 24" className="block size-[20px] shrink-0" fill="none" stroke="#888" strokeWidth="1.8" strokeLinecap="round">
            <circle cx="11" cy="11" r="6.5" />
            <path d="M16 16l4 4" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value.slice(0, 20))}
            aria-label="종목 검색어"
            placeholder="검색어를 입력 하세요"
            className="min-w-0 flex-1 border-0 bg-transparent text-[16px] text-[#222] outline-none placeholder:text-[#9a9aa0] [&::-webkit-search-cancel-button]:hidden"
          />
        </label>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-[calc(24px+env(safe-area-inset-bottom))]">
          {q ? (
            found.length > 0 ? (
              <ul className="mt-[18px] flex flex-wrap gap-[8px]">
                {found.map((n) => (
                  <li key={n}>
                    <button type="button" onClick={() => onPick(n)} className={chip}>
                      #{n}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-[24px] text-[15px] leading-[1.4] text-[#999]">검색 결과가 없어요.</p>
            )
          ) : (
            <>
              <h3 className="mt-[24px] text-[16px] leading-[1.2] font-medium text-[#555]">최근 조회</h3>
              <ul className="mt-[14px] flex flex-wrap gap-[8px]">
                {RECENT.map((n) => (
                  <li key={n}>
                    <button type="button" onClick={() => onPick(n)} className={chip}>
                      #{n}
                    </button>
                  </li>
                ))}
              </ul>
              <h3 className="mt-[30px] text-[16px] leading-[1.2] font-medium text-[#555]">실시간 조회 상위</h3>
              <ul className="mt-[14px] flex flex-wrap gap-[8px]">
                {TOP.map((n) => (
                  <li key={n}>
                    <button type="button" onClick={() => onPick(n)} className={chip}>
                      #{n}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const TOOLS: { name: string; dim?: boolean; icon: ReactNode }[] = [
  {
    name: "이미지",
    icon: (
      <>
        <rect x="4" y="5" width="16" height="14" rx="2.5" />
        <circle cx="9" cy="10" r="1.4" />
        <path d="M5 17l4.5-4 3.5 3 2.5-2 3.5 3" />
      </>
    ),
  },
  {
    name: "투표",
    icon: (
      <>
        <rect x="4" y="5" width="16" height="4" rx="1.2" />
        <path d="M5.5 9v8.5a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V9" />
        <path d="M10 13h4" />
      </>
    ),
  },
  {
    name: "수익률",
    icon: (
      <>
        <ellipse cx="10" cy="7" rx="5.5" ry="2.5" />
        <path d="M4.5 7v4c0 1.4 2.5 2.5 5.5 2.5" />
        <path d="M4.5 11v4c0 1.4 2.5 2.5 5.5 2.5" />
        <ellipse cx="15.5" cy="16.5" rx="4.5" ry="2.5" />
      </>
    ),
  },
  {
    name: "거래내역",
    icon: (
      <>
        <path d="M12 4v16" />
        <path d="M12 6h6l1.5 2L18 10h-6" />
        <path d="M12 12H6l-1.5 2L6 16h6" />
      </>
    ),
  },
  {
    name: "종목태그",
    icon: <path d="M9.5 4l-2 16M16.5 4l-2 16M4.5 9h16M3.5 15h16" />,
  },
  {
    name: "차트인증",
    dim: true,
    icon: (
      <>
        <path d="M7 4v16M12 4v16M17 4v16" />
        <rect x="5.5" y="8" width="3" height="5" rx="1" />
        <rect x="10.5" y="11" width="3" height="5" rx="1" />
        <rect x="15.5" y="6" width="3" height="5" rx="1" />
      </>
    ),
  },
];
