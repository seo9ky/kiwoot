import "server-only";
import { connection } from "next/server";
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
  isDemo: boolean;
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
  statements: { source_ref: string; url?: string | null } | null;
};

// nests와 statements는 두 길(nests.statement_id, nest_similar)로 이어져 있어서
// 어느 길로 읽을지 외래 키 이름으로 적어 줘요. 안 적으면 Supabase가 300(모호함)을 돌려줘요.
const NEST_STATEMENT = "statements!nests_statement_id_fkey(source_ref, url)";

// '시연용' 가짜 둥지는 source_ref가 demo- 로 시작해요(supabase/seed/demo_nest.sql)
function toSummary(row: NestRow): NestSummary {
  return {
    id: row.id,
    title: row.title,
    oneLine: row.one_line,
    openedAt: row.opened_at,
    closesAt: row.closes_at,
    closedAt: row.closed_at,
    isDemo: row.statements?.source_ref.startsWith("demo-") ?? false,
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

export async function listNests(): Promise<Result<NestCard[]>> {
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
  // 그림 칸(DB 변경 18번)을 넣기 전의 DB에서도 스토리 줄이 나오게, 칸이 없으면(42703) 그림 없이 다시 읽어요.
  let { data, error } = await read(true);
  if (error?.code === "42703") ({ data, error } = await read(false));
  if (error || !data) return { ok: false, reason: "error" };

  return {
    ok: true,
    data: data.map((row) => ({
      ...toSummary(row),
      country: ACTOR_COUNTRY[row.statements?.actor ?? ""] ?? null,
      sectorNames: [...(row.nest_sectors ?? [])]
        .sort((a, b) => a.sort_no - b.sort_no)
        .map((s) => s.sectors?.name)
        .filter((n): n is string => !!n),
      thumbnailSvg: row.thumbnail_svg ?? null,
    })),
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
      sectors: (sectorRes.data ?? []).map((s) => ({
        sectorId: s.sector_id,
        name: s.sectors?.name ?? s.sector_id,
        matchLevel: s.match_level,
      })),
      signals,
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

// 08 둥지 목록 카드: 04 스토리 줄의 둥지 + 시가총액 상위 3종목의 과거 신호 + 닫힌 둥지의 투표 수
export type BoardStock = {
  name: string;
  cases: number;
  up: number;
  down: number;
  none: number;
};

export type NestBoardItem = NestCard & {
  topStocks: BoardStock[];
  // 닫힌 둥지에서 종목마다 받은 표를 더한 수. 열린 둥지는 남의 표를 보여 주지 않아 null.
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

export async function listNestBoard(
  isClosed: (n: NestCard) => boolean,
): Promise<Result<NestBoardItem[]>> {
  const base = await listNests();
  if (!base.ok) return base;
  const db = getSupabase();
  if (!db) return { ok: false, reason: "no-config" };
  const ids = base.data.map((n) => n.id);
  if (ids.length === 0) return { ok: true, data: [] };

  const [signalRes, activity, ...tallies] = await Promise.all([
    db
      .from("nest_signals")
      .select(
        "nest_id, stock_id, cases, up_count, down_count, none_count, stocks(name, market_cap)",
      )
      .in("nest_id", ids)
      .returns<
        {
          nest_id: number;
          stock_id: string;
          cases: number;
          up_count: number;
          down_count: number;
          none_count: number;
          stocks: { name: string; market_cap: number | null } | null;
        }[]
      >(),
    nestActivity(ids),
    ...base.data.map((n) =>
      isClosed(n)
        ? db.rpc("vote_tally", { p_nest_id: n.id })
        : Promise.resolve(null),
    ),
  ]);
  if (signalRes.error) return { ok: false, reason: "error" };

  // 둥지마다 시가총액순(05 카드와 같은 순서) 위 3종목
  const byNest = new Map<number, typeof signalRes.data>();
  for (const r of signalRes.data ?? []) {
    const list = byNest.get(r.nest_id) ?? [];
    list.push(r);
    byNest.set(r.nest_id, list);
  }
  const cap = (r: { stocks: { market_cap: number | null } | null }) =>
    r.stocks?.market_cap ?? null;

  return {
    ok: true,
    data: base.data.map((n, i) => {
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
      const tally = tallies[i];
      const votes =
        tally && !tally.error
          ? ((tally.data ?? []) as { up: number; down: number }[]).reduce(
              (s, t) => s + Number(t.up) + Number(t.down),
              0,
            )
          : null;
      return {
        ...n,
        topStocks: rows.slice(0, BOARD_STOCKS).map((r) => ({
          name: r.stocks?.name ?? r.stock_id,
          cases: r.cases,
          up: r.up_count,
          down: r.down_count,
          none: r.none_count,
        })),
        votes,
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
