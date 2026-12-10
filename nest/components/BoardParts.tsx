"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import {
  BoardFilterSheet,
  type SheetPage,
} from "@/components/BoardFilterSheet";
import {
  filterCount,
  matchesSearch,
  NO_FILTER,
  parseSearch,
  passesFilter,
  type BoardFilter,
} from "@/lib/board-filter";
import { readJoined, readScraps, setScrap } from "@/lib/marks";
import { saveScrap } from "@/lib/scrap-db";
import { ensureSignedIn, getSupabaseBrowser } from "@/lib/supabase-browser";

// 08 둥지 보관함이 쓰는 것: 검색 · 조회 조건 · 스크랩(표시는 이 브라우저에, 12/10부터 DB에도 남기고 수는 DB가 세요).
export type BoardEntry = {
  id: number;
  open: boolean;
  recent: boolean; // 열린 둥지거나 닫힌 둥지 최근 5개(08 닫힌 줄에 기본으로 나옴)
  keys: string; // 검색할 글: 나라 이름, 섹터, 제목, '열린' · '닫힌'(날짜는 day로 따로 맞춰요)
  sectorNames: string[];
  day: string; // 둥지가 열린 날(서울 날짜 "2026-12-06")
  scraps?: number | null; // DB가 센 스크랩 수(nest_scrap_many). 못 읽으면 null이라 빼요
  likes?: number | null; // DB가 센 하트 수(nest_like_many). 못 읽으면 null이라 빼요
  card: ReactNode;
};

const LIKE_FAIL = "하트를 누르지 못했어요. 잠시 뒤 다시 해 주세요.";

export function useBoard(entries: BoardEntry[]) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<BoardFilter>(NO_FILTER);
  const [sheet, setSheet] = useState<SheetPage | null>(null);
  const [scraps, setScraps] = useState<Set<number>>(new Set());
  const [joined, setJoined] = useState<Set<number>>(new Set());
  // 책갈피를 누른 뒤 DB(set_nest_scrap)가 돌려준 스크랩 수. 없으면 서버가 미리 읽은 수(entry.scraps)를 써요.
  const [scrapCounts, setScrapCounts] = useState<Record<number, number>>({});
  const scrapSeq = useRef<Record<number, number>>({});
  const filterButton = useRef<HTMLButtonElement>(null);
  const [myLikes, setMyLikes] = useMyLikes(entries);
  const likeBusy = useRef<Set<number>>(new Set());
  // 카드의 하트 · 책갈피를 누르면 화면 아래에 알림이 2초 떠요(12/10 석이 요청, 둥지 게시물 PostActions와 같은 글 · 모양).
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2000);
    return () => clearTimeout(t);
  }, [toast]);

  // 스크랩 · 참여 표시는 이 브라우저에만 있어요(lib/marks.ts).
  useEffect(() => {
    const t = setTimeout(() => {
      setScraps(new Set(readScraps()));
      setJoined(new Set(readJoined()));
    }, 0);
    return () => clearTimeout(t);
  }, []);

  // 다른 화면으로 갔다 오면 조회 버튼으로 연 시트는 닫혀 있어요.
  useLayoutEffect(() => () => setSheet(null), []);

  const closeSheet = () => setSheet(null);

  const terms = useMemo(() => parseSearch(query), [query]);
  const shown = entries.filter(
    (e) =>
      // 열린 둥지는 '스크랩한 둥지만'을 켰을 때 스크랩해 둔 것만 보여요(12/9 동동 요청). 그 밖에는 닫힌 둥지만이에요.
      (!e.open || (filter.scrapOnly && scraps.has(e.id))) &&
      matchesSearch(e, terms) &&
      passesFilter(e, filter, { scraps, joined }),
  );
  const active = filterCount(filter);

  return {
    query,
    setQuery,
    terms,
    filter,
    setFilter,
    sheet,
    openSheet: (page: SheetPage = "main") => setSheet(page),
    closeSheet,
    filterButton,
    scraps,
    toast,
    toggleScrap: (id: number) => {
      const on = !scraps.has(id);
      setScraps(new Set(setScrap(scraps, id, on)));
      setToast(on ? "스크랩했어요. 둥지 목록에서 모아 볼 수 있어요." : "스크랩을 취소했어요.");
      // DB에도 남겨요. 마지막으로 누른 것의 답만 수에 써요. 못 남기면 수는 그대로예요.
      const seq = (scrapSeq.current[id] ?? 0) + 1;
      scrapSeq.current[id] = seq;
      void saveScrap(id, on).then((res) => {
        if (res.ok && scrapSeq.current[id] === seq)
          setScrapCounts((prev) => ({ ...prev, [id]: res.scraps }));
      });
    },
    scrapCount: (entry: BoardEntry): number | null =>
      scrapCounts[entry.id] ?? entry.scraps ?? null,
    shown,
    active,
    searching: terms.length > 0 || active > 0,
    liked: (id: number): boolean => myLikes?.mine.has(id) ?? false,
    likeCount: (entry: BoardEntry): number | null =>
      myLikes?.counts.get(entry.id) ?? entry.likes ?? null,
    // 카드 왼쪽 아래 하트(12/10 석이: 하트만 누르면 둥지로 들어가지 않고 공감 · 취소만 해요).
    // 둥지 게시물(PostActions)과 같은 set_nest_like를 불러요. 처음 누를 때 익명 로그인을 만들어요(게시물 하트와 같음).
    // 수와 채움은 DB가 돌려준 값만 써요. 못 남기면 그대로예요.
    toggleLike: (id: number) => {
      if (likeBusy.current.has(id)) return;
      const db = getSupabaseBrowser();
      if (!db) {
        setToast(LIKE_FAIL);
        return;
      }
      likeBusy.current.add(id);
      const next = !(myLikes?.mine.has(id) ?? false);
      void (async () => {
        try {
          const token = await ensureSignedIn(db);
          if (!token) {
            setToast(LIKE_FAIL);
            return;
          }
          const { data, error } = await db.rpc("set_nest_like", {
            p_nest_id: id,
            p_on: next,
          });
          const res = data as {
            ok: boolean;
            liked?: boolean;
            likes?: number | string;
          } | null;
          if (error || !res?.ok) {
            setToast(LIKE_FAIL);
            return;
          }
          setToast(res.liked ? "게시물에 공감했어요." : "공감을 취소했어요.");
          const likes = Number(res.likes);
          setMyLikes((prev) => {
            const mine = new Set(prev?.mine ?? []);
            const counts = new Map(prev?.counts ?? []);
            if (res.liked) mine.add(id);
            else mine.delete(id);
            if (Number.isFinite(likes)) counts.set(id, likes);
            return { mine, counts };
          });
        } catch {
          // 못 남기면 그대로예요.
          setToast(LIKE_FAIL);
        } finally {
          likeBusy.current.delete(id);
        }
      })();
    },
  };
}

// 이 브라우저 이용자가 하트를 누른 둥지(08 카드의 하트, 12/10 석이: 카드는 누구든 하트가 있으면 빨갛게 채워서
// 둥지 게시물(PostActions, 내가 눌렀을 때만 채움)과 다르게 보였어요).
// 카드는 서버가 로그인 없이 그려서 '내가 눌렀는지'를 몰라요. 그래서 이 브라우저에 로그인(익명 계정)이 이미 있을 때만
// nest_like_many(DB 변경 33번)를 한 번 불러 mine과 하트 수를 받아요. 보기만으로 익명 계정을 만들지 않아요(ensureSignedIn을 부르지 않음).
// 로그인이 없거나 못 읽으면 null이라 카드는 빈 하트 + 서버가 읽은 수 그대로예요.
export type MyLikes = { mine: Set<number>; counts: Map<number, number> };

function useMyLikes(
  entries: BoardEntry[],
): [MyLikes | null, Dispatch<SetStateAction<MyLikes | null>>] {
  const [myLikes, setMyLikes] = useState<MyLikes | null>(null);
  const idKey = entries.map((e) => e.id).join(",");
  useEffect(() => {
    const db = getSupabaseBrowser();
    const ids = idKey ? idKey.split(",").map(Number) : [];
    if (!db || ids.length === 0) return;
    let cancelled = false;
    (async () => {
      try {
        const { data: auth } = await db.auth.getSession();
        if (cancelled || !auth.session) return;
        const { data, error } = await db.rpc("nest_like_many", {
          p_nest_ids: ids,
        });
        if (cancelled || error) return;
        // 하트가 있는 둥지만 와요. 나머지는 0하트 · 안 누름이에요.
        const mine = new Set<number>();
        const counts = new Map<number, number>(ids.map((id) => [id, 0]));
        for (const r of (data ?? []) as {
          nest_id: number;
          likes: number;
          mine: boolean | null;
        }[]) {
          counts.set(Number(r.nest_id), Number(r.likes));
          if (r.mine) mine.add(Number(r.nest_id));
        }
        setMyLikes({ mine, counts });
      } catch {
        // 못 읽으면 빈 하트 + 서버가 읽은 수 그대로예요.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [idKey]);
  return [myLikes, setMyLikes];
}

export type Board = ReturnType<typeof useBoard>;

// 빈 목록 문구. 스크랩만 켜면 열린 · 닫힌 둥지가 함께 나와서 '닫힌'을 빼요(12/9 동동 요청). 스크랩만(13)일 때도 검색 · 섹터 · 날짜 · 참여 조건이 함께 걸렸는지 따져요.
export function emptyText(
  board: Board,
  kind: "열린" | "닫힌",
  plain: string,
): string {
  const { filter, terms, active } = board;
  const others = terms.length > 0 || active - Number(filter.scrapOnly) > 0;
  if (filter.scrapOnly)
    return others
      ? "조건에 맞는 스크랩한 둥지가 없어요."
      : "스크랩한 둥지가 없어요.";
  return others ? `조건에 맞는 ${kind} 둥지가 없어요.` : plain;
}

// 조회 시트(09 · 10 · 11). board.sheet가 있을 때만 떠요.
export function FilterSheet({
  board,
  entries,
  sectors,
  today,
}: {
  board: Board;
  entries: BoardEntry[];
  sectors: string[];
  today: string;
}) {
  const { sheet, closeSheet, filter, setFilter, filterButton } = board;
  const nestDays = useMemo(() => new Set(entries.map((e) => e.day)), [entries]);
  if (!sheet) return null;
  return (
    <BoardFilterSheet
      value={filter}
      sectors={sectors}
      nestDays={nestDays}
      today={today}
      start={sheet}
      returnFocus={filterButton}
      popup
      onApply={(f) => {
        setFilter(f);
        closeSheet();
      }}
      onClose={closeSheet}
    />
  );
}
