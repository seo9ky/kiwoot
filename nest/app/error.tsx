"use client";

import Link from "next/link";
import { useEffect } from "react";

// 화면을 그리다 문제가 생겼을 때 보여 줘요(Next 기본 영어 화면 대신). 맨 위 틀(layout) 안에서 그려요.
// '다시 시도'는 그 화면을 서버에서 다시 받아 그려요(Next 16.5의 retry).
export default function ErrorScreen({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-dvh flex-1 flex-col items-center justify-center bg-[#f4f1ff] px-[32px] pb-[calc(env(safe-area-inset-bottom)+48px)] pt-[env(safe-area-inset-top)] text-center tracking-[-0.02em]">
      <h1 className="text-[22px] font-bold leading-[1.3] text-[#222]">
        잠시 문제가 생겼어요
      </h1>
      <p className="mt-[10px] text-[16px] leading-[1.5] text-[#666]">
        화면을 불러오지 못했어요.
        <br />
        잠시 뒤 다시 시도해 주세요.
      </p>
      <div className="mt-[28px] flex w-full max-w-[300px] flex-col gap-[10px]">
        <button
          type="button"
          onClick={() => retry()}
          className="flex h-[50px] items-center justify-center rounded-[14px] bg-[#001e5a] text-[16px] font-bold leading-[21px] text-white"
        >
          다시 시도
        </button>
        <Link
          href="/community"
          className="flex h-[50px] items-center justify-center rounded-[14px] bg-white text-[16px] font-medium leading-[21px] text-[#555]"
        >
          커뮤니티로 가기
        </Link>
      </div>
    </main>
  );
}
