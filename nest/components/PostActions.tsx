"use client";

import { useEffect, useState } from "react";
import { ensureSignedIn, getSupabaseBrowser } from "@/lib/supabase-browser";
import { readScraps, setScrap } from "@/lib/marks";

// 05 · 07 키무새 게시물 아래 줄: 하트(게시물 공감)와 스크랩(12/7 석이 요청).
// 게시물 공감은 하트, 채팅 공감은 모이예요.
// - 하트: DB(nest_likes, DB 변경 22번)에 한 사람 1번, 다시 누르면 취소. 열린 둥지에서만 누르고, 닫힌 둥지는 수만 보여요.
//   수는 DB가 센 값만 써요(nest_like_info). 못 읽으면 수를 빼요.
// - 스크랩: 08 카드의 알과 같은 표시예요(이 브라우저에만 남아요, lib/marks.ts). 09 '스크랩한 둥지만'에 들어가요.

const FAIL: Record<string, string> = {
  closed: "닫힌 둥지에는 하트를 누를 수 없어요.",
  too_many: "하트를 너무 빨리 누르고 있어요. 1분 뒤에 다시 해 주세요.",
  not_signed_in: "로그인이 풀렸어요. 화면을 새로 열어 주세요.",
};
const LIKE_FAIL = "하트를 누르지 못했어요. 잠시 뒤 다시 해 주세요.";

function Heart({ on }: { on: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-[22px]">
      <path
        d="M12 20.3s-7.6-4.6-8.9-9.6C2.3 7.5 4.3 4.6 7.4 4.6c1.9 0 3.5 1 4.6 2.6 1.1-1.6 2.7-2.6 4.6-2.6 3.1 0 5.1 2.9 4.3 6.1-1.3 5-8.9 9.6-8.9 9.6Z"
        fill={on ? "#ff4d6d" : "none"}
        stroke={on ? "#ff4d6d" : "#999"}
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Bookmark({ on }: { on: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-[22px]">
      <path
        d="M6.5 3.8h11a.9.9 0 0 1 .9.9v15.2a.4.4 0 0 1-.65.3L12 15.9l-5.75 4.3a.4.4 0 0 1-.65-.3V4.7a.9.9 0 0 1 .9-.9Z"
        fill={on ? "#6a42de" : "none"}
        stroke={on ? "#6a42de" : "#999"}
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PostActions({
  nestId,
  open,
}: {
  nestId: number;
  open: boolean;
}) {
  const [likes, setLikes] = useState<number | null>(null);
  const [liked, setLiked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [scrapped, setScrapped] = useState<boolean | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setScrapped(readScraps().includes(nestId)), 0);
    return () => clearTimeout(t);
  }, [nestId]);

  useEffect(() => {
    const db = getSupabaseBrowser();
    if (!db) return;
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await db.rpc("nest_like_info", {
          p_nest_id: nestId,
        });
        const row = (data ?? [])[0] as
          { likes: number; mine: boolean } | undefined;
        if (cancelled || error || !row) return;
        setLikes(Number(row.likes));
        setLiked(Boolean(row.mine));
      } catch {
        // 못 읽으면 수를 빼요.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [nestId]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2000);
    return () => clearTimeout(t);
  }, [toast]);

  async function pressLike() {
    if (busy) return;
    if (!open) {
      setToast(FAIL.closed);
      return;
    }
    const db = getSupabaseBrowser();
    if (!db) {
      setToast(LIKE_FAIL);
      return;
    }
    setBusy(true);
    try {
      const token = await ensureSignedIn(db);
      if (!token) {
        setToast(LIKE_FAIL);
        return;
      }
      const next = !liked;
      const { data, error } = await db.rpc("set_nest_like", {
        p_nest_id: nestId,
        p_on: next,
      });
      const res = data as {
        ok: boolean;
        code?: string;
        liked?: boolean;
        likes?: number;
      } | null;
      if (error || !res) {
        setToast(LIKE_FAIL);
        return;
      }
      if (!res.ok) {
        setToast(FAIL[res.code ?? ""] ?? LIKE_FAIL);
        return;
      }
      setLiked(Boolean(res.liked));
      if (typeof res.likes === "number" || typeof res.likes === "string")
        setLikes(Number(res.likes));
    } catch {
      setToast(LIKE_FAIL);
    } finally {
      setBusy(false);
    }
  }

  function pressScrap() {
    const next = !scrapped;
    setScrap(readScraps(), nestId, next);
    setScrapped(next);
    setToast(
      next
        ? "스크랩했어요. 둥지 목록에서 모아 볼 수 있어요."
        : "스크랩을 취소했어요.",
    );
  }

  return (
    <>
      <div className="mt-[4px] flex items-center justify-between">
        <button
          type="button"
          onClick={pressLike}
          aria-pressed={liked}
          aria-label={`하트${likes !== null ? ` ${likes.toLocaleString("ko-KR")}` : ""}`}
          disabled={busy}
          className="relative -ml-[2px] flex items-center gap-[4px] text-[15px] leading-[20px] text-[#999] after:absolute after:-inset-[10px] after:content-[''] active:opacity-70"
        >
          <Heart on={liked} />
          {likes !== null && (
            <span aria-hidden className={liked ? "text-[#ff4d6d]" : ""}>
              {likes.toLocaleString("ko-KR")}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={pressScrap}
          aria-pressed={scrapped ?? false}
          aria-label="스크랩"
          className={`relative -mr-[2px] after:absolute after:-inset-[10px] after:content-[''] active:opacity-70 ${
            scrapped === null ? "invisible" : ""
          }`}
        >
          <Bookmark on={Boolean(scrapped)} />
        </button>
      </div>
      {toast && (
        <p
          role="status"
          className="fixed bottom-[calc(env(safe-area-inset-bottom)+104px)] left-1/2 z-[70] flex w-[calc(100%-48px)] max-w-[392px] -translate-x-1/2 items-center justify-center rounded-[24px] bg-[#222]/90 px-[20px] py-[14px] text-center text-[15px] leading-[18px] font-medium text-white shadow-[0px_4px_16px_0px_rgba(0,0,0,0.12)]"
        >
          {toast}
        </p>
      )}
    </>
  );
}
