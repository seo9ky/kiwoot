"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { defaultNickname, savedNickname, saveNickname } from "@/lib/nickname";
import { ensureSignedIn, getSupabaseBrowser } from "@/lib/supabase-browser";

// 05 종목 목록 + 05-1 종목 시트 + 05-2 투표(간단판)
// - 과거 반응 건수(신호)와 투표는 따로예요. 투표는 신호 계산에 쓰이지 않아요.
// - 오른다·내린다를 같은 모양으로 나란히 둬요. 한쪽만 강조하지 않아요.
// - 열린 둥지에서는 내가 투표한 종목의 결과만 보여요(DB 함수 vote_tally가 정해요).

export type SectorBoard = {
  sectorId: string;
  name: string;
  matchText: string;
  rows: { stockId: string; name: string; signalText: string }[];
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

export function SignalBoard({
  nestId,
  open,
  boards,
}: {
  nestId: number;
  open: boolean;
  boards: SectorBoard[];
}) {
  const [tally, setTally] = useState<Record<string, Tally>>({});
  const [selected, setSelected] = useState<{
    stockId: string;
    name: string;
    sector: string;
    signalText: string;
  } | null>(null);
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
      {boards.length === 0 && (
        <p className="text-sm text-zinc-400">관련 섹터가 아직 없어요.</p>
      )}
      {boards.map((b) => (
        <section key={b.sectorId} className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-semibold">{b.name}</h2>
            <span className="text-xs text-zinc-400">{b.matchText}</span>
          </div>
          {b.rows.length === 0 ? (
            <p className="text-sm text-zinc-400">보여 줄 종목 건수가 없어요.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-zinc-100 rounded-2xl border border-zinc-200">
              {b.rows.map((r) => (
                <li key={r.stockId}>
                  <button
                    type="button"
                    onClick={() => {
                      setNotice(null);
                      setSelected({
                        stockId: r.stockId,
                        name: r.name,
                        sector: b.name,
                        signalText: r.signalText,
                      });
                    }}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-zinc-50"
                  >
                    <span className="flex items-center gap-1.5 text-sm font-medium">
                      {r.name}
                      {tally[r.stockId]?.mine && (
                        <span className="rounded-full bg-zinc-100 px-1.5 py-0.5 text-[10px] font-normal text-zinc-500">
                          투표함
                        </span>
                      )}
                    </span>
                    <span className="flex flex-col items-end gap-0.5 text-right">
                      <span className="text-xs text-zinc-600">
                        {r.signalText}
                      </span>
                      {!open && tally[r.stockId] && (
                        <span className="text-[11px] text-zinc-400">
                          투표 오른다 {tally[r.stockId].up} · 내린다{" "}
                          {tally[r.stockId].down}
                          {tally[r.stockId].held > 0 &&
                            ` · 확인 중 ${tally[r.stockId].held}`}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/30"
          onClick={() => setSelected(null)}
        >
          <div
            role="dialog"
            aria-label={`${selected.name} 종목 시트`}
            className="flex w-full max-w-[440px] flex-col gap-4 rounded-t-3xl bg-white px-5 pt-5 pb-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-zinc-400">{selected.sector}</p>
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
              <p className="mt-1 text-sm font-medium">{selected.signalText}</p>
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
