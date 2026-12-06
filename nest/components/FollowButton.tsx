"use client";

import { useEffect, useState } from "react";

// 05 게시물의 '팔로우'(피그마 05-7 · 05-8 · 05-9 · 05-10). 이 브라우저에만 남기고 DB에는 쓰지 않아요.
// 실제 알림은 보내지 않아요. 토스트 문구는 가안이에요.
const KEY = "kiwoot-follow-kimusae";

export function FollowButton() {
  const [following, setFollowing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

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

  // 팔로잉을 누르면 먼저 묻고(05-9), 확인하면 취소해요.
  function press() {
    if (following) setConfirming(true);
    else set(true);
  }

  function set(next: boolean) {
    setConfirming(false);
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
        onClick={press}
        className={`shrink-0 rounded-[16px] border px-[12px] py-[6px] text-[14px] leading-[19px] font-medium ${
          following
            ? "border-[#dcdce3] text-[#888]"
            : "border-[#2d82fb] text-[#2d82fb]"
        }`}
      >
        {following ? "팔로잉" : "팔로우"}
      </button>
      {confirming && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 px-[48px]"
          onClick={() => setConfirming(false)}
        >
          <div
            role="alertdialog"
            aria-modal
            aria-labelledby="follow-cancel-title"
            className="flex w-full max-w-[344px] flex-col rounded-[26px] bg-white px-[24px] pt-[28px] pb-[24px] tracking-normal"
            onClick={(e) => e.stopPropagation()}
          >
            <p
              id="follow-cancel-title"
              className="text-[22px] leading-[30px] font-bold text-[#222]"
            >
              팔로우를 취소할까요?
            </p>
            <p className="mt-[10px] text-[16px] leading-[23px] text-[#666]">
              팔로우를 취소하면 더 이상 새 소식을 알 수 없어요.
            </p>
            <div className="mt-[24px] flex gap-[8px]">
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="h-[52px] w-[96px] rounded-[16px] bg-[#ececf0] text-[16px] leading-[22px] font-bold text-[#222]"
              >
                취소
              </button>
              <button
                type="button"
                onClick={() => set(false)}
                className="h-[52px] flex-1 rounded-[16px] bg-[#001e5a] text-[16px] leading-[22px] font-bold text-white"
              >
                확인
              </button>
            </div>
          </div>
        </div>
      )}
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
