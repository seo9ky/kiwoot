import { NextResponse, type NextRequest } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { parseNestId } from "@/lib/room";
import { THUMBNAIL_MAX } from "@/lib/stories";

// 08 둥지 보관함 카드의 원 안 그림(12/10). 카드에 그림 글을 실어 보내면 보관함 페이지가 4MB가 넘어서,
// 카드는 <img src="/nest-thumb/<id>">로 따로 받아요. 브라우저 · Vercel이 하루 동안 기억해요.
// 그림은 nests.thumbnail_svg(report/thumbnail.py가 넣음) 그대로예요. 모양이 이상하거나 없으면 빈 그림이라 회색 원이 보여요.
// <img>로 그리면 그림 안 스크립트가 돌지 않아요. 주소를 바로 열어도 돌지 않게 CSP로 막아요.
const EMPTY = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>';

export async function GET(
  _request: NextRequest,
  ctx: RouteContext<"/nest-thumb/[id]">,
) {
  const { id } = await ctx.params;
  const nestId = parseNestId(id);
  let svg = EMPTY;
  if (nestId !== null) {
    const db = getSupabase();
    const res = db
      ? await db
          .from("nests")
          .select("thumbnail_svg")
          .eq("id", nestId)
          .maybeSingle<{ thumbnail_svg: string | null }>()
      : null;
    const s = res?.data?.thumbnail_svg?.trim();
    if (s && s.startsWith("<svg") && s.length <= THUMBNAIL_MAX) svg = s;
  }
  return new NextResponse(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control":
        "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800",
      "Content-Security-Policy":
        "default-src 'none'; style-src 'unsafe-inline'; img-src data:",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
