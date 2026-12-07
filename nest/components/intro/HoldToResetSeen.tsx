"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { seenClearLine } from "@/lib/seen";

// 01 '설정' 아이콘을 1초쯤 길게 누르면 이 브라우저(홈 화면 웹 앱이면 그 웹 앱)의 '들어가 봄'을 지워요
// (12/7 석이 요청). 웹 앱은 사파리와 쿠키를 따로 쓰고 주소창이 없어 /reset-seen을 열 수 없어서 둔 숨은 장치예요.
// 그냥 누르면 아무 일도 없고, 화면 모양도 그대로예요. 지우면 안내가 한 줄 잠깐 떠요.
const HOLD_MS = 900;
const NOTICE_MS = 1800;

export function HoldToResetSeen({
  style,
  children,
}: {
  style: CSSProperties;
  children: ReactNode;
}) {
  const timer = useRef<number | undefined>(undefined);
  const [notice, setNotice] = useState(false);

  const stop = () => {
    if (timer.current !== undefined) window.clearTimeout(timer.current);
    timer.current = undefined;
  };

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(false), NOTICE_MS);
    return () => window.clearTimeout(t);
  }, [notice]);

  useEffect(() => stop, []);

  return (
    <>
      <div
        aria-hidden
        className="pointer-events-auto select-none [-webkit-touch-callout:none]"
        style={style}
        onPointerDown={() => {
          stop();
          timer.current = window.setTimeout(() => {
            timer.current = undefined;
            try {
              document.cookie = seenClearLine();
              setNotice(true);
            } catch {
              // 쿠키를 쓸 수 없는 곳이면 아무 일도 없어요
            }
          }, HOLD_MS);
        }}
        onPointerUp={stop}
        onPointerLeave={stop}
        onPointerCancel={stop}
        onContextMenu={(e) => e.preventDefault()}
      >
        {children}
      </div>
      {/* 아이콘 무리가 transform을 써서, 안내는 body에 띄워야 화면 기준으로 놓여요 */}
      {notice &&
        createPortal(
          <p
            role="status"
            className="pointer-events-none fixed left-1/2 z-10 -translate-x-1/2 rounded-full bg-black/70 px-[16px] py-[8px] text-[14px] leading-[1.2] whitespace-nowrap text-white"
            style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 220px)" }}
          >
            들어가 본 기록을 지웠어요
          </p>,
          document.body,
        )}
    </>
  );
}
