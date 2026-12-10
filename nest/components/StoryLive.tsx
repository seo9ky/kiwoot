"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";
import { getSupabaseBrowser } from "@/lib/supabase-browser";

// 04 스토리 줄을 실시간으로(12/8 석이). 새 발언에서 섹터가 나오면 report/watch.py가 사람 확인 없이 둥지를 열어요.
// 이 화면은 10초마다 DB의 둥지 상태를 가볍게 읽고, 바뀌었으면 화면을 다시 받아요(router.refresh).
// 새 둥지는 맨 왼쪽에 '뿅' 생기고, 있던 스토리는 오른쪽으로 밀려나요(StoryRowMotion).

const POLL_MS = 10_000;
/** 마우스로 이만큼(px) 옆으로 움직여야 스토리 줄 끌기로 봐요(그 아래는 누르기). */
const DRAG_MIN = 8;

// 바뀜을 알아보는 표: 최근에 열린 50개(스토리 줄은 열린 둥지 전부라 넉넉히, 12/10)의 번호 · 닫힘, 그 둥지들의 섹터 줄 수, 그림이 있는 둥지 수.
// 둥지는 열린 뒤 섹터 · 그림이 조금 늦게 채워져서(watch.py: 열기 → 채우기 → 그림), 그것도 같이 봐요.
async function readSignature(): Promise<string | null> {
  const db = getSupabaseBrowser();
  if (!db) return null;
  const top = await db
    .from("nests")
    .select("id, closed_at")
    .order("opened_at", { ascending: false })
    .limit(50)
    .returns<{ id: number; closed_at: string | null }[]>();
  if (top.error || !top.data) return null;
  const ids = top.data.map((n) => n.id);
  if (ids.length === 0) return "";
  const [sectors, thumbs] = await Promise.all([
    db
      .from("nest_sectors")
      .select("nest_id", { count: "exact", head: true })
      .in("nest_id", ids),
    db
      .from("nests")
      .select("id", { count: "exact", head: true })
      .in("id", ids)
      .not("thumbnail_svg", "is", null),
  ]);
  if (sectors.error || thumbs.error) return null;
  const rows = top.data.map((n) => `${n.id}${n.closed_at ? "c" : "o"}`);
  return `${rows.join(",")}|${sectors.count ?? 0}|${thumbs.count ?? 0}`;
}

// 보이지 않는 부분: 바뀌면 화면을 다시 받아요. 탭이 가려져 있으면 쉬고, 다시 보이면 바로 한 번 봐요.
export function StoryRefresh() {
  const router = useRouter();
  const last = useRef<string | null>(null);
  useEffect(() => {
    let alive = true;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      const sig = await readSignature();
      if (!alive || sig === null) return;
      // 처음 읽은 값은 기준으로만 둬요.
      if (last.current !== null && last.current !== sig) router.refresh();
      last.current = sig;
    };
    void check();
    const timer = setInterval(check, POLL_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [router]);
  return null;
}

// 스토리 줄 상자. 안의 스토리(data-story)가 새로 생기면 '뿅' 나타나고, 있던 것은 새 자리로 미끄러져요(FLIP).
// 처음 그릴 때는 움직이지 않아요. 움직임 줄이기를 켠 기기에서는 바로 바뀌어요.
export function StoryRowMotion({
  className,
  children,
}: {
  className: string;
  children: React.ReactNode;
}) {
  const row = useRef<HTMLDivElement>(null);
  const prev = useRef<Map<string, number> | null>(null);

  useLayoutEffect(() => {
    const el = row.current;
    if (!el) return;
    const items = [...el.querySelectorAll<HTMLElement>("[data-story]")];
    const now = new Map(items.map((i) => [i.dataset.story!, i.offsetLeft]));
    const before = prev.current;
    prev.current = now;
    if (!before) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let added = false;
    for (const item of items) {
      const key = item.dataset.story!;
      const was = before.get(key);
      if (was === undefined) {
        added = true;
        item.animate(
          [
            { transform: "scale(0.2)", opacity: 0 },
            { transform: "scale(1.12)", opacity: 1, offset: 0.6 },
            { transform: "scale(1)", opacity: 1 },
          ],
          { duration: 520, easing: "cubic-bezier(.2,.8,.3,1)" },
        );
        continue;
      }
      const dx = was - now.get(key)!;
      if (dx !== 0) {
        item.animate(
          [{ transform: `translateX(${dx}px)` }, { transform: "translateX(0)" }],
          { duration: 420, easing: "cubic-bezier(.2,.8,.3,1)" },
        );
      }
    }
    // 새 둥지가 생기면 줄을 맨 왼쪽으로 돌려 보여 줘요.
    if (added && el.scrollLeft > 0) el.scrollTo({ left: 0, behavior: "smooth" });
  });

  // 04에 들어올 때마다 줄을 맨 왼쪽(가장 최근에 열린 둥지)부터 보여 줘요(12/11 석이 요청).
  // 이 앱은 다른 화면으로 가도 04를 지우지 않고 숨겨만 둬요(next.config.ts의 cacheComponents, React의 Activity).
  // 그래서 줄을 옆으로 밀어 둔 채 둥지나 다른 탭에 다녀오면 밀어 둔 자리에서 시작했어요.
  // 숨길 때(정리)와 다시 보일 때(효과) 두 번 모두 맨 왼쪽으로 돌려요. 화면을 보는 동안의 새로 받기
  // (router.refresh)에는 이 효과가 다시 돌지 않아서, 밀어 보던 자리는 그대로예요.
  useLayoutEffect(() => {
    const el = row.current;
    if (!el) return;
    el.scrollLeft = 0;
    // 브라우저가 화면을 통째로 되살릴 때(뒤로 가기 캐시)도 같아요.
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) el.scrollLeft = 0;
    };
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("pageshow", onPageShow);
      el.scrollLeft = 0;
    };
  }, []);

  // 마우스로 잡아 옆으로 끌기(12/9 동동 요청). 손가락 · 트랙패드는 브라우저의 가로 스크롤 그대로예요.
  // 8px 넘게 움직여야 끌기로 보고, 끈 뒤에는 그 스토리의 링크가 눌리지 않게 막아요.
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    let startX = 0;
    let startLeft = 0;
    let down = false;
    let dragged = false;

    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      down = true;
      dragged = false;
      startX = e.clientX;
      startLeft = el.scrollLeft;
    };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      const dx = e.clientX - startX;
      if (!dragged && Math.abs(dx) < DRAG_MIN) return;
      dragged = true;
      el.style.cursor = "grabbing";
      el.scrollLeft = startLeft - dx;
    };
    const onUp = () => {
      down = false;
      el.style.cursor = "";
    };
    const onClick = (e: MouseEvent) => {
      if (!dragged) return;
      dragged = false;
      e.preventDefault();
      e.stopPropagation();
    };
    // 링크 · 그림을 잡으면 브라우저가 '끌어다 놓기'를 시작해 끌기가 끊겨요.
    const onDragStart = (e: DragEvent) => e.preventDefault();

    el.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    el.addEventListener("click", onClick, true);
    el.addEventListener("dragstart", onDragStart);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      el.removeEventListener("click", onClick, true);
      el.removeEventListener("dragstart", onDragStart);
    };
  }, []);

  return (
    <div ref={row} className={`${className} select-none [@media(hover:hover)]:cursor-grab`}>
      {children}
    </div>
  );
}
