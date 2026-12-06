"use client";

import { useEffect, useState } from "react";

// 05 게시물의 '팔로우'(피그마 05-7 · 05-8 · 05-10). 이 브라우저에만 남기고 DB에는 쓰지 않아요.
// 실제 알림은 보내지 않아요. 토스트 문구는 가안이에요.
const KEY = "kiwoot-follow-kimusae";

export function FollowButton() {
  const [following, setFollowing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(
      () => setFollowing(window.localStorage.getItem(KEY) === "1"),
      0,
    );
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2000);
    return () => clearTimeout(t);
  }, [toast]);

  function toggle() {
    const next = !following;
    setFollowing(next);
    window.localStorage.setItem(KEY, next ? "1" : "0");
    setToast(
      next
        ? "오늘부터 새 소식을 받아볼 수 있어요."
        : "더 이상 새 소식을 알 수 없어요.",
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={toggle}
        className={`shrink-0 rounded-[16px] border px-[12px] py-[6px] text-[14px] leading-[19px] font-medium ${
          following
            ? "border-[#dcdce3] text-[#888]"
            : "border-[#2d82fb] text-[#2d82fb]"
        }`}
      >
        {following ? "팔로잉" : "팔로우"}
      </button>
      {toast && (
        <p
          role="status"
          className="fixed top-[calc(env(safe-area-inset-top)+56px)] left-1/2 z-[70] w-max max-w-[400px] -translate-x-1/2 rounded-[22px] bg-[#222]/90 px-[16px] py-[10px] text-[14px] text-white"
        >
          {toast}
        </p>
      )}
    </>
  );
}
