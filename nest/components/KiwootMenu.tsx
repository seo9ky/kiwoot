"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

// 키웃키웃 화면(05 · 07 · 08 · 키무새 프로필) 머리 줄 오른쪽 끝의 더보기(점 세 개)(12/10 석이 요청, 피그마에 없음 · 가안).
// 12/9까지는 모양만 있었어요. 누르면 아래로 작은 메뉴가 열려요(08 필터 목록 · 05 정렬 메뉴와 같은 모양).
// 키웃키웃 안의 다른 화면으로 가는 길과 '링크 복사'뿐이에요. 지금 보고 있는 화면은 보라 글씨로 표시하고 누르지 않아요.
// 링크 복사는 지금 주소를 이 기기의 클립보드에 넣을 뿐, 어디에도 보내지 않아요.
const ITEMS = [
  { href: "/community", label: "커뮤니티 홈" },
  { href: "/nests", label: "둥지 보관함" },
  { href: "/profile", label: "내 프로필" },
  // '키무새 프로필'은 12/10 석이 요청으로 뺐어요. 키무새 프로필은 게시물 작성자 줄에서 들어가요.
] as const;

export function KiwootMenu() {
  // 지금 주소는 메뉴를 열 때 읽어요(usePathname은 둥지 화면의 미리 그리기를 막아요, 12/10 빌드 실패).
  const [pathname, setPathname] = useState<string | null>(null);
  const [show, setShow] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!show) return;
    const onDown = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setShow(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShow(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [show]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2000);
    return () => clearTimeout(t);
  }, [toast]);

  async function copyLink() {
    setShow(false);
    try {
      await navigator.clipboard.writeText(window.location.href);
      setToast("링크를 복사했어요");
    } catch {
      setToast("링크를 복사하지 못했어요");
    }
  }

  const item =
    "flex w-full items-center rounded-[10px] px-[12px] py-[10px] text-left text-[14px] leading-[1.2]";

  return (
    <div ref={boxRef} className="relative flex shrink-0">
      <button
        ref={buttonRef}
        type="button"
        aria-label="키웃키웃 메뉴"
        aria-haspopup="menu"
        aria-expanded={show}
        onClick={() => {
          setPathname(window.location.pathname);
          setShow((v) => !v);
        }}
        className="relative flex h-[30px] w-[15px] flex-col items-center justify-center gap-[5px] after:absolute after:-inset-[8px] after:content-[''] active:opacity-70"
      >
        <i className="size-[4px] rounded-full bg-[#333]" />
        <i className="size-[4px] rounded-full bg-[#333]" />
        <i className="size-[4px] rounded-full bg-[#333]" />
      </button>
      {show && (
        <div
          role="menu"
          aria-label="키웃키웃 메뉴"
          className="absolute top-[38px] right-[-6px] z-[60] flex w-[168px] flex-col gap-[2px] rounded-[16px] border border-solid border-[#e6e0fb] bg-white p-[6px] shadow-[0px_6px_20px_0px_rgba(106,66,222,0.14)]"
        >
          {ITEMS.map((it) => {
            const here = pathname === it.href;
            return here ? (
              <span
                key={it.href}
                role="menuitem"
                aria-disabled
                aria-current="page"
                className={`${item} bg-[#f4f1ff] font-bold text-[#6a42de]`}
              >
                {it.label}
              </span>
            ) : (
              <Link
                key={it.href}
                href={it.href}
                role="menuitem"
                onClick={() => setShow(false)}
                className={`${item} font-medium text-[#222] active:bg-[#f4f1ff]`}
              >
                {it.label}
              </Link>
            );
          })}
          <i aria-hidden className="mx-[8px] my-[2px] h-px bg-[#eeeaf9]" />
          <button
            type="button"
            role="menuitem"
            onClick={copyLink}
            className={`${item} font-medium text-[#222] active:bg-[#f4f1ff]`}
          >
            링크 복사
          </button>
        </div>
      )}
      {toast && (
        <p
          role="status"
          className="fixed top-1/2 left-1/2 z-[70] w-max max-w-[calc(100%-48px)] -translate-x-1/2 -translate-y-1/2 rounded-[24px] bg-[#222]/60 px-[24px] py-[14px] text-center text-[15px] leading-[18px] font-medium whitespace-nowrap text-white shadow-[0px_4px_16px_0px_rgba(0,0,0,0.12)] backdrop-blur-[3px]"
        >
          {toast}
        </p>
      )}
    </div>
  );
}
