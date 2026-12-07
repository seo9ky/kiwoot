"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { markInAppNavigation } from "@/lib/nav-history";

// 앱 안에서 화면을 옮기면 이 탭에 남겨요(lib/nav-history.ts). 화면의 뒤로 버튼(goBack)은 이 기록이
// 있을 때만 브라우저 뒤로를 쓰고, 주소로 바로 들어온 탭에서는 정해 둔 화면으로 가요.
// 처음 연 화면은 세지 않아요(경로가 처음과 달라졌을 때부터 남겨요).
export function NavTracker() {
  const pathname = usePathname();
  const first = useRef(pathname);
  useEffect(() => {
    if (pathname !== first.current) markInAppNavigation();
  }, [pathname]);
  return null;
}
