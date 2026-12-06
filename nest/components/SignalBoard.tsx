"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { defaultNickname, savedNickname, saveNickname } from "@/lib/nickname";
import { signalBar } from "@/lib/room";
import { ensureSignedIn, getSupabaseBrowser } from "@/lib/supabase-browser";

// 05 '관련 종목' 카드(피그마 05 종목 카드) + 05-1 종목 시트 + 05-2 투표(간단판)
// - 과거 반응 건수(신호)와 투표는 따로예요. 투표는 신호 계산에 쓰이지 않아요.
// - 막대는 왼쪽부터 하락 · 무반응 · 상승. 하락과 상승 건수를 양 끝에 늘 함께 보여 줘요.
// - 오른다·내린다를 같은 모양으로 나란히 둬요. 한쪽만 강조하지 않아요.
// - 열린 둥지에서는 내가 투표한 종목의 결과만 보여요(DB 함수 vote_tally가 정해요).

export type StockRow = {
  stockId: string;
  name: string;
  domestic: boolean;
  cases: number;
  up: number;
  down: number;
  none: number;
  enough: boolean; // 사례 5건 이상(아니면 '근거 부족')
};

// held: 이상 투표 확인 중이라 결과에 세지 않은 표(운영자가 확인해요)
type Tally = {
  mine: "up" | "down" | null;
  up: number;
  down: number;
  held: number;
};

const DIRECTION_TEXT = { up: "오른다", down: "내린다" } as const;

const FAIL_TEXT: Record<string, string> = {
  not_signed_in: "로그인이 풀렸어요. 화면을 새로 열어 주세요.",
  closed: "닫힌 둥지예요. 투표는 끝났어요.",
  no_stock: "이 둥지의 종목이 아니에요.",
  no_nest: "둥지를 찾지 못했어요.",
};

const BLUE = "#1c4fde";
const PINK = "#e22d72";

function signalText(r: StockRow): string {
  return r.enough
    ? `${r.cases}건 중 상승 ${r.up} · 하락 ${r.down} · 무반응 ${r.none}`
    : `${r.cases}건 · 근거 부족`;
}

export function SignalBoard({
  nestId,
  open,
  stocks,
  expanded,
  onShowAll,
  widenedNote,
  isDemo,
}: {
  nestId: number;
  open: boolean;
  stocks: StockRow[];
  expanded: boolean; // 채팅을 내린 상태(05-5): 종목 박스가 커져요
  onShowAll: () => void;
  widenedNote: string | null;
  isDemo: boolean;
}) {
  const [tally, setTally] = useState<Record<string, Tally>>({});
  const [selected, setSelected] = useState<StockRow | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const loadTally = useCallback(async () => {
    const db = getSupabaseBrowser();
    if (!db) return;
    if (open) await ensureSignedIn(db);
    const { data } = await db.rpc("vote_tally", { p_nest_id: nestId });
    const next: Record<string, Tally> = {};
    for (const r of (data ?? []) as {
      stock_id: string;
      mine: "up" | "down" | null;
      up: number;
      down: number;
      held: number;
    }[]) {
      next[r.stock_id] = {
        mine: r.mine,
        up: Number(r.up),
        down: Number(r.down),
        held: Number(r.held ?? 0),
      };
    }
    setTally(next);
  }, [nestId, open]);

  useEffect(() => {
    const timer = setTimeout(() => void loadTally(), 0);
    return () => clearTimeout(timer);
  }, [loadTally]);

  function vote(direction: "up" | "down") {
    const db = getSupabaseBrowser();
    if (!db || !selected || pending) return;
    const stockId = selected.stockId;
    startTransition(async () => {
      const token = await ensureSignedIn(db);
      if (!token) {
        setNotice(FAIL_TEXT.not_signed_in);
        return;
      }
      const nickname = savedNickname() ?? defaultNickname();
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
        setNotice("투표하지 못했어요. 잠시 뒤 다시 해 주세요.");
        return;
      }
      if (!res.ok) {
        setNotice(FAIL_TEXT[res.code ?? ""] ?? "투표하지 못했어요.");
        return;
      }
      if (!savedNickname()) saveNickname(nickname);
      setNotice(null);
      setTally((prev) => ({
        ...prev,
        [stockId]: {
          mine: res.mine ?? direction,
          up: res.up ?? 0,
          down: res.down ?? 0,
          held: res.held ?? 0,
        },
      }));
    });
  }

  const current = selected ? tally[selected.stockId] : undefined;

  return (
    <>
      <section className="flex flex-col gap-[8px] rounded-[26px] bg-white px-[25px] pt-[22px] pb-[14px] tracking-[-0.02em]">
        <div className="flex flex-col gap-[6px]">
          <div className="flex h-[30px] items-center justify-between">
            <h2 className="text-[19px] leading-[30px] font-bold text-[#222]">
              관련 종목 <span className="text-[#6a42de]">{stocks.length}</span>
            </h2>
            {/* 정렬은 시가총액순(기본)뿐이에요. 보유수량순·보유금액순은 보유 정보 동의(준법 검토 필요) 뒤에 */}
            <span className="flex items-center gap-[4px] text-[14px] leading-[17px] font-medium text-[#666]">
              시가총액순
            </span>
          </div>
          <div className="flex h-[16px] items-center justify-between pr-[72px] text-[12px] leading-[16px] font-medium">
            <span className="text-[#999]">종목</span>
            <span className="flex w-[124px] justify-between">
              <span style={{ color: BLUE }}>하락</span>
              <span className="text-[#666]">무반응</span>
              <span style={{ color: PINK }}>상승</span>
            </span>
          </div>
        </div>

        {stocks.length === 0 ? (
          <p className="py-4 text-[14px] text-[#999]">
            보여 줄 종목 건수가 없어요.
          </p>
        ) : (
          <ul
            className={`flex flex-col overflow-y-auto overscroll-contain ${
              expanded ? "" : "max-h-[168px]"
            }`}
          >
            {stocks.map((r, i) => (
              <li key={r.stockId}>
                <button
                  type="button"
                  aria-label={`${r.name} · ${signalText(r)}`}
                  onClick={() => {
                    setNotice(null);
                    setSelected(r);
                  }}
                  className={`flex h-[56px] w-full items-center gap-[8px] text-left active:bg-zinc-50 ${
                    i > 0 ? "border-t border-[#e9e9ef]" : ""
                  }`}
                >
                  <span className="flex min-w-0 flex-1 items-center gap-[8px]">
                    <StockMark name={r.name} domestic={r.domestic} />
                    <span className="truncate text-[18px] leading-[22px] font-medium text-[#222]">
                      {r.name}
                    </span>
                  </span>
                  <SignalCell row={r} />
                  <span className="flex w-[64px] shrink-0 justify-end">
                    {tally[r.stockId]?.mine ? (
                      <MyVoteTag direction={tally[r.stockId].mine!} />
                    ) : (
                      <Chevron color="#bbb" />
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-col gap-[4px]">
          <div className="flex items-start justify-between gap-[6px]">
            <span className="text-[12px] leading-[19px] font-medium text-[#999]">
              비슷한 발언 뒤의 주가 · 장 마감 기준
              {isDemo && " · 시연용 값"}
            </span>
            {!expanded && stocks.length > 3 && (
              <button
                type="button"
                onClick={onShowAll}
                className="flex shrink-0 items-center gap-px text-[14px] leading-[19px] font-medium text-[#6a42de]"
              >
                전체 {stocks.length}종목
                <Chevron color="#6a42de" />
              </button>
            )}
          </div>
          {widenedNote && (
            <span className="text-[12px] leading-[16px] text-[#999]">
              {widenedNote}
            </span>
          )}
        </div>
      </section>

      {selected && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/30"
          onClick={() => setSelected(null)}
        >
          <div
            role="dialog"
            aria-label={`${selected.name} 종목 시트`}
            className="flex w-full max-w-[440px] flex-col gap-4 rounded-t-3xl bg-white px-5 pt-5 pb-[calc(env(safe-area-inset-bottom)+32px)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-[8px]">
                <StockMark name={selected.name} domestic={selected.domestic} />
                <h3 className="text-lg font-bold">{selected.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="text-sm text-zinc-400"
              >
                닫기
              </button>
            </div>

            <div className="rounded-2xl bg-zinc-50 px-4 py-3">
              <p className="text-xs text-zinc-500">
                비슷한 과거 발언 뒤의 움직임
              </p>
              <p className="mt-1 text-sm font-medium">{signalText(selected)}</p>
              <p className="mt-1 text-[11px] text-zinc-400">
                앞으로의 움직임을 말하지 않아요.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <p className="text-sm font-semibold">
                {open ? "이 종목, 어떻게 볼까요?" : "투표 결과"}
              </p>
              {open && !current?.mine && (
                <div className="grid grid-cols-2 gap-2">
                  {(["up", "down"] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      disabled={pending}
                      onClick={() => vote(d)}
                      className="rounded-xl border border-zinc-300 py-3 text-sm font-medium active:bg-zinc-50 disabled:text-zinc-300"
                    >
                      {DIRECTION_TEXT[d]}
                    </button>
                  ))}
                </div>
              )}
              {current && (
                <div className="flex flex-col gap-1 rounded-2xl border border-zinc-200 px-4 py-3">
                  {current.mine && (
                    <p className="text-xs text-zinc-500">
                      내 투표: {DIRECTION_TEXT[current.mine]}
                    </p>
                  )}
                  <p className="text-sm">
                    오른다 {current.up} · 내린다 {current.down}
                  </p>
                  {current.held > 0 && (
                    <p className="text-xs text-zinc-500">
                      이상 투표 확인 중 {current.held}표 (운영자가 확인한 뒤에
                      세요)
                    </p>
                  )}
                </div>
              )}
              {open && !current?.mine && (
                <p className="text-xs text-zinc-400">
                  종목마다 한 번 투표할 수 있어요. 투표하면 결과가 보여요.
                </p>
              )}
              {!open && (
                <p className="text-xs text-zinc-400">
                  {current
                    ? "투표가 끝났어요. 모두의 결과예요."
                    : "투표 결과를 불러오지 못했어요."}
                </p>
              )}
              {notice && (
                <p className="rounded-lg bg-zinc-100 px-3 py-2 text-xs text-zinc-600">
                  {notice}
                </p>
              )}
              <p className="text-[11px] text-zinc-400">
                투표는 이용자의 생각을 모은 것이에요. 과거 반응 건수와 따로
                세요.
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// 종목 로고 자리(피그마: 로고 그림이 없으면 첫 글자) + 국기 배지
function StockMark({ name, domestic }: { name: string; domestic: boolean }) {
  return (
    <span className="relative size-[28px] shrink-0">
      <span className="flex size-[27px] items-center justify-center rounded-full border-[0.5px] border-[#e2e2e2] bg-[#eef0f4] text-[12px] font-bold text-[#6b6f7b]">
        {Array.from(name)[0]}
      </span>
      {domestic && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src="/figma/04/flag-kr-badge.svg"
          alt=""
          className="absolute top-[19px] left-[16px] h-[9px] w-[12px] rounded-[2px]"
        />
      )}
    </span>
  );
}

// 하락 수 · 막대 · 상승 수(피그마 05). 근거가 모자라면 막대 대신 '근거 부족'.
function SignalCell({ row }: { row: StockRow }) {
  if (!row.enough)
    return (
      <span className="flex w-[124px] shrink-0 justify-center text-[12px] leading-[19px] text-[#999]">
        근거 부족 · {row.cases}건
      </span>
    );
  const parts = signalBar(row.down, row.none, row.up);
  return (
    <span className="flex w-[124px] shrink-0 items-center gap-[4px]">
      <span
        className="w-[18px] text-center text-[16px] leading-[19px] font-bold"
        style={{ color: row.down > 0 ? BLUE : "#999" }}
      >
        {row.down}
      </span>
      <span className="flex h-[8px] w-[80px] gap-[2px]">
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
        className="w-[18px] text-center text-[16px] leading-[19px] font-bold"
        style={{ color: row.up > 0 ? PINK : "#999" }}
      >
        {row.up}
      </span>
    </span>
  );
}

function MyVoteTag({ direction }: { direction: "up" | "down" }) {
  const up = direction === "up";
  const color = up ? PINK : BLUE;
  return (
    <span
      className="flex items-center gap-[3px] rounded-[6px] px-[6px] py-[2px] text-[14px] leading-[17px] font-medium"
      style={{ background: up ? "#ffeeee" : "#edf2ff", color }}
    >
      <svg viewBox="0 0 12 12" className="size-[12px]" aria-hidden>
        <path
          d="M2.5 6.2 4.9 8.5 9.5 3.6"
          fill="none"
          stroke={color}
          strokeWidth="1.35"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {DIRECTION_TEXT[direction]}
    </span>
  );
}

function Chevron({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 14 14" className="size-[14px]" aria-hidden>
      <path
        d="M5.5 3 9.5 7l-4 4"
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
