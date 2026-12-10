// 닫힌 둥지 · 종목방 채우기(시연 커뮤니티 채우기 기획서 5 · 7절, 12/9 석이가 정함).
//
// 돌리기(nest 폴더에서, 관리자 컴퓨터):
//   npm run crowd:backfill -- --dry-run       보기만 해요(넣을 줄 수만 세요)
//   npm run crowd:backfill -- --limit 1       닫힌 둥지 1개 · 종목방 1개만 넣어요(처음 한 번 확인용)
//   npm run crowd:backfill -- --only nests    닫힌 둥지만(--only rooms: 종목방만)
//   npm run crowd:backfill                    모두
//   npm run crowd:backfill -- --engine-from 2026-12-09T16:35:00Z
//                                             활동 엔진이 돌던 때 열려 있던 둥지는 엔진을 켠 시각 전까지만 채워요(아래)
//   npm run crowd:backfill -- --top-up-votes --dry-run
//                                             표 채우기: 닫힌 둥지에서 표가 거의 없는 종목에만 가상 표를 더해요(아래, 12/10)
//   npm run crowd:backfill -- --top-up-rooms --dry-run
//                                             종목방 더 채우기: 글쓴이가 10명이 안 되는 종목방(빈 방 포함)에 지난 글을 더해요(12/10 동동 요청).
//                                             활동 엔진이 글을 몇 줄 넣은 방은 '이미 글이 있는 방'으로 빠져 지난 글이 없어서예요.
//                                             채운 방은 글쓴이가 10명을 넘어 다시 돌려도 두 번 들어가지 않아요.
//
// 하는 일
//   1. 저장소 맨 위 .env의 NEXT_PUBLIC_SUPABASE_URL · SUPABASE_SECRET_KEY를 node가 읽어요(npm 명령의 --env-file-if-exists).
//      --top-up-votes는 투표 결과를 화면처럼 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY로 읽어요(비밀 키에는 읽기 권한이 없어요).
//      값은 화면에 찍지 않아요.
//   2. 가상 이용자(crowd_users), 둥지, 둥지의 종목(nest_signals의 둥지 · 종목 id만. 신호 건수는 읽지 않아요), 둥지의 섹터,
//      섹터 이름, 종목 이름 · 시가총액을 읽어요. 종목 이름 · 섹터는 섹터 DB 파일로 채운 DB 표에서 와요.
//   3. lib/crowd/backfill.ts가 둥지 번호(종목방은 종목 id)를 씨앗으로 계획을 세워요. 글은 lib/crowd/lines.ts의 보통 글에
//      이름을 넣고 둥지 지킴이 규칙(lib/keeper/rules.ts)을 그대로 통과한 것만 써요. 외부 API는 부르지 않아요.
//   4. DB 변경 36번의 crowd_vote · crowd_like · crowd_scrap · crowd_past_chat · crowd_feed · crowd_room_chat으로 넣어요
//      (가상 이용자의 줄만, 한 번에 1,000줄까지, 기존 함수와 같은 검사). 최근에 열린 둥지부터 채워요.
//   --engine-from: 활동 엔진(lib/crowd/run.ts)은 열린 둥지에 가상 채팅을 바로 넣어요. 그 둥지가 닫힌 뒤에는 가상 채팅이 있어
//   보통은 '이미 채운 둥지'로 건너뛰어요. 이 옵션을 주면 그 시각에 열려 있던 둥지는 연 때부터 엔진을 켠 시각 전까지만 계획하고,
//   계획의 첫 채팅 시각에 채팅이 있는지로 채웠는지 봐요(엔진이 넣은 줄은 그대로 둬요). 엔진을 처음 켠 시각은 docs/admin-guide.md.
//   --top-up-votes(12/10 석이 요청): 처음 계획은 종목마다 0~60표라 아래쪽 종목에 '표 없음'이 남았어요. 이 옵션은 둥지 · 종목방
//   채우기 대신 표 채우기만 해요. 닫힌 둥지의 종목마다 보이는 표 수(vote_tally_many, DB 변경 33번)를 읽고, 적은 종목에만
//   lib/crowd/backfill.ts planVoteTopUp의 계획을 crowd_vote로 넣어요. 넣은 뒤 아직 0표인 종목 수를 다시 세요.
//   --dry-run · --limit(둥지 수)과 같이 써요. 다시 돌려도 이미 채운 종목은 건너뛰어요. 보통 채우기를 먼저 돌린 뒤에 돌려요.
//   다시 돌려도 돼요: 가상 채팅이 있는 닫힌 둥지와 가상 글이 있는 종목방은 건너뛰어요. 새로 닫힌 둥지가 생기면 한 번 더 돌려요.
//   처음 실패에서 멈춰요. 다시 돌리면 멈춘 둥지부터 이어서 채워요(투표 · 하트 · 스크랩 · 모이는 같은 줄을 두 번 넣지 않고,
//   채팅은 둥지마다 한 번에 넣어서 반만 들어가지 않아요).
//
// 실제 이용자의 줄은 건드리지 않고, 아무것도 지우지 않아요(루트 CLAUDE.md 3절 4번 '가상 이용자 데이터').
// 화면에는 가상이라는 표시를 두지 않아요. 가상 이용자는 DB의 crowd_users 표로 가려내요.
import { createClient } from "@supabase/supabase-js";
import { BACKFILL, planNest, planPeople, planRoom, planVoteTopUp } from "../lib/crowd/backfill.ts";
import { HOST_ROOMS } from "../lib/demo-community.ts";
import {
  NEST_LINES,
  NEST_SECTOR_LINES,
  NEST_STOCK_LINES,
  ROOM_LINES,
  ROOM_STOCK_LINES,
  fillCrowdLine,
} from "../lib/crowd/lines.ts";
import { applyRules } from "../lib/keeper/rules.ts";

const PAGE = 1000; // PostgREST 한 번 응답 한도
const ROOM_TOPUP_PEOPLE = 10; // --top-up-rooms: 글쓴이가 이보다 적은 방을 더 채워요(가안)
const ROOM_INFO_MAX = 200; // stock_room_info() 한 번에 받는 종목 수
const TALLY_NESTS = 100; // vote_tally_many() 한 번에 넘기는 둥지 수
const ZERO = { votes: 0, chats: 0, feeds: 0, likes: 0, scraps: 0 };
const KINDS = [
  ["votes", "투표"],
  ["chats", "채팅"],
  ["feeds", "모이"],
  ["likes", "하트"],
  ["scraps", "스크랩"],
];

const isShown = (text) => applyRules(text).state === "shown";
const NEST_BOOK = {
  plain: NEST_LINES,
  sector: NEST_SECTOR_LINES,
  stock: NEST_STOCK_LINES,
  fill: fillCrowdLine,
  isShown,
};
const ROOM_BOOK = { plain: ROOM_LINES, stock: ROOM_STOCK_LINES, fill: fillCrowdLine, isShown };

function stop(message) {
  console.error(`멈췄어요: ${message}`);
  process.exit(1);
}

function parseArgs(argv) {
  const opts = { dryRun: false, only: null, limit: Infinity, engineFrom: null, topUpVotes: false, topUpRooms: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") opts.dryRun = true;
    else if (arg === "--top-up-votes") opts.topUpVotes = true;
    else if (arg === "--top-up-rooms") opts.topUpRooms = true;
    else if (arg === "--only") {
      const value = argv[++i];
      if (value !== "nests" && value !== "rooms") stop("--only 뒤에는 nests나 rooms를 써요");
      opts.only = value;
    } else if (arg === "--limit") {
      const n = Number(argv[++i]);
      if (!Number.isInteger(n) || n < 1) stop("--limit는 1 이상의 정수예요");
      opts.limit = n;
    } else if (arg === "--engine-from") {
      const t = Date.parse(argv[++i] ?? "");
      if (!Number.isFinite(t)) stop("--engine-from 뒤에는 시각을 써요(예: 2026-12-09T16:35:00Z)");
      opts.engineFrom = t;
    } else stop(`모르는 옵션이에요: ${arg}`);
  }
  return opts;
}

// 저장소의 .env에는 주소 끝에 /rest/v1/이 붙어 있을 수 있어요. 앞부분만 써요.
const supabaseUrl = () =>
  (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "")
    .trim()
    .replace(/\/rest\/v1\/?$/, "")
    .replace(/\/+$/, "");

function connect() {
  const url = supabaseUrl();
  const key = (process.env.SUPABASE_SECRET_KEY ?? "").trim();
  const missing = [
    url ? null : "NEXT_PUBLIC_SUPABASE_URL",
    key ? null : "SUPABASE_SECRET_KEY",
  ].filter(Boolean);
  if (missing.length > 0)
    stop(`저장소 맨 위 .env에 ${missing.join(" · ")} 값이 없어요`);
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// 투표 결과 읽기용: 화면과 같은 공개용 키(publishable key). 비밀 키(service_role)에는 votes 표와 vote_tally()
// 권한이 없어요(12/10 확인, 'permission denied'). 공개용 키로는 닫힌 둥지의 결과만 보여요(열린 둥지는 투표 전에 안 보임).
function connectPublic() {
  const url = supabaseUrl();
  const key = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "").trim();
  if (!url || !key) stop("저장소 맨 위 .env에 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY 값이 없어요(--top-up-votes에 필요)");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

// 표 하나를 1,000줄씩 끝까지 읽어요. query는 순서가 정해진 select를 돌려주는 함수예요.
async function readAll(table, query) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query().range(from, from + PAGE - 1);
    if (error) stop(`${table} 표를 읽지 못했어요(${error.message})`);
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

async function readWorld(supabase) {
  const users = (
    await readAll("crowd_users", () => supabase.from("crowd_users").select("user_id").order("user_id"))
  ).map((r) => r.user_id);
  if (users.length < 2) stop("가상 이용자가 없어요. 먼저 npm run crowd:users로 만들어요");

  const [nests, signals, nestSectors, sectors, stocks] = await Promise.all([
    readAll("nests", () =>
      supabase.from("nests").select("id, opened_at, closes_at, closed_at").order("id"),
    ),
    // 신호 건수(cases · up_count · down_count · none_count)는 읽지 않아요. 가상 투표는 신호를 보지 않아요.
    readAll("nest_signals", () =>
      supabase.from("nest_signals").select("nest_id, stock_id").order("nest_id").order("stock_id"),
    ),
    readAll("nest_sectors", () =>
      supabase
        .from("nest_sectors")
        .select("nest_id, sector_id, sort_no")
        .order("nest_id")
        .order("sort_no")
        .order("sector_id"),
    ),
    readAll("sectors", () => supabase.from("sectors").select("id, name").order("id")),
    readAll("stocks", () =>
      supabase.from("stocks").select("id, name, sector_id, market_cap").order("id"),
    ),
  ]);

  const sectorName = new Map(sectors.map((s) => [s.id, s.name]));
  const stockById = new Map(stocks.map((s) => [s.id, s]));
  const stocksOf = new Map();
  for (const r of signals) {
    const s = stockById.get(r.stock_id);
    if (!s) continue;
    if (!stocksOf.has(r.nest_id)) stocksOf.set(r.nest_id, []);
    stocksOf.get(r.nest_id).push({
      id: s.id,
      name: s.name,
      marketCap: s.market_cap == null ? null : Number(s.market_cap),
    });
  }
  const sectorsOf = new Map();
  for (const r of nestSectors) {
    const name = sectorName.get(r.sector_id);
    if (!name) continue;
    if (!sectorsOf.has(r.nest_id)) sectorsOf.set(r.nest_id, []);
    sectorsOf.get(r.nest_id).push(name);
  }
  // 둥지에 나온 종목의 방과, 04 '실시간 인기 채팅방'의 방(12/10)
  const roomIds = [...new Set([...signals.map((r) => r.stock_id), ...HOST_ROOMS.map((r) => r.stockId)])]
    .filter((id) => stockById.has(id))
    .sort();
  return { users, nests, stocksOf, sectorsOf, stockById, sectorName, roomIds };
}

// crowd_* 함수에 1,000줄씩 넘겨요. 줄마다의 결과(넣음 · 건너뜀 까닭)를 더해요.
async function send(supabase, fn, rows, tally, label) {
  const ids = [];
  for (let i = 0; i < rows.length; i += BACKFILL.batch) {
    const { data, error } = await supabase.rpc(fn, { p_rows: rows.slice(i, i + BACKFILL.batch) });
    if (error) stop(`${label}: ${fn}을 부르지 못했어요(${error.message})`);
    if (!data?.ok) stop(`${label}: ${fn}이 '${data?.code ?? "알 수 없는 답"}'을 돌려줬어요`);
    tally.inserted += data.inserted;
    for (const [code, n] of Object.entries(data.skipped ?? {}))
      tally.skipped[code] = (tally.skipped[code] ?? 0) + n;
    if (Array.isArray(data.ids)) ids.push(...data.ids);
  }
  return ids;
}

const newTally = () => Object.fromEntries(KINDS.map(([k]) => [k, { inserted: 0, skipped: {} }]));

function tallyText(tally) {
  return KINDS.map(([k, name]) => {
    const t = tally[k];
    const skipped = Object.entries(t.skipped)
      .map(([code, n]) => `${code} ${n}`)
      .join(", ");
    return `${name} ${t.inserted}${skipped ? `(건너뜀: ${skipped})` : ""}`;
  }).join(" · ");
}

async function nestCounts(supabase, ids) {
  const counts = new Map();
  for (let i = 0; i < ids.length; i += 500) {
    const { data, error } = await supabase.rpc("crowd_nest_counts", { p_nest_ids: ids.slice(i, i + 500) });
    if (error) stop(`crowd_nest_counts를 부르지 못했어요(${error.message})`);
    for (const r of data)
      counts.set(r.nest_id, {
        votes: Number(r.votes),
        chats: Number(r.chats),
        feeds: Number(r.feeds),
        likes: Number(r.likes),
        scraps: Number(r.scraps),
      });
  }
  return counts;
}

// 채운 상태: 가상 채팅이 있으면 채운 둥지(채팅은 둥지마다 한 번에 넣어요). 채팅 계획이 없는 둥지는 다른 줄 수로 봐요.
function statusOf(plan, c) {
  if (c.chats > 0) return c.feeds === 0 && plan.feeds.length > 0 ? "feeds_missing" : "filled";
  const rows = plan.votes.length + plan.chats.length + plan.likes.length + plan.scraps.length;
  if (rows === 0) return "empty";
  if (
    plan.chats.length === 0 &&
    c.votes >= plan.votes.length &&
    c.likes >= plan.likes.length &&
    c.scraps >= plan.scraps.length
  )
    return "filled";
  return "todo";
}

// 엔진이 돌던 때 열려 있던 둥지: 계획의 첫 채팅 시각에 채팅이 있으면 채운 둥지예요.
// (서버 키는 채팅의 번호 · 둥지 · 시각만 읽어요. 글은 읽지 않아요.) 채팅 계획이 없으면 다른 줄 수로 봐요.
async function engineStatusOf(supabase, plan, c) {
  if (plan.chats.length === 0) return statusOf(plan, { ...c, chats: 0 });
  const { data, error } = await supabase
    .from("chat_messages")
    .select("id")
    .eq("nest_id", plan.nestId)
    .eq("created_at", plan.chats[0].at)
    .limit(1);
  if (error) stop(`둥지 ${plan.nestId}의 채팅 시각을 읽지 못했어요(${error.message})`);
  return data.length > 0 ? "filled" : "todo";
}

const median = (xs) => {
  if (xs.length === 0) return 0;
  const s = xs.slice().sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};
const spread = (xs) =>
  xs.length === 0 ? "-" : `${Math.min(...xs)}~${Math.max(...xs)}(가운데 ${median(xs)})`;
const day = (iso) =>
  new Date(Date.parse(iso) + 9 * 3_600_000).toISOString().slice(0, 10); // 서울 날짜

async function fillOneNest(supabase, item, tally) {
  const { plan } = item;
  const label = `둥지 ${plan.nestId}`;
  await send(supabase, "crowd_vote", plan.votes, tally.votes, label);
  await send(supabase, "crowd_like", plan.likes, tally.likes, label);
  await send(supabase, "crowd_scrap", plan.scraps, tally.scraps, label);
  if (plan.chats.length === 0) return;
  // 채팅은 한 번에(둥지마다 1,000줄까지). 받은 채팅 번호로 모이를 줘요.
  const ids = await send(supabase, "crowd_past_chat", plan.chats, tally.chats, label);
  await sendFeeds(supabase, plan, ids, tally, label);
}

async function sendFeeds(supabase, plan, ids, tally, label) {
  const rows = plan.feeds
    .map((f) => ({ message_id: ids[f.chat] ?? null, user_id: f.user_id, at: f.at }))
    .filter((f) => f.message_id !== null);
  await send(supabase, "crowd_feed", rows, tally.feeds, label);
}

// 채팅은 들어갔는데 모이를 넣기 전에 멈춘 둥지: 계획의 채팅 시각으로 채팅 번호를 찾아 모이를 넣어요.
// (서버 키는 채팅의 번호 · 둥지 · 시각만 읽을 수 있어요. 글은 읽지 않아요.)
async function recoverFeeds(supabase, item, tally) {
  const { plan } = item;
  const rows = await readAll("chat_messages", () =>
    supabase.from("chat_messages").select("id, created_at").eq("nest_id", plan.nestId).order("id"),
  );
  const byTime = new Map();
  for (const r of rows) {
    const key = Date.parse(r.created_at);
    if (!byTime.has(key)) byTime.set(key, []);
    byTime.get(key).push(r.id);
  }
  const ids = plan.chats.map((c) => byTime.get(Date.parse(c.at))?.shift() ?? null);
  await sendFeeds(supabase, plan, ids, tally, `둥지 ${plan.nestId}(모이 잇기)`);
}

async function fillNests(supabase, world, opts, now) {
  const closed = world.nests.filter(
    (n) => n.closed_at !== null || Date.parse(n.closes_at) <= now,
  );
  const counts = await nestCounts(supabase, closed.map((n) => n.id));
  const items = closed
    .map((n) => {
      const closedAt =
        n.closed_at !== null && Date.parse(n.closed_at) < Date.parse(n.closes_at)
          ? n.closed_at
          : n.closes_at;
      // --engine-from: 그 시각에 열려 있던 둥지는 엔진을 켠 시각 전까지만 계획해요.
      const engine =
        opts.engineFrom !== null &&
        Date.parse(n.opened_at) < opts.engineFrom &&
        opts.engineFrom < Date.parse(closedAt);
      const endsAt = engine ? new Date(opts.engineFrom).toISOString() : closedAt;
      const plan = planNest(
        {
          id: n.id,
          openedAt: n.opened_at,
          endsAt,
          stocks: world.stocksOf.get(n.id) ?? [],
          sectors: world.sectorsOf.get(n.id) ?? [],
        },
        world.users,
        NEST_BOOK,
      );
      const count = counts.get(n.id) ?? ZERO;
      return { nest: n, plan, count, engine, status: engine ? null : statusOf(plan, count) };
    })
    .sort((a, b) => Date.parse(b.nest.opened_at) - Date.parse(a.nest.opened_at)); // 최근에 열린 둥지부터

  for (const it of items) if (it.engine) it.status = await engineStatusOf(supabase, it.plan, it.count);
  const engineCount = items.filter((it) => it.engine).length;
  if (engineCount > 0)
    console.log(
      `엔진이 돌던 때 열려 있던 둥지 ${engineCount}개는 ${new Date(opts.engineFrom).toISOString()} 전까지만 채워요.`,
    );
  const by = (s) => items.filter((it) => it.status === s);
  const todo = by("todo").slice(0, opts.limit);
  const feedsMissing = by("feeds_missing");
  console.log(
    `닫힌 둥지 ${closed.length}개: 채울 둥지 ${by("todo").length}개 · 이미 채운 둥지 ${by("filled").length}개 · ` +
      `모이만 빠진 둥지 ${feedsMissing.length}개 · 짧게 열려 비워 둘 둥지 ${by("empty").length}개`,
  );
  if (todo.length < by("todo").length) console.log(`이번에는 ${todo.length}개만 채워요(--limit).`);

  const sum = (k) => todo.reduce((acc, it) => acc + it.plan[k].length, 0);
  const total = KINDS.reduce((acc, [k]) => acc + sum(k), 0);
  console.log(
    `넣을 줄: ${KINDS.map(([k, name]) => `${name} ${sum(k)}`).join(" · ")} (모두 ${total}줄)`,
  );
  if (todo.length > 0) {
    const people = todo.map((it) => planPeople(it.plan));
    console.log(
      `둥지마다: 참여자 ${spread(people)} · ` +
        KINDS.map(([k, name]) => `${name} ${spread(todo.map((it) => it.plan[k].length))}`).join(" · "),
    );
    const topVotes = todo.map((it) => {
      const per = new Map();
      for (const v of it.plan.votes) per.set(v.stock_id, (per.get(v.stock_id) ?? 0) + 1);
      return Math.max(0, ...per.values());
    });
    console.log(`종목 하나의 가장 많은 표: ${spread(topVotes)} (기획서 5절 위 끝 ${BACKFILL.voteMax})`);
    for (const it of todo.slice(0, 3))
      console.log(
        `  둥지 ${it.nest.id}(${day(it.nest.opened_at)} 열림 · 종목 ${(world.stocksOf.get(it.nest.id) ?? []).length}개): ` +
          `참여자 ${planPeople(it.plan)} · ` +
          KINDS.map(([k, name]) => `${name} ${it.plan[k].length}`).join(" · "),
      );
  }
  if (opts.dryRun) return;

  const tally = newTally();
  const started = Date.now();
  for (const [i, item] of todo.entries()) {
    await fillOneNest(supabase, item, tally);
    if ((i + 1) % 20 === 0 || i + 1 === todo.length)
      console.log(`  둥지 ${i + 1}/${todo.length} (${Math.round((Date.now() - started) / 1000)}초)`);
  }
  for (const item of feedsMissing) await recoverFeeds(supabase, item, tally);
  console.log(`닫힌 둥지에 넣었어요: ${tallyText(tally)}`);

  // 넣은 뒤 DB가 센 수로 다시 봐요
  const done = [...todo, ...feedsMissing].map((it) => it.nest.id);
  if (done.length > 0) {
    const after = await nestCounts(supabase, done);
    const sumAfter = (k) => done.reduce((acc, id) => acc + (after.get(id) ?? ZERO)[k], 0);
    console.log(
      `DB가 센 수(채운 둥지 ${done.length}개, 가상 이용자 줄): ` +
        KINDS.map(([k, name]) => `${name} ${sumAfter(k)}`).join(" · "),
    );
  }
}

// ── 표 채우기(--top-up-votes) ────────────────────────────────

// 닫힌 둥지의 종목마다 보이는 표 수(오른다 + 내린다). 떼어 둔 표(held)는 화면에 나오지 않아 세지 않아요.
// reader는 공개용 키의 연결이에요(connectPublic).
// vote_tally_many는 표가 있는 줄만 돌려줘요(줄이 없는 종목 = 0표). 한 번 응답 한도(1,000줄)를 넘으면
// 첫 쪽에서 전체 줄 수를 받고 이어 읽어요(lib/votes.ts readTallies와 같은 방법). 결과는 둥지 id → (종목 id → 표 수).
async function readVisibleVotes(reader, ids) {
  const out = new Map(ids.map((id) => [id, new Map()]));
  for (let i = 0; i < ids.length; i += TALLY_NESTS) {
    const chunk = ids.slice(i, i + TALLY_NESTS);
    const page = (from, count) =>
      reader
        .rpc("vote_tally_many", { p_nest_ids: chunk }, count ? { count: "exact" } : undefined)
        .order("nest_id")
        .order("stock_id")
        .range(from, from + PAGE - 1);
    const rows = [];
    let total = Infinity;
    for (let from = 0; from < total; ) {
      const { data, error, count } = await page(from, from === 0);
      if (error) stop(`vote_tally_many를 부르지 못했어요(${error.message})`);
      if (from === 0) {
        if (count == null) stop("vote_tally_many의 전체 줄 수를 받지 못했어요");
        total = count;
      }
      rows.push(...data);
      if (data.length === 0) break;
      from += data.length;
    }
    if (rows.length !== total) stop(`투표 결과를 다 읽지 못했어요(${rows.length}/${total}줄)`);
    for (const r of rows) out.get(Number(r.nest_id))?.set(r.stock_id, Number(r.up) + Number(r.down));
  }
  return out;
}

// 둥지의 종목 줄 수 · 보이는 표가 0인 종목 수 · topUpBelow보다 적은 종목 수
function zeroStocks(world, ids, visible) {
  let zero = 0;
  let low = 0;
  let stocks = 0;
  for (const id of ids)
    for (const s of world.stocksOf.get(id) ?? []) {
      const n = visible.get(id)?.get(s.id) ?? 0;
      stocks++;
      if (n === 0) zero++;
      if (n < BACKFILL.topUpBelow) low++;
    }
  return { zero, low, stocks };
}

async function topUpVotes(supabase, world, opts, now) {
  const closed = world.nests
    .filter((n) => n.closed_at !== null || Date.parse(n.closes_at) <= now)
    .filter((n) => (world.stocksOf.get(n.id) ?? []).length > 0);
  const ids = closed.map((n) => n.id);
  const reader = connectPublic();
  const visible = await readVisibleVotes(reader, ids);
  const before = zeroStocks(world, ids, visible);
  console.log(
    `종목이 있는 닫힌 둥지 ${closed.length}개 · 종목 줄 ${before.stocks}개: 0표인 종목 ${before.zero}개 · ` +
      `보이는 표가 ${BACKFILL.topUpBelow}표보다 적은 종목 ${before.low}개`,
  );

  const itemsAll = closed
    .map((n) => {
      const endsAt =
        n.closed_at !== null && Date.parse(n.closed_at) < Date.parse(n.closes_at) ? n.closed_at : n.closes_at;
      const votes = planVoteTopUp(
        { id: n.id, openedAt: n.opened_at, endsAt, stocks: world.stocksOf.get(n.id) ?? [], sectors: [] },
        world.users,
        visible.get(n.id) ?? new Map(),
      );
      return { nest: n, endsAt, votes, stocks: new Set(votes.map((v) => v.stock_id)).size };
    })
    .filter((it) => it.votes.length > 0)
    .sort((a, b) => Date.parse(b.nest.opened_at) - Date.parse(a.nest.opened_at)); // 최근에 열린 둥지부터
  const items = itemsAll.slice(0, opts.limit);
  if (items.length < itemsAll.length) console.log(`이번에는 둥지 ${items.length}/${itemsAll.length}개만 채워요(--limit).`);
  const planned = items.reduce((acc, it) => acc + it.votes.length, 0);
  console.log(
    `표 채우기: 둥지 ${items.length}개 · 종목 ${items.reduce((acc, it) => acc + it.stocks, 0)}개 · 넣을 표 ${planned}` +
      (items.length > 0
        ? ` · 둥지마다 종목 ${spread(items.map((it) => it.stocks))}개 · 표 ${spread(items.map((it) => it.votes.length))}`
        : ""),
  );
  if (items.length > 0) {
    const perStock = items.flatMap((it) => {
      const per = new Map();
      for (const v of it.votes) per.set(v.stock_id, (per.get(v.stock_id) ?? 0) + 1);
      return [...per.values()];
    });
    console.log(`종목 하나에 더할 표: ${spread(perStock)} (가안 ${BACKFILL.topUpVotes.join("~")}표)`);
    const short = items.filter((it) => Date.parse(it.endsAt) - Date.parse(it.nest.opened_at) < BACKFILL.minOpenMs);
    for (const it of items.slice(0, 3))
      console.log(`  둥지 ${it.nest.id}(${day(it.nest.opened_at)} 열림): 종목 ${it.stocks}개 · 표 ${it.votes.length}`);
    if (short.length > 0)
      console.log(
        `  짧게 열려 처음 채우기가 비워 둔 둥지: ${short.map((it) => `${it.nest.id}(표 ${it.votes.length})`).join(", ")}`,
      );
  }
  if (opts.dryRun) return;

  const tally = { inserted: 0, skipped: {} };
  // 둥지 여럿을 묶어 1,000줄씩 넘겨요(crowd_vote는 줄마다 둥지를 봐요).
  await send(supabase, "crowd_vote", items.flatMap((it) => it.votes), tally, "표 채우기");
  const skipped = Object.entries(tally.skipped)
    .map(([code, n]) => `${code} ${n}`)
    .join(", ");
  console.log(`표를 넣었어요: 계획 ${planned} · 넣음 ${tally.inserted}${skipped ? ` · 건너뜀: ${skipped}` : ""}`);

  // 넣은 뒤 DB가 센 수로 다시 봐요
  const after = zeroStocks(world, ids, await readVisibleVotes(reader, ids));
  console.log(`넣은 뒤 다시 읽었어요: 닫힌 둥지의 종목 줄 ${after.stocks}개 가운데 아직 0표인 종목 ${after.zero}개`);
}

async function roomPeople(supabase, ids) {
  const people = new Map();
  for (let i = 0; i < ids.length; i += ROOM_INFO_MAX) {
    const { data, error } = await supabase.rpc("stock_room_info", {
      p_stock_ids: ids.slice(i, i + ROOM_INFO_MAX),
    });
    if (error) stop(`stock_room_info를 부르지 못했어요(${error.message})`);
    for (const r of data) people.set(r.stock_id, Number(r.people));
  }
  return people;
}

const HOST_IDS = new Set(HOST_ROOMS.map((r) => r.stockId));

async function fillRooms(supabase, world, opts, now) {
  const people = await roomPeople(supabase, world.roomIds);
  const rooms = world.roomIds.map((id) => {
    const s = world.stockById.get(id);
    return {
      id,
      lines: planRoom(
        { id, name: s.name, sector: world.sectorName.get(s.sector_id) ?? null },
        world.users,
        ROOM_BOOK,
        now,
        HOST_IDS.has(id) ? BACKFILL.hostRoomLines : BACKFILL.roomLines,
      ),
      filled: (people.get(id) ?? 0) >= (opts.topUpRooms ? ROOM_TOPUP_PEOPLE : 1),
    };
  });
  const todoAll = rooms.filter((r) => !r.filled && r.lines.length > 0);
  const todo = todoAll.slice(0, opts.limit);
  const lines = todo.reduce((acc, r) => acc + r.lines.length, 0);
  console.log(
    `종목방(둥지에 나온 종목 · 04 채팅방 목록) ${rooms.length}개: 채울 방 ${todoAll.length}개 · 이미 글이 있는 방 ${rooms.filter((r) => r.filled).length}개`,
  );
  if (todo.length < todoAll.length) console.log(`이번에는 ${todo.length}개만 채워요(--limit).`);
  console.log(
    `넣을 줄: 종목방 글 ${lines} · 방마다 ${spread(todo.map((r) => r.lines.length))}줄 · 글쓴이 ${spread(todo.map((r) => new Set(r.lines.map((l) => l.user_id)).size))}명`,
  );
  if (opts.dryRun) return;

  // 방이 반만 들어가지 않게 방을 통째로 묶어 1,000줄 안으로 넘겨요(한 번 부르기가 한 덩어리로 들어가요).
  const tally = { inserted: 0, skipped: {} };
  let batch = [];
  const flush = async () => {
    if (batch.length === 0) return;
    await send(supabase, "crowd_room_chat", batch, tally, "종목방");
    batch = [];
  };
  for (const room of todo) {
    if (batch.length + room.lines.length > BACKFILL.batch) await flush();
    batch.push(...room.lines);
  }
  await flush();
  const skipped = Object.entries(tally.skipped)
    .map(([code, n]) => `${code} ${n}`)
    .join(", ");
  const after = await roomPeople(supabase, todo.map((r) => r.id));
  console.log(
    `종목방에 넣었어요: 글 ${tally.inserted}${skipped ? `(건너뜀: ${skipped})` : ""} · ` +
      `DB가 센 글쓴이가 있는 방 ${[...after.values()].filter((n) => n > 0).length}/${todo.length}개`,
  );
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const supabase = connect();
  const now = Date.now();
  const world = await readWorld(supabase);
  console.log(`가상 이용자 ${world.users.length}명 · 둥지 ${world.nests.length}개를 읽었어요.`);
  if (opts.topUpVotes) await topUpVotes(supabase, world, opts, now);
  else if (opts.topUpRooms) await fillRooms(supabase, world, opts, now);
  else {
    if (opts.only !== "rooms") await fillNests(supabase, world, opts, now);
    if (opts.only !== "nests") await fillRooms(supabase, world, opts, now);
  }
  if (!opts.dryRun && opts.only !== "rooms") await syncViews(supabase, world);
  console.log(opts.dryRun ? "보기만 했어요. DB에는 아무것도 넣지 않았어요." : "끝났어요.");
}

// 조회수(DB 변경 38번, 12/10): 둥지에 투표 · 채팅 · 모이 · 하트 · 스크랩을 남긴 사람을 '본 사람'으로 남겨요(한 사람 1번).
// 38번 전이면(함수 없음) 건너뛰어요. 수는 지어 넣지 않고 nest_views 줄을 SQL이 세요.
async function syncViews(supabase, world) {
  const ids = world.nests.map((n) => n.id);
  let added = 0;
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase.rpc("nest_views_from_activity", { p_nest_ids: ids.slice(i, i + 100) });
    if (error) {
      console.log(`조회수 맞추기는 건너뛰었어요(${error.message}).`);
      return;
    }
    added += Number(data ?? 0);
  }
  console.log(`조회수: 활동한 사람을 본 사람으로 ${added}줄 더했어요.`);
}

main().catch((err) => stop(err instanceof Error ? err.message : String(err)));
