"use client";

import { useRouter } from "next/navigation";
import { goBack } from "@/lib/nav-history";

// 키웃키웃 화면 머리 줄 규격(12/10 석이 요청: 화면마다 제목 · 양옆 버튼 자리를 같게).
// 높이 44px, 왼쪽 여백 15px · 오른쪽 18.5px(03 · 04 머리 줄과 같음), 뒤로 그림 30px, 가운데 제목은 줄의 한가운데.
// 05 · 07 · 08 · 키무새 프로필 · 원문 · 공시 · 종목방 · 프로필 홈이 이 규격을 써요.
export const HEADER_ROW =
  "relative flex h-[44px] shrink-0 items-center justify-between pr-[18.5px] pl-[15px]";
export const HEADER_TITLE =
  "pointer-events-none absolute top-1/2 left-1/2 max-w-[60%] -translate-x-1/2 -translate-y-1/2 truncate text-[17px] leading-[22px] font-bold text-[#222]";

// 뒤로: href가 있으면 그 주소로, onClick이 있으면 그것을, 둘 다 없으면 앱 안에서 왔던 화면(없으면 04)으로.
// 그림은 30px 그대로 두고 누르는 범위만 44px로 넓혀요.
export function BackButton({
  href,
  onClick,
  label = "뒤로",
}: {
  href?: string;
  onClick?: () => void;
  label?: string;
}) {
  const router = useRouter();
  return (
    <button
      type="button"
      aria-label={label}
      onClick={
        onClick ?? (() => (href ? router.push(href) : goBack(router, "/community")))
      }
      className="relative size-[30px] shrink-0 after:absolute after:-inset-[7px] after:content-['']"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/figma/04/icon-back.svg" alt="" className="size-[30px]" />
    </button>
  );
}
