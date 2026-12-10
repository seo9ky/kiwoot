import { timingSafeEqual } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { runTick } from "@/lib/crowd/run";

// 가상 이용자 활동 엔진의 한 바퀴(시연 커뮤니티 채우기 기획서 3절).
// Vercel 예약 실행(vercel.json의 crons, 1분마다)만 불러요. 예약 실행은 'Authorization: Bearer <CRON_SECRET>'을 붙여 와요.
// CRON_SECRET이 없으면 아무도 부를 수 없어요. 엔진을 켜고 끄는 것은 운영자 화면이에요(설정 'crowd').
// 한 바퀴는 50초 동안 활동을 흩어 넣어요.

export const maxDuration = 60;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const got = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function GET(request: Request) {
  if (!authorized(request)) return new Response("unauthorized", { status: 401 });
  const admin = getSupabaseAdmin();
  if (!admin) return Response.json({ ran: false, reason: "no_config" });
  const result = await runTick(admin);
  return Response.json(result);
}
