import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { readCrowd, readCrowdSettings } from "@/lib/crowd/run";
import { roomPresenceOf } from "@/lib/crowd/engine";
import { engineProfileOf } from "@/lib/crowd/personas";
import { CROWD_PERSONAS } from "@/lib/crowd/personas-data";

// 종목방 '지금 참여중'(12/10 저녁 석이 요청, DB 변경 49번).
// 화면이 종목방 사람 수를 읽기 전에 이 주소에 방 목록을 보내요. 서버는 그 방에 그 분(minute)에 들어와 있는
// 가상 이용자(engine.ts의 roomPresenceOf)를 DB crowd_room_seen()에 남기고, 사람 수는 stock_room_info()가 SQL로 세요.
// 방마다 1분에 한 번만 남겨요(이 서버 함수가 살아 있는 동안 기억). 가상 이용자 활동 엔진이 꺼져 있으면 남기지 않아요.
// 받는 것은 종목 id 목록뿐이고, 이용자 · 채팅 내용은 받지 않아요. 아무것도 돌려주지 않아요(수는 화면이 DB에서 읽어요).

const MAX_IDS = 20;
const ID = /^[A-Za-z0-9._-]{1,16}$/;
const marked = new Map<string, number>(); // 종목 id → 마지막으로 남긴 분
let crowdOn: { on: boolean; at: number } | null = null;

async function engineOn(admin: NonNullable<ReturnType<typeof getSupabaseAdmin>>): Promise<boolean> {
  if (crowdOn && Date.now() - crowdOn.at < 60_000) return crowdOn.on;
  const read = await readCrowdSettings(admin);
  crowdOn = { on: read?.settings.on === true, at: Date.now() };
  return crowdOn.on;
}

export async function POST(request: Request) {
  let ids: string[] = [];
  try {
    const body = (await request.json()) as { ids?: unknown };
    if (Array.isArray(body.ids)) ids = body.ids.filter((x): x is string => typeof x === "string" && ID.test(x));
  } catch {
    return new Response(null, { status: 400 });
  }
  ids = [...new Set(ids)].slice(0, MAX_IDS);
  const admin = getSupabaseAdmin();
  if (!admin || ids.length === 0) return new Response(null, { status: 204 });
  if (!(await engineOn(admin))) return new Response(null, { status: 204 });

  const minute = Math.floor(Date.now() / 60_000);
  const todo = ids.filter((id) => marked.get(id) !== minute);
  if (todo.length === 0) return new Response(null, { status: 204 });
  const crowd = await readCrowd(admin);
  if (!crowd) return new Response(null, { status: 204 });
  const profileOf = (u: string) => engineProfileOf(CROWD_PERSONAS, u);

  await Promise.all(
    todo.map(async (id) => {
      const present = roomPresenceOf(id, crowd.users, minute, profileOf);
      const { error } = await admin.rpc("crowd_room_seen", { p_stock_id: id, p_user_ids: present });
      if (!error) marked.set(id, minute);
    }),
  );
  return new Response(null, { status: 204 });
}
