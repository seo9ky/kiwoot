import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { connection } from "next/server";
import { serviceNow } from "./clock";
import { nestPeople, type NestPeople } from "./people";
import { splitStories } from "./stories";
import { getSupabase } from "./supabase";

// 근거가 충분하다고 보는 사례 수(12/6 확정: 5건 미만이면 '근거 부족')
export const MIN_CASES = 5;

export type NestSummary = {
  id: number;
  title: string;
  oneLine: string | null;
  openedAt: string;
  closesAt: string;
  closedAt: string | null;
};

export type NestSector = {
  sectorId: string;
  name: string;
  matchLevel: number | null; // 0 같은 유형 · 1 단계를 넓힘 · 2 인물까지 넓힘 · null 근거 부족
};

export type SignalRow = {
  stockId: string;
  name: string;
  sectorId: string;
  marketCap: number | null;
  domestic: boolean; // 국내 종목이면 화면에 한국 국기 배지
  cases: number;
  up: number;
  down: number;
  none: number;
};

export type NestDetail = NestSummary & {
  postBody: string | null;
  sourceUrl: string | null; // 발언 원문 주소(X 게시물). 게시물의 '출처 · 원문 보기'
  country: "KR" | "US" | null; // 발언한 정부의 나라(게시물 제목 앞 '한국, ' · '미국, ')

  sectors: NestSector[];
  signals: SignalRow[];
};

export type Result<T> =
  { ok: true; data: T } | { ok: false; reason: "no-config" | "error" };

type NestRow = {
  id: number;
  title: string;
  one_line: string | null;
  opened_at: string;
  closes_at: string;
  closed_at: string | null;
  post_body?: string | null;
  statements: {
    source_ref: string;
    url?: string | null;
    actor?: "kr_gov" | "us_gov" | null;
  } | null;
};

// nests와 statements는 두 길(nests.statement_id, nest_similar)로 이어져 있어서
// 어느 길로 읽을지 외래 키 이름으로 적어 줘요. 안 적으면 Supabase가 300(모호함)을 돌려줘요.
const NEST_STATEMENT =
  "statements!nests_statement_id_fkey(source_ref, url, actor)";

function toSummary(row: NestRow): NestSummary {
  return {
    id: row.id,
    title: row.title,
    oneLine: row.one_line,
    openedAt: row.opened_at,
    closesAt: row.closes_at,
    closedAt: row.closed_at,
  };
}

// 04 커뮤니티 탭 스토리 줄의 둥지 한 개: 나라와 섹터 이름
export type NestCard = NestSummary & {
  country: "KR" | "US" | null;
  sectorNames: string[];
  // 원 안 그림(SVG 글). 섹터 이름으로 Claude API가 만든 그림이고, 비어 있으면 회색 원이에요.
  thumbnailSvg: string | null;
};

// 나라는 발언의 유형 '인물'(statements.actor)에서 읽어요.
const ACTOR_COUNTRY: Record<string, "KR" | "US"> = {
  kr_gov: "KR",
  us_gov: "US",
};

type NestCardRow = NestRow & {
  thumbnail_svg?: string | null;
  statements: { source_ref: string; actor: "kr_gov" | "us_gov" | null } | null;
  nest_sectors: { sort_no: number; sectors: { name: string } | null }[];
};

// 둥지 목록. 원 안 그림(thumbnail_svg)은 한 장에 수천 자라 필요한 둥지만 읽어요.
// - "shown"(04 스토리 줄): 보일 둥지(합쳐서 최근에 열린 10개)만. 요청은 둥지 수와 상관없이 2번이에요.
// - "all"(08 · 14 카드): 모든 둥지(검색하면 오래된 닫힌 둥지 카드도 그려요). 요청 1번.
export async function listNests(
  thumbs: "shown" | "all" = "shown",
): Promise<Result<NestCard[]>> {
  // 요청마다 새로 읽어요(빌드 때 한 번 읽어 굳히지 않게).
  await connection();
  const db = getSupabase();
  if (!db) return { ok: false, reason: "no-config" };
  const read = (thumb: boolean) =>
    db
      .from("nests")
      .select(
        "id, title, one_line, opened_at, closes_at, closed_at, " +
          (thumb ? "thumbnail_svg, " : "") +
          "statements!nests_statement_id_fkey(source_ref, actor), " +
          "nest_sectors(sort_no, sectors(name))",
      )
      .order("opened_at", { ascending: false })
      .returns<NestCardRow[]>();
  // 그림 칸(DB 변경 18번)을 넣기 전의 DB에서도 둥지가 나오게, 칸이 없으면(42703) 그림 없이 다시 읽어요.
  let { data, error } = await read(thumbs === "all");
  if (error?.code === "42703") ({ data, error } = await read(false));
  if (error || !data) return { ok: false, reason: "error" };

  const cards: NestCard[] = data.map((row) => ({
    ...toSummary(row),
    country: ACTOR_COUNTRY[row.statements?.actor ?? ""] ?? null,
    sectorNames: [...(row.nest_sectors ?? [])]
      .sort((a, b) => a.sort_no - b.sort_no)
      .map((s) => s.sectors?.name)
      .filter((n): n is string => !!n),
    thumbnailSvg: row.thumbnail_svg ?? null,
  }));
  if (thumbs === "all") return { ok: true, data: cards };

  // 04: 스토리 줄에 보일 둥지(lib/stories.ts의 규칙 그대로)만 그림을 읽어요. 못 읽으면 회색 원이에요.
  const { open, closed } = splitStories(cards, serviceNow());
  const shownIds = [...open, ...closed].map((n) => n.id);
  if (shownIds.length === 0) return { ok: true, data: cards };
  const pics = await db
    .from("nests")
    .select("id, thumbnail_svg")
    .in("id", shownIds)
    .returns<{ id: number; thumbnail_svg: string | null }[]>();
  const svg = new Map(
    pics.error ? [] : (pics.data ?? []).map((r) => [r.id, r.thumbnail_svg]),
  );
  return {
    ok: true,
    data: cards.map((n) => ({ ...n, thumbnailSvg: svg.get(n.id) ?? null })),
  };
}

export async function getNest(id: number): Promise<Result<NestDetail | null>> {
  // 요청마다 새로 읽어요(빌드 때 한 번 읽어 굳히지 않게).
  await connection();
  const db = getSupabase();
  if (!db) return { ok: false, reason: "no-config" };

  const [nestRes, sectorRes, signalRes] = await Promise.all([
    db
      .from("nests")
      .select(
        `id, title, one_line, opened_at, closes_at, closed_at, post_body, ${NEST_STATEMENT}`,
      )
      .eq("id", id)
      .maybeSingle<NestRow>(),
    db
      .from("nest_sectors")
      .select("sector_id, sort_no, match_level, sectors(name)")
      .eq("nest_id", id)
      .order("sort_no")
      .returns<
        {
          sector_id: string;
          match_level: number | null;
          sectors: { name: string } | null;
        }[]
      >(),
    db
      .from("nest_signals")
      .select(
        "stock_id, cases, up_count, down_count, none_count, stocks(name, sector_id, market_cap, market)",
      )
      .eq("nest_id", id)
      .returns<
        {
          stock_id: string;
          cases: number;
          up_count: number;
          down_count: number;
          none_count: number;
          stocks: {
            name: string;
            sector_id: string;
            market_cap: number | null;
            market: string;
          } | null;
        }[]
      >(),
  ]);

  if (nestRes.error || sectorRes.error || signalRes.error)
    return { ok: false, reason: "error" };
  if (!nestRes.data) return { ok: true, data: null };

  const signals: SignalRow[] = (signalRes.data ?? []).map((r) => ({
    stockId: r.stock_id,
    name: r.stocks?.name ?? r.stock_id,
    sectorId: r.stocks?.sector_id ?? "",
    marketCap: r.stocks?.market_cap ?? null,
    domestic: r.stocks?.market === "국내",
    cases: r.cases,
    up: r.up_count,
    down: r.down_count,
    none: r.none_count,
  }));

  // 정렬은 시가총액순(기본). 시가총액을 아직 받지 않은 종목은 뒤로, 그다음 종목 ID순.
  signals.sort((a, b) => {
    if (a.marketCap !== b.marketCap) {
      if (a.marketCap === null) return 1;
      if (b.marketCap === null) return -1;
      return b.marketCap - a.marketCap;
    }
    return a.stockId.localeCompare(b.stockId);
  });

  return {
    ok: true,
    data: {
      ...toSummary(nestRes.data),
      postBody: nestRes.data.post_body ?? null,
      sourceUrl: safeUrl(nestRes.data.statements?.url ?? null),
      country: ACTOR_COUNTRY[nestRes.data.statements?.actor ?? ""] ?? null,
      sectors: (sectorRes.data ?? []).map((s) => ({
        sectorId: s.sector_id,
        name: s.sectors?.name ?? s.sector_id,
        matchLevel: s.match_level,
      })),
      signals,
    },
  };
}

// 둥지의 발언 원문(12/9 동동 요청, app/nest/[id]/source). 원문과 번역은 DB 글 그대로 돌려줘요.
export type NestSource = {
  title: string;
  original: string;
  korean: string | null;
  // 원문 보기 화면 'AI 요약' 칸의 서너 문장 요약(statements.summary, DB 변경 35번). 없으면 null이고 화면은 한 줄 요약을 보여요.
  summary: string | null;
  publishedAt: string | null;
  source: string;
  url: string | null;
  country: "KR" | "US" | null;
};

type SourceRow = {
  title: string;
  statements: {
    source: string;
    source_ref: string;
    url: string | null;
    actor: string | null;
    published_at: string | null;
    original_text: string | null;
    korean_text: string | null;
    summary?: string | null;
  } | null;
};

const SOURCE_COLUMNS =
  "source, source_ref, url, actor, published_at, original_text, korean_text";

export async function getNestSource(
  id: number,
): Promise<Result<NestSource | null>> {
  await connection();
  const db = getSupabase();
  if (!db) return { ok: false, reason: "no-config" };
  const read = (columns: string) =>
    db
      .from("nests")
      .select(`id, title, statements!nests_statement_id_fkey(${columns})`)
      .eq("id", id)
      .maybeSingle<SourceRow>();
  // 긴 요약 칸(35번)이 아직 없는 DB에서는 그 칸 없이 다시 읽어요.
  let { data, error } = await read(`${SOURCE_COLUMNS}, summary`);
  if (error) ({ data, error } = await read(SOURCE_COLUMNS));
  if (error) return { ok: false, reason: "error" };
  const st = data?.statements;
  if (!data || !st || !st.original_text) return { ok: true, data: null };
  return {
    ok: true,
    data: {
      title: data.title,
      original: st.original_text,
      korean: st.korean_text?.trim() ? st.korean_text : null,
      summary: st.summary?.trim() ? st.summary.trim() : null,
      publishedAt: st.published_at,
      source: st.source,
      url: safeUrl(st.url),
      country: ACTOR_COUNTRY[st.actor ?? ""] ?? null,
    },
  };
}

// 원문 주소는 https 주소만 링크로 걸어요(그 밖의 값은 링크를 만들지 않아요).
function safeUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

// 08 · 14 둥지 카드: 둥지 + 시가총액 상위 3종목의 과거 신호 + 참여 인원 · 모이 · 채팅 수
export type BoardStock = {
  stockId: string; // 종목 로고(lib/stock-logos.ts)와 투표 결과(vote_tally)를 맞춰요
  name: string;
  cases: number;
  up: number;
  down: number;
  none: number;
};

export type NestBoardItem = NestCard & {
  topStocks: BoardStock[];
  stockCount: number; // 관련 종목 수(nest_signals 줄 수, 05 '관련 종목 N'과 같아요)
  // 참여 인원(nest_people, DB 변경 20번). people은 투표 · 채팅 · 모이 가운데 하나라도 한 사람 수,
  // voters는 닫힌 둥지에서 결과에 센 표를 낸 사람 수(열린 둥지는 null). 함수가 아직 없으면 null.
  people: NestPeople | null;
  // 20번 전의 DB에서만 써요: 닫힌 둥지에서 종목마다 받은 표를 더한 수('N표'). 그 밖에는 null.
  votes: number | null;
  // 모이 수 · 채팅 수(nest_activity, DB 변경 19번). 함수가 아직 없으면 null이라 카드에서 빼요.
  activity: NestActivity | null;
};

export const BOARD_STOCKS = 3;

export type NestActivity = { feeds: number; chats: number };

// 둥지마다 모이 수와 채팅 수. 못 읽으면 빈 Map(화면은 수를 빼요).
export async function nestActivity(
  ids: number[],
): Promise<Map<number, NestActivity>> {
  const map = new Map<number, NestActivity>();
  const db = getSupabase();
  if (!db || ids.length === 0) return map;
  const { data, error } = await db.rpc("nest_activity", { p_nest_ids: ids });
  if (error) return map;
  for (const r of (data ?? []) as {
    nest_id: number;
    feeds: number;
    chats: number;
  }[]) {
    map.set(Number(r.nest_id), {
      feeds: Number(r.feeds),
      chats: Number(r.chats),
    });
  }
  return map;
}

type BoardSignalRow = {
  nest_id: number;
  stock_id: string;
  cases: number;
  up_count: number;
  down_count: number;
  none_count: number;
  stocks: { name: string; market_cap: number | null } | null;
};

// DB는 한 번에 1,000줄까지만 돌려줘요(Supabase 기본값). 둥지가 늘어도 신호를 다 받게 쪽으로 나눠 읽어요.
// 첫 쪽에서 전체 줄 수를 받고 나머지 쪽은 한꺼번에 불러요(요청은 둥지마다가 아니라 1,000줄마다 하나).
const SIGNAL_PAGE = 1000;

async function readBoardSignals(
  db: SupabaseClient,
  ids: number[],
): Promise<BoardSignalRow[] | null> {
  const page = (from: number, to: number, count: boolean) =>
    db
      .from("nest_signals")
      .select(
        "nest_id, stock_id, cases, up_count, down_count, none_count, stocks(name, market_cap)",
        count ? { count: "exact" } : undefined,
      )
      .in("nest_id", ids)
      .order("nest_id")
      .order("stock_id")
      .range(from, to)
      .returns<BoardSignalRow[]>();
  const first = await page(0, SIGNAL_PAGE - 1, true);
  if (first.error) return null;
  const rows = [...(first.data ?? [])];
  const total = first.count ?? rows.length;
  // 서버가 한 쪽을 1,000줄보다 작게 잘라 주면(설정에 따라) 받은 크기만큼씩 이어 읽어요.
  const step = rows.length;
  if (step === 0 || step >= total) return rows;
  const rest: ReturnType<typeof page>[] = [];
  for (let from = step; from < total; from += step)
    rest.push(page(from, from + step - 1, false));
  for (const r of await Promise.all(rest)) {
    if (r.error) return null;
    rows.push(...(r.data ?? []));
  }
  return rows;
}

// 20번 전의 DB(nest_people 없음)에서만: 닫힌 둥지마다 vote_tally로 표를 더해요.
async function closedVotes(
  db: SupabaseClient,
  ids: number[],
): Promise<Map<number, number>> {
  const tallies = await Promise.all(
    ids.map((id) => db.rpc("vote_tally", { p_nest_id: id })),
  );
  const map = new Map<number, number>();
  tallies.forEach((t, i) => {
    if (t.error) return;
    map.set(
      ids[i],
      ((t.data ?? []) as { up: number; down: number }[]).reduce(
        (s, r) => s + Number(r.up) + Number(r.down),
        0,
      ),
    );
  });
  return map;
}

export async function listNestBoard(
  isClosed: (n: NestCard) => boolean,
): Promise<Result<NestBoardItem[]>> {
  const base = await listNests("all");
  if (!base.ok) return base;
  const db = getSupabase();
  if (!db) return { ok: false, reason: "no-config" };
  const ids = base.data.map((n) => n.id);
  if (ids.length === 0) return { ok: true, data: [] };

  const [signals, activity, people] = await Promise.all([
    readBoardSignals(db, ids),
    nestActivity(ids),
    nestPeople(ids),
  ]);
  if (!signals) return { ok: false, reason: "error" };
  // nest_people은 둥지마다 한 줄을 돌려줘요. 비어 있으면 함수가 없는 것(20번 전)이라 'N표'로 대신해요.
  const closedIds = base.data.filter(isClosed).map((n) => n.id);
  const votes =
    people.size === 0 && closedIds.length > 0
      ? await closedVotes(db, closedIds)
      : new Map<number, number>();

  // 둥지마다 시가총액순(05 카드와 같은 순서) 위 3종목
  const byNest = new Map<number, BoardSignalRow[]>();
  for (const r of signals) {
    const list = byNest.get(r.nest_id) ?? [];
    list.push(r);
    byNest.set(r.nest_id, list);
  }
  const cap = (r: BoardSignalRow) => r.stocks?.market_cap ?? null;

  return {
    ok: true,
    data: base.data.map((n) => {
      const rows = [...(byNest.get(n.id) ?? [])].sort((a, b) => {
        const ca = cap(a);
        const cb = cap(b);
        if (ca !== cb) {
          if (ca === null) return 1;
          if (cb === null) return -1;
          return cb - ca;
        }
        return a.stock_id.localeCompare(b.stock_id);
      });
      return {
        ...n,
        topStocks: rows.slice(0, BOARD_STOCKS).map((r) => ({
          stockId: r.stock_id,
          name: r.stocks?.name ?? r.stock_id,
          cases: r.cases,
          up: r.up_count,
          down: r.down_count,
          none: r.none_count,
        })),
        stockCount: rows.length,
        people: people.get(n.id) ?? null,
        votes: votes.get(n.id) ?? null,
        activity: activity.get(n.id) ?? null,
      };
    }),
  };
}

// 09 · 10 섹터 선택의 칩: DB의 섹터 이름 62개(섹터 DB에서 넣은 것). 못 읽으면 빈 목록.
export async function listSectorNames(): Promise<string[]> {
  await connection();
  const db = getSupabase();
  if (!db) return [];
  const { data, error } = await db
    .from("sectors")
    .select("name")
    .returns<{ name: string }[]>();
  if (error || !data) return [];
  return data.map((r) => r.name);
}

// 둥지마다 게시물 스크랩 수(nest_scrap_many, DB 변경 36번). 서버는 로그인 없이 읽어 수만 써요.
// 스크랩이 있는 둥지만 와요(나머지는 0). 36번 전이면(함수 없음) 빈 Map이라 카드는 스크랩 수를 빼요.
// 한 줄이 둥지 하나라 둥지 수(수백 개)만큼만 와요(한 번 응답 한도 1,000줄 안).
export async function nestScraps(ids: number[]): Promise<Map<number, number>> {
  const map = new Map<number, number>();
  const db = getSupabase();
  if (!db || ids.length === 0) return map;
  const { data, error } = await db.rpc("nest_scrap_many", { p_nest_ids: ids });
  if (error) return map;
  for (const id of ids) map.set(id, 0);
  for (const r of (data ?? []) as { nest_id: number; scraps: number }[]) {
    map.set(Number(r.nest_id), Number(r.scraps));
  }
  return map;
}

// 둥지마다 게시물 하트 수(nest_like_info, DB 변경 22번). 서버는 로그인 없이 읽어 수만 써요.
// 못 읽은 둥지는 Map에 없어요(카드는 하트 수를 빼요).
export async function nestLikes(ids: number[]): Promise<Map<number, number>> {
  const map = new Map<number, number>();
  const db = getSupabase();
  if (!db || ids.length === 0) return map;
  // 한 번에 읽기(nest_like_many, DB 변경 33번). 33번 전이면 아래처럼 둥지마다 읽어요.
  const many = await db.rpc("nest_like_many", { p_nest_ids: ids });
  if (!many.error) {
    // 하트가 있는 둥지만 와요. 나머지는 0이에요.
    for (const id of ids) map.set(id, 0);
    for (const r of (many.data ?? []) as { nest_id: number; likes: number }[]) {
      map.set(Number(r.nest_id), Number(r.likes));
    }
    return map;
  }
  const rows = await Promise.all(
    ids.map((id) => db.rpc("nest_like_info", { p_nest_id: id })),
  );
  rows.forEach((r, i) => {
    const row = ((r.data ?? []) as { likes: number }[])[0];
    if (!r.error && row) map.set(ids[i], Number(row.likes));
  });
  return map;
}
