import { NextResponse, type NextRequest } from "next/server";
import { SEEN_COOKIE } from "@/lib/seen";

// 이 브라우저의 '들어가 봄'(쿠키 kiwoot_seen)을 지우고 04 커뮤니티 탭으로 가요(12/7 석이 요청).
// 그러면 04 스토리 원과 08 · 14 카드의 원이 모두 다시 보라색 한 바퀴예요. 리허설 · 시연 전에
// 시연할 브라우저(카카오톡에서 보면 카카오톡 안)에서 https://kiwoot.vercel.app/reset-seen 을 한 번 열어요.
// 이 브라우저의 쿠키만 지워요. DB와 다른 사람의 기록은 건드리지 않아요.
export function GET(request: NextRequest) {
  // request.url을 읽어서 빌드 때 미리 만들어 두지 않고 열 때마다 돌아요(Cache Components).
  const res = NextResponse.redirect(new URL("/community", request.url), 303);
  // 쓸 때와 같은 path로 지워야 브라우저가 같은 쿠키로 알아봐요(lib/seen.ts의 seenCookieLine).
  res.cookies.set(SEEN_COOKIE, "", { path: "/", maxAge: 0, sameSite: "lax" });
  res.headers.set("Cache-Control", "no-store");
  return res;
}
