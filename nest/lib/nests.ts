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
  cases: number;
  up: number;
  down: number;
  none: number;
};

export type NestDetail = NestSummary & {
  postBody: string | null;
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
  statements: { source_ref: string } | null;
};

// nests와 statements는 두 길(nests.statement_id, nest_similar)로 이어져 있어서
// 어느 길로 읽을지 외래 키 이름으로 적어 줘요. 안 적으면 Supabase가 300(모호함)을 돌려줘요.
const NEST_STATEMENT = "statements!nests_statement_id_fkey(source_ref)";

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

// 04 커뮤니티 탭의 둥지 한 개: 목록에 필요한 사실만(나라, 섹터 이름, 근거 있는 종목 수)
export type NestCard = NestSummary & {
  country: "KR" | "US" | null;
  sectorNames: string[];
  enoughStocks: number; // 사례가 MIN_CASES건 이상인 종목 줄 수(DB의 nest_signals.cases로 셈)
};

// 나라는 발언의 유형 '인물'(statements.actor)에서 읽어요.
const ACTOR_COUNTRY: Record<string, "KR" | "US"> = { kr_gov: "KR", us_gov: "US" };

type NestCardRow = NestRow & {
  statements: { source_ref: string; actor: "kr_gov" | "us_gov" | null } | null;
  nest_sectors: { sort_no: number; sectors: { name: string } | null }[];
};

export async function listNests(): Promise<Result<NestCard[]>> {
  // 요청마다 새로 읽어요(빌드 때 한 번 읽어 굳히지 않게).
  await connection();
  const db = getSupabase();
  if (!db) return { ok: false, reason: "no-config" };
  const [nestRes, signalRes] = await Promise.all([
    db
      .from("nests")
      .select(
        "id, title, one_line, opened_at, closes_at, closed_at, " +
          "statements!nests_statement_id_fkey(source_ref, actor), " +
          "nest_sectors(sort_no, sectors(name))",
      )
      .order("opened_at", { ascending: false })
      .returns<NestCardRow[]>(),
    db
      .from("nest_signals")
      .select("nest_id")
      .gte("cases", MIN_CASES)
      .returns<{ nest_id: number }[]>(),
  ]);
  if (nestRes.error || !nestRes.data || signalRes.error)
    return { ok: false, reason: "error" };

  const enough = new Map<number, number>();
  for (const r of signalRes.data ?? [])
    enough.set(r.nest_id, (enough.get(r.nest_id) ?? 0) + 1);

  return {
    ok: true,
    data: nestRes.data.map((row) => ({
      ...toSummary(row),
      country: ACTOR_COUNTRY[row.statements?.actor ?? ""] ?? null,
      sectorNames: [...(row.nest_sectors ?? [])]
        .sort((a, b) => a.sort_no - b.sort_no)
        .map((s) => s.sectors?.name)
        .filter((n): n is string => !!n),
      enoughStocks: enough.get(row.id) ?? 0,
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
        "stock_id, cases, up_count, down_count, none_count, stocks(name, sector_id, market_cap)",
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
      sectors: (sectorRes.data ?? []).map((s) => ({
        sectorId: s.sector_id,
        name: s.sectors?.name ?? s.sector_id,
        matchLevel: s.match_level,
      })),
      signals,
    },
  };
}
