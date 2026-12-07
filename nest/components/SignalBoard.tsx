"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type RefObject,
} from "react";
import { prepareProfile } from "@/app/nest/[id]/profile-actions";
import {
  isDemoHeld,
  SORT_KEYS,
  SORT_LABEL,
  sortByHolding,
  type SortKey,
} from "@/lib/demo-holdings";
import { markJoined } from "@/lib/marks";
import { stockLogo } from "@/lib/stock-logos";
import { nicknameForProfile, saveNickname } from "@/lib/nickname";
import { NICKNAME_TEXT, type NicknameCode } from "@/lib/nickname-text";
import {
  signalBar,
  signalDots,
  similarLabel,
  voteBar,
  votePercent,
} from "@/lib/room";
import { sectorIcon } from "@/lib/sector-icons";
import { ensureSignedIn, getSupabaseBrowser } from "@/lib/supabase-browser";
import { toTallyRows, type TallyRow } from "@/lib/tally";

// 05 '관련 종목' 카드 + 05-4·05-5 정렬(시연용 보유) + 05-6 종목 검색 + 07 닫힌 둥지의 투표 결과 줄
// + 05-1 · 05-2 종목 시트(과거 신호 · 투표 · 종목방 줄) + 05-3 기존 종목방 자리 표시.
// - 과거 반응 건수(신호)와 투표는 따로예요. 투표는 신호 계산에 쓰이지 않아요.
// - 막대는 왼쪽부터 하락 · 무반응 · 상승. 하락과 상승 건수를 양 끝에 늘 함께 보여 줘요.
// - 오른다·내린다를 같은 크기로 나란히 둬요. 한쪽만 강조하지 않아요.
// - 열린 둥지에서는 내가 투표한 종목의 결과만 보여요(DB 함수 vote_tally가 정해요).
// - 피그마의 평균 수익률, 관련 공시, 종목방 참여 인원, 투표 전 인원은 넣지 않아요.

export type StockRow = {
  stockId: string;
  name: string;
  sector: string;
  domestic: boolean;
  cases: number;
  up: number;
  down: number;
  none: number;
  enough: boolean; // 사례가 MIN_CASES건 이상(아니면 '근거 부족')
  level: number | null; // 섹터의 match_level(0 같은 유형 · 1~3 넓혀 찾음)
};

type Tally = Omit<TallyRow, "stockId">;
type Load = "loading" | "ok" | "error";

const DIRECTION_TEXT = { up: "오른다", down: "내린다" } as const;

const FAIL_TEXT: Record<string, string> = {
  not_signed_in: "로그인이 풀렸어요. 화면을 새로 열어 주세요.",
  closed: "닫힌 둥지예요. 투표는 끝났어요.",
  no_stock: "이 둥지의 종목이 아니에요.",
  no_nest: "둥지를 찾지 못했어요.",
  bad_direction: "투표하지 못했어요. 화면을 새로 열어 주세요.",
};
const VOTE_FAIL = "투표하지 못했어요. 잠시 뒤 다시 해 주세요.";

const BLUE = "#1c4fde";
const PINK = "#e22d72";
const PURPLE = "#6a42de";

function signalText(r: StockRow): string {
  return r.enough
    ? `${r.cases}건 중 상승 ${r.up} · 하락 ${r.down} · 무반응 ${r.none}`
    : `${r.cases}건 · 근거 부족`;
}

function toMap(rows: TallyRow[]): Record<string, Tally> {
  const next: Record<string, Tally> = {};
  for (const { stockId, ...t } of rows) next[stockId] = t;
  return next;
}

function isNicknameCode(code: string): code is NicknameCode {
  return code in NICKNAME_TEXT;
}

export function SignalBoard({
  nestId,
  open,
  stocks,
  minCases,
  voters,
  initialTally,
  expanded,
  isDemo,
}: {
  nestId: number;
  open: boolean;
  stocks: StockRow[];
  minCases: number;
  voters: number | null; // 닫힌 둥지에서 투표한 사람 수(nest_people). 없으면 표 수로 대신해요
  initialTally: TallyRow[] | null; // 닫힌 둥지는 서버가 미리 읽어 와요
  expanded: boolean; // 채팅을 내린 상태(05-5): 종목 박스가 커져요
  isDemo: boolean;
}) {
  const [tally, setTally] = useState<Record<string, Tally>>(() =>
    toMap(initialTally ?? []),
  );
  const [load, setLoad] = useState<Load>(initialTally ? "ok" : "loading");
  const [selected, setSelected] = useState<StockRow | null>(null);
  const [room, setRoom] = useState<StockRow | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [sort, setSort] = useState<SortKey>("cap");
  const rowRef = useRef<HTMLButtonElement | null>(null);

  // 표 읽기. 화면을 열기만 해서는 익명 계정을 만들지 않아요(투표할 때 만들어요).
  useEffect(() => {
    let alive = true;
    (async () => {
      const db = getSupabaseBrowser();
      try {
        if (!db) throw new Error("no_config");
        const { data: s } = await db.auth.getSession();
        if (!s.session && open) {
          // 로그인 전이면 이 브라우저에서 낸 표가 없어요.
          if (alive) {
            setTally({});
            setLoad("ok");
          }
          return;
        }
        if (!s.session && initialTally) return; // 서버가 읽은 결과 그대로
        const { data, error } = await db.rpc("vote_tally", {
          p_nest_id: nestId,
        });
        if (!alive) return;
        if (error) throw error;
        setTally(toMap(toTallyRows(data)));
        setLoad("ok");
      } catch {
        if (alive && !initialTally) setLoad("error");
      }
    })();
    return () => {
      alive = false;
    };
  }, [nestId, open, initialTally]);

  function vote(direction: "up" | "down") {
    const db = getSupabaseBrowser();
    if (!db || !selected || pending) return;
    const stockId = selected.stockId;
    startTransition(async () => {
      try {
        const token = await ensureSignedIn(db);
        if (!token) {
          setNotice(FAIL_TEXT.not_signed_in);
          return;
        }
        // 닉네임을 둥지 지킴이 규칙으로 먼저 봐요. 서버 설정이 없거나 실패하면 예전처럼 바로 투표해요.
        let nickname = nicknameForProfile();
        const prof = await prepareProfile({ accessToken: token, nickname });
        if (prof.ok) {
          nickname = prof.nickname;
          saveNickname(nickname);
          window.dispatchEvent(
            new CustomEvent("kiwoot:nickname", { detail: nickname }),
          );
        } else if (isNicknameCode(prof.code)) {
          setNotice(NICKNAME_TEXT[prof.code]);
          return;
        }
        const { data, error } = await db.rpc("cast_vote", {
          p_nest_id: nestId,
          p_stock_id: stockId,
          p_direction: direction,
          p_nickname: nickname,
        });
        const res = data as {
          ok: boolean;
          code?: string;
          mine?: "up" | "down";
          up?: number;
          down?: number;
          held?: number;
        } | null;
        if (error || !res) {
          setNotice(VOTE_FAIL);
          return;
        }
        if (!res.ok) {
          setNotice(FAIL_TEXT[res.code ?? ""] ?? VOTE_FAIL);
          return;
        }
        markJoined(nestId); // 08 조회의 '참여한 둥지만'(이 브라우저에만)
        setNotice(null);
        setTally((prev) => ({
          ...prev,
          [stockId]: {
            mine: res.mine ?? direction,
            up: Number(res.up ?? 0),
            down: Number(res.down ?? 0),
            held: Number(res.held ?? 0),
          },
        }));
      } catch {
        setNotice(VOTE_FAIL);
      }
    });
  }

  // 05-4·05-5: 보유순이면 시연용 보유 종목을 위로(나머지는 시가총액순 그대로).
  // 05-6: 이름에 검색어가 들어간 종목만 남겨요.
  const sorted = open ? sortByHolding(stocks, sort) : stocks;
  const q = query.trim();
  const shown = q
    ? sorted.filter((r) => r.name.toLowerCase().includes(q.toLowerCase()))
    : sorted;
  const showHeld = open && sort !== "cap";
  const anyHeld = showHeld && stocks.some((r) => isDemoHeld(r.name));
  const votesTotal = Object.values(tally).reduce(
    (s, t) => s + t.up + t.down,
    0,
  );
  const footer =
    voters != null
      ? `${voters.toLocaleString("ko-KR")}명 참여`
      : load === "loading"
        ? "표를 세는 중…"
        : load === "error"
          ? "표를 불러오지 못했어요"
          : `${votesTotal.toLocaleString("ko-KR")}표`;

  function closeSheet() {
    setSelected(null);
    rowRef.current?.focus();
  }

  return (
    <>
      <section className="relative flex flex-col gap-[8px] rounded-[26px] bg-white px-[25px] pt-[22px] pb-[14px] tracking-[-0.02em] max-[400px]:px-[16px]">
        <div className="flex flex-col gap-[6px]">
          <div className="flex min-h-[30px] flex-wrap items-center justify-between gap-x-[10px] gap-y-[6px] max-[400px]:gap-x-[6px]">
            <div
              className={`flex h-[30px] items-center gap-[8px] max-[400px]:gap-[6px] ${
                searching || q ? "min-w-0 flex-1" : ""
              }`}
            >
              <h2
                className={`shrink-0 leading-[30px] font-bold text-[#222] max-[400px]:text-[17px] ${
                  open ? "text-[19px]" : "text-[22px]"
                }`}
              >
                관련 종목 <span style={{ color: PURPLE }}>{stocks.length}</span>
              </h2>
              {isDemo && <DemoTag />}
              {stocks.length > 3 &&
                (searching || q ? (
                  <SearchBox
                    value={query}
                    active
                    onBlur={() => {
                      if (!query.trim()) setSearching(false);
                    }}
                    onChange={setQuery}
                    onClear={() => {
                      setQuery("");
                      setSearching(false);
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setSearching(true)}
                    aria-label="관련 종목 검색"
                    className="relative flex size-[26px] shrink-0 items-center justify-center rounded-full bg-[#f4f4f7] after:absolute after:-inset-[9px] after:content-[''] active:bg-[#e9e9ef]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/figma/05/icon-search.svg"
                      alt=""
                      className="size-[14px]"
                    />
                  </button>
                ))}
              {/* 정렬은 검색 아이콘 옆 같은 크기의 필터 아이콘(12/7 석이 요청). 검색창을 펼친 동안은 숨겨요. */}
              {open && !(searching || q) && (
                <SortMenu value={sort} onChange={setSort} />
              )}
            </div>
            {/* 하락 · 무반응 · 상승 머리글은 제목 줄 오른쪽에, 종목 줄의 신호 칸(144px)과 > 자리(24px) 위에 맞춰요(12/7 석이 요청).
                검색창을 펼친 동안은 검색창이 줄 끝까지 쓰도록 숨겨요. */}
            {!(searching || q) && <SignalLegend />}
          </div>
          {showHeld && (
            <span className="text-[12px] leading-[16px] text-[#999]">
              {anyHeld
                ? "보유 표시는 시연용이에요 · 실제 계좌가 아니에요"
                : "시연용 보유 종목이 이 둥지에 없어요"}
            </span>
          )}
          {q && (
            <span className="text-[12px] leading-[14px] font-medium text-[#999]">
              &quot;{q}&quot; 검색 결과 {shown.length}종목
            </span>
          )}
        </div>

        {stocks.length === 0 ? (
          <p className="py-4 text-[14px] text-[#999]">
            보여 줄 종목 건수가 없어요.
          </p>
        ) : shown.length === 0 ? (
          <p className="py-4 text-[14px] text-[#999]">
            이름에 &quot;{q}&quot;가 들어간 종목이 없어요.
          </p>
        ) : (
          <ul
            className={`flex flex-col overflow-y-auto overscroll-contain ${
              expanded || q ? "" : "max-h-[212px]"
            }`}
          >
            {shown.map((r, i) => {
              const held = showHeld && isDemoHeld(r.name);
              return (
                <li
                  key={r.stockId}
                  className={i > 0 ? "border-t border-[#e9e9ef]" : ""}
                >
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    aria-label={`${r.name}${held ? " · 보유(시연용)" : ""} · ${signalText(r)}`}
                    onClick={(e) => {
                      rowRef.current = e.currentTarget;
                      setNotice(null);
                      setSelected(r);
                    }}
                    className={`flex w-full items-center gap-[8px] text-left active:bg-zinc-50 ${
                      i === 0 ? "pt-[4px] pb-[14px]" : "py-[14px]"
                    }`}
                  >
                    {/* 12/7 석이 요청: 로고 · 이름은 두 그래프의 가운데 높이에, 오른쪽 끝에 > */}
                    <span className="flex min-w-0 flex-1 items-center gap-[8px]">
                      <StockMark
                        stockId={r.stockId}
                        name={r.name}
                        domestic={r.domestic}
                      />
                      <span className="flex min-w-0 flex-col items-start gap-px">
                        {/* 폭 420px 아래 폰에서는 이름 글씨를 16px로(12/7 석이 요청) */}
                        <span className="max-w-full truncate text-[18px] leading-[22px] font-medium text-[#222] max-[420px]:text-[16px]">
                          {r.name}
                        </span>
                        {held && (
                          <span className="rounded-[6px] bg-[#f0ebfc] px-[6px] py-[2px] text-[12px] leading-[1.2] font-medium text-[#6a42de]">
                            보유
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-[8px]">
                      <span className="flex h-[20px] items-center gap-[8px]">
                        <RowLabel>과거 시그널</RowLabel>
                        <SignalCell row={r} />
                      </span>
                      <VoteResultLine
                        tally={tally[r.stockId]}
                        load={load}
                        open={open}
                      />
                    </span>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/figma/05/icon-chevron-16.svg"
                      alt=""
                      className="size-[16px] shrink-0"
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {!open && (
          <span className="text-[14px] leading-[19px] text-[#666]">
            투표 마감 · {footer}
          </span>
        )}
      </section>

      {selected && (
        <StockSheet
          nestId={nestId}
          row={selected}
          open={open}
          isDemo={isDemo}
          minCases={minCases}
          tally={tally[selected.stockId]}
          load={load}
          pending={pending}
          notice={notice}
          onVote={vote}
          onClose={closeSheet}
          onOpenRoom={() => {
            setRoom(selected);
            setSelected(null);
          }}
        />
      )}
      {room && (
        <StockRoom
          row={room}
          onClosed={() => {
            setRoom(null);
            rowRef.current?.focus();
          }}
        />
      )}
    </>
  );
}

// 05-4 정렬 메뉴(피그마 922:13327). 보유순은 시연용 보유 종목을 위로 올려요.
function SortMenu({
  value,
  onChange,
}: {
  value: SortKey;
  onChange: (k: SortKey) => void;
}) {
  const [show, setShow] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const chipRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!show) return;
    const onDown = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setShow(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShow(false);
        chipRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [show]);

  return (
    <div ref={boxRef} className="relative shrink-0">
      <button
        ref={chipRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={show}
        onClick={() => setShow((v) => !v)}
        aria-label={`정렬 · ${SORT_LABEL[value]}`}
        className={`relative flex size-[26px] items-center justify-center rounded-full after:absolute after:-inset-[9px] after:content-[''] ${
          show
            ? "bg-[#f4f1ff] text-[#6a42de]"
            : "bg-[#f4f4f7] text-[#666] active:bg-[#e9e9ef]"
        }`}
      >
        <svg
          aria-hidden
          viewBox="0 0 16 16"
          className="size-[14px]"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        >
          <path d="M2.5 4h11M4.5 8h7M6.5 12h3" />
        </svg>
      </button>
      {show && (
        <div
          role="menu"
          aria-label="정렬"
          className="absolute top-[calc(100%+8px)] left-0 z-20 flex w-[132px] flex-col gap-[2px] rounded-[14px] border border-[#e5e3f5] bg-white p-[6px] shadow-[0px_6px_20px_0px_rgba(51,38,102,0.14)]"
        >
          {SORT_KEYS.map((k) => {
            const on = k === value;
            return (
              <button
                key={k}
                type="button"
                role="menuitemradio"
                aria-checked={on}
                onClick={() => {
                  onChange(k);
                  setShow(false);
                  chipRef.current?.focus();
                }}
                className={`flex items-center justify-between rounded-[10px] px-[12px] py-[8px] text-left text-[14px] leading-[1.2] ${
                  on
                    ? "bg-[#f4f1ff] font-bold text-[#6a42de]"
                    : "font-medium text-[#222]"
                }`}
              >
                {SORT_LABEL[k]}
                {on && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src="/figma/05/icon-check-14.svg"
                    alt=""
                    className="size-[14px]"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// 시트 안에서 Tab이 밖으로 나가지 않게 해요.
function useFocusTrap(
  boxRef: RefObject<HTMLElement | null>,
  first: RefObject<HTMLElement | null>,
  onEscape: () => void,
) {
  useEffect(() => {
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onEscape();
        return;
      }
      if (e.key !== "Tab" || !boxRef.current) return;
      const items = boxRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input, [tabindex]:not([tabindex="-1"])',
      );
      if (!items.length) return;
      const a = items[0];
      const z = items[items.length - 1];
      if (e.shiftKey && document.activeElement === a) {
        e.preventDefault();
        z.focus();
      } else if (!e.shiftKey && document.activeElement === z) {
        e.preventDefault();
        a.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [boxRef, first, onEscape]);
}

// 05-1 · 05-2 종목 시트(피그마 685:9228 · 685:9332)
function StockSheet({
  nestId,
  row,
  open,
  isDemo,
  minCases,
  tally,
  load,
  pending,
  notice,
  onVote,
  onClose,
  onOpenRoom,
}: {
  nestId: number;
  row: StockRow;
  open: boolean;
  isDemo: boolean;
  minCases: number;
  tally: Tally | undefined;
  load: Load;
  pending: boolean;
  notice: string | null;
  onVote: (d: "up" | "down") => void;
  onClose: () => void;
  onOpenRoom: () => void;
}) {
  const titleId = useId();
  const boxRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useFocusTrap(boxRef, closeRef, onClose);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40"
      onClick={onClose}
    >
      <div
        ref={boxRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[calc(100dvh-env(safe-area-inset-top)-40px)] w-full max-w-[440px] flex-col overflow-y-auto overscroll-contain rounded-t-[28px] bg-white pb-[calc(env(safe-area-inset-bottom)+12px)] tracking-[-0.02em] shadow-[0_-4px_20px_rgba(0,0,0,0.12)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-[16px] shrink-0 items-center justify-center">
          <i className="h-[4px] w-[36px] rounded-[2px] bg-[#e2e2e2]" />
        </div>
        <div className="flex flex-col gap-[14px] px-[19px] pt-[4px] max-[400px]:px-[16px]">
          <div className="flex items-center justify-between gap-[8px]">
            <div className="flex min-w-0 items-center gap-[8px]">
              <StockMark
                stockId={row.stockId}
                name={row.name}
                domestic={row.domestic}
                size={44}
              />
              <h3
                id={titleId}
                className="truncate text-[22px] leading-[1.2] font-bold text-[#222]"
              >
                {row.name}
              </h3>
              {/* 섹터는 키무새 게시물의 섹터 알약과 같은 모양(그림 + 이름, 12/7 석이 요청) */}
              {row.sector && (
                <span className="flex shrink-0 items-center gap-[4px] rounded-[14px] bg-[#f0ebfc] px-[10px] py-[5px] text-[14px] leading-[19px] font-medium text-[#6a42de]">
                  {sectorIcon(row.sector) && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={sectorIcon(row.sector)!}
                      alt=""
                      width={18}
                      height={18}
                      className="size-[18px] shrink-0"
                    />
                  )}
                  {row.sector}
                </span>
              )}
            </div>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="relative size-[24px] shrink-0 after:absolute after:-inset-[10px] after:content-['']"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/figma/05/icon-close.svg"
                alt=""
                className="size-[24px]"
              />
            </button>
          </div>

          <PastSignal row={row} minCases={minCases} isDemo={isDemo} />

          <VoteBox
            name={row.name}
            open={open}
            tally={tally}
            load={load}
            pending={pending}
            notice={notice}
            onVote={onVote}
          />

          {/* 05-3: 영웅문S#에 원래 있는 종목방 자리 표시로 가요. */}
          <StockRoomCard nestId={nestId} row={row} onOpen={onOpenRoom} />

          {/* 한계 안내: 준법 검토 전 문구예요. 화면에는 표시하지 않고 문서(docs/decisions.md)에 적어 둬요(12/7 석이가 정함). */}
          <p className="text-[14px] leading-[1.45] text-[#666]">
            키무새는 방향을 정해 주지 않아요. 과거 사례는 앞으로의 주가를
            보장하지 않고, 투자 판단과 책임은 본인에게 있어요.
          </p>
        </div>
      </div>
    </div>
  );
}

// 종목 시트의 종목방 칸(12/7 석이 요청, DB 변경 24번 stock_room_brief()):
// 이름 · 마지막 거래일 종가와 전 거래일 대비 %(키움 일봉, SQL이 계산), 이 둥지 채팅에서 종목 이름을 말한 사람 수,
// 그 가운데 가장 최근 채팅 한 줄(가린 뒤 글). 둥지 채팅이 오가면(ChatSheet의 'kiwoot:chat' 신호) 다시 읽어요.
type RoomBrief = {
  tradeDate: string | null;
  close: number | null;
  changePct: number | null;
  people: number;
  last: {
    nickname: string | null;
    body: string;
    at: string;
    edited: boolean;
  } | null;
};

function StockRoomCard({
  nestId,
  row,
  onOpen,
}: {
  nestId: number;
  row: StockRow;
  onOpen: () => void;
}) {
  const [brief, setBrief] = useState<RoomBrief | null>(null);
  useEffect(() => {
    const db = getSupabaseBrowser();
    if (!db) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const read = async () => {
      try {
        const { data, error } = await db.rpc("stock_room_brief", {
          p_nest_id: nestId,
          p_stock_id: row.stockId,
        });
        if (cancelled || error) return;
        const r = (Array.isArray(data) ? data[0] : data) as {
          trade_date: string | null;
          close: number | string | null;
          change_pct: number | string | null;
          people: number | string | null;
          last_body: string | null;
          last_nickname: string | null;
          last_at: string | null;
          last_edited_at: string | null;
        } | null;
        if (!r) return;
        const num = (v: number | string | null) =>
          v === null || v === undefined || v === "" ? null : Number(v);
        setBrief({
          tradeDate: r.trade_date,
          close: num(r.close),
          changePct: num(r.change_pct),
          people: num(r.people) ?? 0,
          last:
            r.last_body && r.last_at
              ? {
                  nickname: r.last_nickname,
                  body: r.last_body,
                  at: r.last_at,
                  edited: Boolean(r.last_edited_at),
                }
              : null,
        });
      } catch {
        // 못 읽으면 이름만 보여요.
      }
    };
    void read();
    // 채팅이 몰려도 1초에 한 번만 다시 읽어요.
    const onChat = (e: Event) => {
      if ((e as CustomEvent<{ nestId: number }>).detail?.nestId !== nestId)
        return;
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        void read();
      }, 1000);
    };
    window.addEventListener("kiwoot:chat", onChat);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      window.removeEventListener("kiwoot:chat", onChat);
    };
  }, [nestId, row.stockId]);

  const pct = brief?.changePct ?? null;
  // % 알약(12/7 석이가 준 예시): 오르면 분홍, 내리면 파랑, 0이면 회색. 바탕은 같은 색을 옅게.
  const pctTone =
    pct === null || pct === 0
      ? { fg: "#666", bg: "#f2f2f4" }
      : pct > 0
        ? { fg: PINK, bg: "#fdedf3" }
        : { fg: BLUE, bg: "#ebf1fe" };
  const day = brief?.tradeDate
    ? `${Number(brief.tradeDate.slice(5, 7))}/${Number(brief.tradeDate.slice(8, 10))} 종가`
    : "";
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${row.name} 종목방${day ? ` · ${day}` : ""}`}
      className="flex flex-col gap-[12px] rounded-[16px] border border-[#e2e2e2] p-[16px] text-left active:bg-zinc-50"
    >
      <span className="flex w-full items-center gap-[12px]">
        <StockMark
          stockId={row.stockId}
          name={row.name}
          domestic={row.domestic}
          size={44}
        />
        <span className="flex min-w-0 flex-1 flex-col gap-[4px]">
          <span className="truncate text-[18px] leading-[24px] font-semibold tracking-[-0.3px] text-[#222]">
            {row.name}
          </span>
          {brief && (
            <span className="text-[15px] leading-[20px] text-[#999]">
              {brief.people.toLocaleString("ko-KR")}명 참여중
            </span>
          )}
        </span>
        {brief?.close !== null && brief?.close !== undefined && (
          <span className="flex shrink-0 flex-col items-end gap-[4px]">
            <span
              className="min-w-[96px] rounded-[6px] px-[12px] text-right text-[16px] leading-[24px] font-medium tabular-nums"
              style={{ color: pctTone.fg, backgroundColor: pctTone.bg }}
            >
              {pct === null ? "-" : `${pct > 0 ? "+" : ""}${pct.toFixed(2)}%`}
            </span>
            <span className="text-[15px] leading-[20px] text-[#666] tabular-nums">
              {brief.close.toLocaleString("ko-KR", {
                maximumFractionDigits: 0,
              })}
              원
            </span>
          </span>
        )}
      </span>
      {brief && (
        <span className="flex w-full items-center gap-[12px] rounded-[16px] bg-[#f8f9fb] px-[16px] py-[14px]">
          {brief.last ? (
            <>
              <span className="w-[72px] shrink-0 truncate text-[14px] leading-[20px] text-[#999]">
                {brief.last.nickname}
              </span>
              <span className="min-w-0 flex-1 truncate text-[15px] leading-[20px] text-[#222]">
                {brief.last.body}
              </span>
            </>
          ) : (
            <span className="text-[14px] leading-[20px] text-[#999]">
              아직 이 종목 이야기가 없어요
            </span>
          )}
        </span>
      )}
    </button>
  );
}

// 과거 신호(피그마 685:9241): 하락 · 무반응 · 상승 칸, 사례 하나에 점 하나.
// 'N번'은 목록 줄의 'N건'과 같은 수예요(기준일 하나에 한 번, 상승·하락·무반응만 셈).
function PastSignal({
  row,
  minCases,
  isDemo,
}: {
  row: StockRow;
  minCases: number;
  isDemo: boolean;
}) {
  const cols = [
    { kind: "down", label: "하락", n: row.down, color: BLUE, dot: BLUE },
    {
      kind: "none",
      label: "무반응",
      n: row.none,
      color: "#666",
      dot: "#d0d0d8",
    },
    { kind: "up", label: "상승", n: row.up, color: PINK, dot: PINK },
  ] as const;
  return (
    <div
      aria-label={`과거 신호 · ${signalText(row)}`}
      className="flex flex-col gap-[12px] rounded-[16px] bg-[#fafafc] p-[16px]"
    >
      <div className="flex flex-col gap-[4px]">
        <div className="flex flex-wrap items-center justify-between gap-x-[8px] gap-y-[4px]">
          <span className="flex items-center gap-[6px] text-[18px] leading-[1.2] font-medium text-[#222]">
            과거 신호
            {isDemo && <DemoTag />}
          </span>
          <span className="text-[14px] leading-[1.2] text-[#666]">
            {similarLabel(row.level)}{" "}
            <b className="font-bold text-[#222]">{row.cases}번</b>
          </span>
        </div>
      </div>
      {row.enough ? (
        <div className="flex items-start justify-between">
          {cols.map((c, i) => {
            const { dots, more } = signalDots(c.n);
            const align =
              i === 0 ? "items-start" : i === 1 ? "items-center" : "items-end";
            return (
              <div key={c.kind} className={`flex flex-col gap-[6px] ${align}`}>
                <span className="flex h-[14px] items-center gap-[5px]">
                  {Array.from({ length: dots }, (_, k) => (
                    <i
                      key={k}
                      className="size-[14px] rounded-full"
                      style={{ background: c.dot }}
                    />
                  ))}
                  {more && (
                    <span className="text-[12px] leading-[14px] font-bold text-[#999]">
                      +
                    </span>
                  )}
                </span>
                <span
                  className="text-[16px] leading-[21px] font-bold"
                  style={{ color: c.n > 0 ? c.color : "#999" }}
                >
                  {c.label} {c.n}번
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-[14px] leading-[19px] text-[#666]">
          근거 부족 · 사례가 {row.cases}건이라 {minCases}건이 안 돼요.
        </p>
      )}
    </div>
  );
}

// 투표(피그마 685:9272 투표 전 · 685:9376 투표한 뒤). 닫힌 둥지는 모두의 결과.
function VoteBox({
  name,
  open,
  tally,
  load,
  pending,
  notice,
  onVote,
}: {
  name: string;
  open: boolean;
  tally: Tally | undefined;
  load: Load;
  pending: boolean;
  notice: string | null;
  onVote: (d: "up" | "down") => void;
}) {
  const mine = tally?.mine ?? null;
  const showResult = !open || Boolean(mine);
  const total = tally ? tally.up + tally.down : 0;
  const pct = tally ? votePercent(tally.up, tally.down) : null;
  const known = load === "ok" || Boolean(tally);

  const title = !open
    ? "투표 결과"
    : mine
      ? `${DIRECTION_TEXT[mine]}에 투표했어요`
      : `${name}, 오를까요? 내릴까요?`;

  return (
    <div className="flex flex-col gap-[12px] rounded-[16px] border border-[#e2e2e2] bg-white p-[16px]">
      <div className="flex items-center justify-between gap-[8px] whitespace-nowrap">
        <span className="truncate text-[18px] leading-[21px] font-medium text-[#222]">
          {title}
        </span>
        {showResult && known && (
          // 한 종목에 한 사람 한 표라 오른다 + 내린다가 참여한 사람 수예요.
          <span className="shrink-0 text-[14px] leading-[17px] text-[#666]">
            {total.toLocaleString("ko-KR")}명 참여
          </span>
        )}
      </div>

      {showResult ? (
        pct ? (
          <div className="flex min-h-[48px] flex-col justify-center gap-[6px]">
            <div className="flex gap-[2px]">
              {pct.down > 0 && (
                <i
                  className="h-[14px] rounded-[7px]"
                  style={{ background: BLUE, flexGrow: pct.down, flexBasis: 0 }}
                />
              )}
              {pct.up > 0 && (
                <i
                  className="h-[14px] rounded-[7px]"
                  style={{ background: PINK, flexGrow: pct.up, flexBasis: 0 }}
                />
              )}
            </div>
            <div className="flex justify-between text-[16px] leading-[19px] font-bold">
              <span style={{ color: BLUE }}>
                {mine === "down" && "✓ "}내린다 {pct.down}%
              </span>
              <span style={{ color: PINK }}>
                {mine === "up" && "✓ "}오른다 {pct.up}%
              </span>
            </div>
          </div>
        ) : (
          <p className="flex min-h-[48px] items-center text-[14px] text-[#999]">
            {!known
              ? load === "loading"
                ? "투표 결과를 불러오는 중이에요…"
                : "투표 결과를 불러오지 못했어요."
              : tally && tally.held > 0
                ? "아직 결과에 센 표가 없어요."
                : "투표한 사람이 없어요."}
          </p>
        )
      ) : (
        <div className="flex gap-[8px]">
          {(["down", "up"] as const).map((d) => (
            <button
              key={d}
              type="button"
              disabled={pending || load === "loading"}
              onClick={() => onVote(d)}
              className="flex h-[56px] flex-1 items-center justify-center gap-[6px] rounded-[12px] px-[16px] text-[18px] font-medium disabled:opacity-50"
              style={
                d === "down"
                  ? { background: "#eef3ff", color: BLUE }
                  : { background: "#ffeeee", color: PINK }
              }
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/figma/05/icon-vote-${d}.svg`}
                alt=""
                className="size-[16px]"
              />
              {DIRECTION_TEXT[d]}
            </button>
          ))}
        </div>
      )}

      <p className="text-[14px] leading-[17px] text-[#666]">
        {!open
          ? "투표가 끝났어요. 참여자 의견이고 키무새의 판단이 아니에요"
          : mine
            ? "참여자 의견이고 키무새의 판단이 아니에요"
            : load === "loading"
              ? "내 투표를 확인하는 중이에요…"
              : "투표하면 참여자 비율이 보여요"}
      </p>
      {tally && tally.held > 0 && (
        <p className="text-[12px] leading-[16px] text-[#999]">
          확인 중인 표 {tally.held.toLocaleString("ko-KR")}표 · 운영자가 확인한
          뒤 결과에 들어가요
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-[8px] bg-[#f5f5f5] px-[12px] py-[8px] text-[13px] text-[#444]"
        >
          {notice}
        </p>
      )}
    </div>
  );
}

// 05-3 기존 종목방 자리 표시(피그마 305:3220). 영웅문S#에 원래 있는 화면이라 모양만 두고 누를 곳이 없어요.
// 참여 인원(피그마 129)은 가상 수치라 회색 자리로, 위쪽 알약 줄도 회색 자리로 둬요.
// 열면 방문 기록을 한 칸 쌓아 휴대폰의 뒤로가기로도 둥지에 돌아와요.
const ROOM_BARS = [
  96, 150, 70, 188, 120, 84, 210, 132, 60, 174, 110, 146, 92, 200, 128, 76,
];

function StockRoom({ row, onClosed }: { row: StockRow; onClosed: () => void }) {
  const backRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [pushed, setPushed] = useState(false);

  useEffect(() => {
    window.history.pushState(null, "", window.location.href);
    const onPop = () => onClosed();
    window.addEventListener("popstate", onPop);
    const t = setTimeout(() => setPushed(true), 0);
    return () => {
      clearTimeout(t);
      window.removeEventListener("popstate", onPop);
    };
  }, [onClosed]);

  const back = () => (pushed ? window.history.back() : onClosed());
  useFocusTrap(boxRef, backRef, back);

  return (
    <div
      ref={boxRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[70] mx-auto flex w-full max-w-[440px] flex-col bg-white pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] tracking-[-0.02em]"
    >
      <header className="flex h-[56px] shrink-0 items-center gap-[8px] px-[16px]">
        <button
          ref={backRef}
          type="button"
          onClick={back}
          aria-label="둥지로 돌아가기"
          className="relative size-[30px] shrink-0 after:absolute after:-inset-[7px] after:content-['']"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/figma/04/icon-back.svg" alt="" className="size-[30px]" />
        </button>
        <h2
          id={titleId}
          className="min-w-0 flex-1 truncate text-[18px] leading-[24px] font-medium text-[#222]"
        >
          {row.name} 종목방
        </h2>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/figma/04/icon-more.svg"
          alt=""
          className="size-[30px] shrink-0"
        />
      </header>

      <div
        aria-hidden
        className="flex h-[48px] shrink-0 items-center gap-[18px] px-[20px] text-[18px] leading-[1.2]"
      >
        <span className="font-bold text-[#222]">채팅</span>
        <span className="text-[#bbb]">토론</span>
        <span className="text-[#bbb]">트레이더</span>
        <span className="text-[#bbb]">팔로우</span>
      </div>

      <div
        aria-hidden
        className="flex h-[44px] shrink-0 items-center gap-[8px] px-[20px]"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/figma/05/room-search-28.svg"
          alt=""
          className="size-[28px]"
        />
        <span className="min-w-0 flex-1 truncate text-[16px] leading-[1.2] font-medium text-[#1c4fde]">
          {row.name}
        </span>
        <span className="flex shrink-0 rounded-[14px] bg-[#f5f5f5] p-[3px] text-[12px] leading-[1.2]">
          <span className="px-[10px] py-[4px] text-[#666]">국내</span>
          <span className="rounded-[11px] bg-white px-[10px] py-[4px] font-medium text-[#222]">
            종목
          </span>
        </span>
      </div>
      <i aria-hidden className="h-[8px] shrink-0 bg-[#f3f4f8]" />

      <div
        aria-hidden
        className="flex h-[40px] shrink-0 items-center justify-between px-[20px]"
      >
        <span className="flex items-center gap-[4px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/figma/05/room-people-16.svg"
            alt=""
            className="size-[16px]"
          />
          <i className="h-[10px] w-[28px] rounded-[5px] bg-[#e3e3e9]" />
        </span>
        <i className="h-[24px] w-[120px] rounded-[12px] bg-[#ededf1]" />
      </div>

      <div className="flex h-[34px] shrink-0 items-center gap-[6px] bg-[#f3f4f8] px-[16px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/figma/05/room-warning-14.svg"
          alt=""
          className="size-[14px] shrink-0"
        />
        <span className="min-w-0 flex-1 truncate text-[12px] leading-[1.2] text-[#666]">
          투자 권유, 리딩 · 허위정보 제공, 개인정보 공유 모두 금지
        </span>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/figma/05/room-close-14.svg"
          alt=""
          className="size-[14px] shrink-0"
        />
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden">
        <ul aria-hidden className="flex flex-col py-[6px]">
          {ROOM_BARS.map((w, i) => (
            <li
              key={i}
              className="flex h-[36px] items-center gap-[10px] px-[16px]"
            >
              <i className="size-[28px] shrink-0 rounded-full bg-[#ECECF0]" />
              <span className="flex w-[76px] shrink-0">
                <i className="h-[10px] w-[52px] rounded-[5px] bg-[#e3e3e9]" />
              </span>
              <span className="flex min-w-0 flex-1">
                <i
                  className="h-[12px] max-w-full rounded-[6px] bg-[#ededf1]"
                  style={{ width: w }}
                />
              </span>
              <i className="h-[8px] w-[24px] shrink-0 rounded-[4px] bg-[#f0f0f4]" />
            </li>
          ))}
        </ul>
        <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-[15px] bg-[rgba(34,34,34,0.78)] px-[14px] py-[6px] text-[12px] leading-[1.2] font-medium whitespace-nowrap text-white">
          기존 종목방 화면 · 자리 표시
        </span>
      </div>

      <div
        aria-hidden
        className="flex h-[56px] shrink-0 items-center gap-[8px] border-t border-[#eeeef2] px-[12px]"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/figma/05/room-plus-24.svg" alt="" className="size-[24px]" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/figma/05/room-me-28.svg" alt="" className="size-[28px]" />
        <span className="min-w-0 flex-1 rounded-[18px] bg-[#f5f5f5] px-[14px] py-[8px] text-[14px] leading-[1.2] text-[#bbb]">
          메시지 입력
        </span>
        <span className="flex size-[34px] shrink-0 items-center justify-center rounded-[8px] bg-[#f7f7f7] text-[18px] text-[#666]">
          #
        </span>
      </div>
    </div>
  );
}

// 07 닫힌 둥지 종목 줄의 둘째 줄(피그마 421:4318): 투표 결과 내린다 % · 막대 · 오른다 %
// 종목 줄 둘째 줄 '투표 결과'. 막대는 위 신호 막대와 같은 80px 자리에 맞춰요.
// 열린 둥지는 내가 투표한 종목만 비율이 와요(`vote_tally`). 아직이면 빈 막대와 안내.
function VoteResultLine({
  tally,
  load,
  open,
}: {
  tally: Tally | undefined;
  load: Load;
  open: boolean;
}) {
  const pct = tally ? votePercent(tally.up, tally.down) : null;
  const hint =
    load === "loading"
      ? "불러오는 중"
      : load === "error"
        ? "불러오지 못했어요"
        : open
          ? "투표하면 보여요"
          : "표 없음";
  return (
    <span className="flex h-[16px] items-center gap-[8px]">
      {/* 12/7 석이: 닫힌 둥지도 같은 제목으로 통일 */}
      <RowLabel>투표 진행 중</RowLabel>
      {pct ? (
        <span className="flex h-[16px] w-[144px] shrink-0 items-center gap-[4px]">
          <span
            className="flex w-[28px] justify-end text-[11px] leading-[16px] font-bold whitespace-nowrap"
            style={{ color: BLUE }}
          >
            {pct.down}%
          </span>
          <VoteMiniBar downPct={pct.down} />
          <span
            className="flex w-[28px] justify-start text-[11px] leading-[16px] font-bold whitespace-nowrap"
            style={{ color: PINK }}
          >
            {pct.up}%
          </span>
        </span>
      ) : (
        // 아직 비율이 없으면 회색 빈 막대 안에 까닭을 적어요.
        <span className="flex h-[16px] w-[144px] shrink-0 items-center justify-center rounded-[8px] bg-[#f1f1f5] text-[11px] leading-[16px] text-[#999]">
          {hint}
        </span>
      )}
    </span>
  );
}

function VoteMiniBar({ downPct }: { downPct: number }) {
  const w = voteBar(downPct, 80);
  return (
    <span className="flex h-[8px] w-[80px] justify-between">
      {w.down > 0 && (
        <i
          className="h-[8px] rounded-[4px]"
          style={{ width: w.down, background: BLUE }}
        />
      )}
      {w.up > 0 && (
        <i
          className="h-[8px] rounded-[4px]"
          style={{ width: w.up, background: PINK }}
        />
      )}
    </span>
  );
}

// 05-6 관련 종목 검색창(피그마 922:13422). 제목 옆 검색 아이콘을 누르면 그 자리에서 정렬 메뉴 왼쪽까지 펼쳐지고(12/7), 지우기를 누르거나 비운 채 벗어나면 닫혀요.
function SearchBox({
  value,
  active,
  onBlur,
  onChange,
  onClear,
}: {
  value: string;
  active: boolean;
  onBlur: () => void;
  onChange: (v: string) => void;
  onClear: () => void;
}) {
  return (
    <label
      className={`flex h-[30px] min-w-0 flex-1 items-center gap-[6px] rounded-[15px] bg-[#f7f7fa] px-[10px] ${
        active
          ? "border-[1.5px] border-[#6a42de] bg-white"
          : "border border-transparent"
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/figma/05/icon-search.svg"
        alt=""
        className="size-[14px] shrink-0"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        autoFocus
        placeholder="종목 검색"
        aria-label="관련 종목 검색"
        enterKeyHint="search"
        className="min-w-0 flex-1 bg-transparent text-[13px] font-medium text-[#222] outline-none placeholder:font-normal placeholder:text-[#aaa] [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onClear}
          aria-label="검색 지우기"
          className="relative size-[16px] shrink-0 after:absolute after:-inset-[12px] after:content-['']"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/figma/05/icon-clear.svg" alt="" className="size-[16px]" />
        </button>
      )}
    </label>
  );
}

function DemoTag() {
  return (
    <span className="shrink-0 rounded-[8px] bg-[#eeeef2] px-[6px] py-px text-[14px] leading-[17px] text-[#666]">
      시연용
    </span>
  );
}

// 종목 로고 자리(피그마: 로고 그림이 없으면 첫 글자) + 국기 배지. 28(목록) · 38(종목방) · 44(시트 머리)
const MARK = {
  28: { circle: 27, font: 12, flag: { left: 16, top: 19, w: 12, h: 9 } },
  38: { circle: 36, font: 15, flag: { left: 23, top: 27, w: 15, h: 11 } },
  44: {
    circle: 41.7,
    font: 17,
    flag: { left: 26.6, top: 31.3, w: 17.4, h: 12.7 },
  },
} as const;

function StockMark({
  stockId,
  name,
  domestic,
  size = 28,
}: {
  stockId: string;
  name: string;
  domestic: boolean;
  size?: 28 | 38 | 44;
}) {
  const m = MARK[size];
  const logo = stockLogo(stockId);
  return (
    <span className="relative shrink-0" style={{ width: size, height: size }}>
      <span
        className="flex items-center justify-center rounded-full border-[0.5px] border-[#e2e2e2] bg-[#eef0f4] font-bold text-[#6b6f7b]"
        style={{ width: m.circle, height: m.circle, fontSize: m.font }}
      >
        {logo ? (
          // 석이가 준 종목 로고(lib/stock-logos.ts). 없으면 첫 글자.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logo}
            alt=""
            className="size-full rounded-full object-cover"
          />
        ) : (
          Array.from(name)[0]
        )}
      </span>
      {domestic && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src="/figma/04/flag-kr-badge.svg"
          alt=""
          className="absolute rounded-[2px]"
          style={{
            left: m.flag.left,
            top: m.flag.top,
            width: m.flag.w,
            height: m.flag.h,
          }}
        />
      )}
    </span>
  );
}

// 하락 수 · 막대 · 상승 수(피그마 05). 근거가 모자라면 막대 대신 '근거 부족'.
// 그래프 바로 왼쪽의 작은 제목(과거 시그널 · 투표 진행 중 · 투표 결과)
function RowLabel({ children }: { children: string }) {
  return (
    <span className="shrink-0 text-[11px] leading-[16px] font-medium whitespace-nowrap text-[#999]">
      {children}
    </span>
  );
}

// 하락 · 무반응 · 상승 머리글(12/7 석이 요청으로 다시 그림): 글자 왼쪽에 작은 아이콘(▼ · – · ▲)을 두고,
// 글자는 종목 줄 숫자(16px 굵게)보다 한 단계 가벼운 12px 반굵게로 맞춰요.
// 세 머리글은 8px 간격으로 붙여서 신호 칸(144px) 가운데에 모아요(12/7 석이 요청으로 칸 맞춤 대신 좁힘).
function SignalLegend() {
  const item = (label: string, color: string, icon: "down" | "none" | "up") => (
    <span className="flex">
      <span
        className="inline-flex items-center gap-[3px] text-[12px] leading-[16px] font-semibold tracking-[-0.2px]"
        style={{ color }}
      >
        <svg aria-hidden viewBox="0 0 8 8" className="size-[8px] shrink-0">
          {icon === "none" ? (
            <rect
              x="0.5"
              y="3"
              width="7"
              height="2"
              rx="1"
              fill="currentColor"
            />
          ) : (
            <path
              d={icon === "up" ? "M4 1 7.2 6.6H.8Z" : "M4 7 .8 1.4h6.4Z"}
              fill="currentColor"
              stroke="currentColor"
              strokeWidth="0.8"
              strokeLinejoin="round"
            />
          )}
        </svg>
        {label}
      </span>
    </span>
  );
  return (
    <span
      aria-hidden
      className="mr-[24px] ml-auto flex w-[144px] shrink-0 justify-center gap-x-[8px] whitespace-nowrap"
    >
      {item("하락", BLUE, "down")}
      {item("무반응", "#8a8a8a", "none")}
      {item("상승", PINK, "up")}
    </span>
  );
}

function SignalCell({ row }: { row: StockRow }) {
  if (!row.enough)
    return (
      <span className="flex w-[144px] shrink-0 justify-center text-[12px] leading-[19px] text-[#999]">
        근거 부족 · {row.cases}건
      </span>
    );
  const parts = signalBar(row.down, row.none, row.up);
  return (
    <span className="flex w-[144px] shrink-0 items-center gap-[4px]">
      <span
        className="w-[28px] text-center text-[16px] leading-[19px] font-bold"
        style={{ color: row.down > 0 ? BLUE : "#999" }}
      >
        {row.down}
      </span>
      <span className="flex h-[8px] w-[80px] justify-between">
        {parts.map((p) => (
          <i
            key={p.kind}
            className="h-[8px] rounded-[4px]"
            style={{
              width: p.width,
              background:
                p.kind === "down" ? BLUE : p.kind === "up" ? PINK : "#e2e2e2",
            }}
          />
        ))}
      </span>
      <span
        className="w-[28px] text-center text-[16px] leading-[19px] font-bold"
        style={{ color: row.up > 0 ? PINK : "#999" }}
      >
        {row.up}
      </span>
    </span>
  );
}
