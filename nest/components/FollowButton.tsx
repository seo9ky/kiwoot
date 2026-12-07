"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { storageGet, storageSet } from "@/lib/safe-storage";

// 05 게시물의 '팔로우'(피그마 05-7 · 05-8 · 05-9 · 05-10). 이 브라우저에만 남기고 DB에는 쓰지 않아요.
// 알림은 보내지 않아서, 소식을 받는다는 말은 쓰지 않아요. 문구는 가안이에요.
const KEY = "kiwoot-follow-kimusae";
const EVENT = "kiwoot:follow";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

// 서버에서는 모르니 null. 그동안 버튼을 숨겨 '팔로우 → 팔로잉'으로 바뀌어 보이지 않게 해요.
function useFollowing(): boolean | null {
  return useSyncExternalStore(
    subscribe,
    () => storageGet(KEY) === "1",
    () => null,
  );
}

export function FollowButton() {
  const following = useFollowing();
  const [toast, setToast] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!confirming) return;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setConfirming(false);
      buttonRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirming]);

  function close() {
    setConfirming(false);
    buttonRef.current?.focus();
  }

  // 팔로잉을 누르면 먼저 묻고(05-9), 확인하면 취소해요.
  function press() {
    if (following) setConfirming(true);
    else set(true);
  }

  function set(next: boolean) {
    close();
    if (!storageSet(KEY, next ? "1" : "0")) {
      setToast("이 브라우저에서는 팔로우를 남기지 못해요");
      return;
    }
    window.dispatchEvent(new Event(EVENT));
    setToast(
      next
        ? "팔로우했어요 · 이 기기에만 남아요 (가안)"
        : "팔로우를 취소했어요 (가안)",
    );
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={press}
        aria-pressed={following ?? false}
        className={`relative shrink-0 rounded-[16px] border px-[12px] py-[6px] text-[14px] leading-[19px] font-medium after:absolute after:inset-x-0 after:-inset-y-[7px] after:content-[''] ${
          following === null ? "invisible" : ""
        } ${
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
          onClick={close}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="follow-cancel-title"
            aria-describedby="follow-cancel-desc"
            className="flex w-full max-w-[344px] flex-col rounded-[26px] bg-white px-[24px] pt-[28px] pb-[24px] tracking-normal"
            onClick={(e) => e.stopPropagation()}
          >
            <p
              id="follow-cancel-title"
              className="text-[22px] leading-[30px] font-bold text-[#222]"
            >
              팔로우를 취소할까요?
            </p>
            <p
              id="follow-cancel-desc"
              className="mt-[10px] text-[16px] leading-[23px] text-[#666]"
            >
              이 기기에 남긴 팔로우 표시를 지워요.
              <span className="text-[12px] text-[#999]"> (가안)</span>
            </p>
            <div className="mt-[24px] flex gap-[8px]">
              <button
                ref={cancelRef}
                type="button"
                onClick={close}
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
