"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { AlrimiPost } from "@/lib/demo-community";
import { Img } from "./Img";

// 04 '키움증권 알리미' 카드를 눌렀을 때 열리는 게시물 화면(12/11 석이 요청, 이스터에그).
// 영웅문S# 알리미 게시물 캡처의 짜임을 따랐어요: 맨 위 이름 · 작성자 줄(키움증권알리미 · 공식 · 팔로우) ·
// 제목 · 줄머리표 글 · 하트 · 댓글 · 책갈피 · '댓글 0' · 빈 댓글 안내 · 아래 댓글 입력줄.
// - 캡처의 '8시간 전 · 조회수 1'과 'AI 요약'은 넣지 않았어요. 지어낸 숫자가 되고, 이 글은 AI가 쓴 요약이 아니라서예요.
// - 하트 · 책갈피 · 팔로우는 이 화면을 보는 동안만 바뀌어요(DB에 쓰지 않아요). 하트 수는 내가 누른 것만 세요.
// - 댓글은 남기지 않아요(입력줄은 모양만).
// 휴대폰의 뒤로 가기로도 닫혀요(HostWrite와 같은 방식).
export function AlrimiPostScreen({
  post,
  onClosed,
}: {
  post: AlrimiPost;
  onClosed: () => void;
}) {
  const [pushed, setPushed] = useState(false);
  useEffect(() => {
    window.history.pushState(null, "", window.location.href);
    window.addEventListener("popstate", onClosed);
    const t = setTimeout(() => setPushed(true), 0);
    return () => {
      clearTimeout(t);
      window.removeEventListener("popstate", onClosed);
    };
  }, [onClosed]);
  const close = () => (pushed ? window.history.back() : onClosed());

  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [following, setFollowing] = useState(false);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={post.title}
      className="fixed inset-0 z-[80] mx-auto flex w-full max-w-[440px] flex-col bg-white pt-[env(safe-area-inset-top)] tracking-[-0.02em]"
    >
      {/* 맨 위: 뒤로 · 이름 · 더보기 */}
      <div className="relative flex h-[58px] shrink-0 items-center justify-between px-[16px]">
        <button
          type="button"
          onClick={close}
          aria-label="뒤로"
          className="relative flex size-[28px] items-center justify-center after:absolute after:-inset-[10px] after:content-[''] active:opacity-60"
        >
          <Img src="/figma/04/icon-back.svg" width={24} height={24} className="block size-[24px]" />
        </button>
        <h2 className="absolute left-1/2 max-w-[60%] -translate-x-1/2 truncate text-[18px] font-bold leading-[1.2] text-[#222]">
          {post.name}
        </h2>
        <Img src="/figma/04/icon-more.svg" width={24} height={24} className="block size-[24px] rotate-90" />
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <article className="flex flex-col px-[20px] pt-[16px]">
          {/* 작성자 줄 */}
          <div className="flex items-center gap-[10px]">
            <Img src="/figma/04/icon-alrimi.svg" width={36} height={36} className="block size-[36px] shrink-0" />
            <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
              <span className="flex items-center gap-[6px]">
                <span className="truncate text-[16px] font-bold leading-[1.3] text-[#222]">키움증권알리미</span>
                <span className="flex shrink-0 items-center gap-[3px] rounded-[4px] bg-[#eef6ff] py-px pr-[5px] pl-[6px]">
                  <span className="text-[12px] leading-[17px] font-medium text-[#2d82fb]">공식</span>
                  <svg viewBox="0 0 10 10" className="size-[10px]" aria-hidden>
                    <circle cx="5" cy="5" r="5" fill="#2d82fb" />
                    <path d="M3 5.1 4.4 6.4 7 3.8" fill="none" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
              </span>
              <span className="text-[13px] leading-[17px] text-[#999]">키웃키웃 소개</span>
            </div>
            <button
              type="button"
              onClick={() => setFollowing((v) => !v)}
              aria-pressed={following}
              className={`shrink-0 rounded-full border px-[14px] py-[6px] text-[14px] leading-[18px] font-medium active:opacity-70 ${following ? "border-[#ddd] text-[#666]" : "border-[#2d82fb] text-[#2d82fb]"}`}
            >
              {following ? "팔로잉" : "팔로우"}
            </button>
          </div>

          <h1 className="mt-[18px] text-[18px] font-bold leading-[1.35] tracking-[-0.36px] text-[#222]">{post.title}</h1>
          <ul className="mt-[12px] flex flex-col gap-[10px]">
            {post.lines.map((l, i) => (
              <li key={i} className="flex gap-[8px] text-[15.5px] leading-[1.5] tracking-[-0.31px] text-[#333]">
                <span aria-hidden className="shrink-0 text-[#999]">•</span>
                <span>{l}</span>
              </li>
            ))}
          </ul>

          {/* 하트 · 댓글 · 책갈피 */}
          <div className="mt-[28px] flex items-center justify-between pb-[22px]">
            <span className="flex items-center gap-[14px] text-[15px] leading-[20px] text-[#999]">
              <button type="button" onClick={() => setLiked((v) => !v)} aria-pressed={liked} aria-label="좋아요" className="flex items-center gap-[4px] active:opacity-60">
                <svg viewBox="0 0 20 20" className="size-[20px]" aria-hidden>
                  <path
                    d="M10 16.5C4 12.5 2.5 9.8 2.5 7.3C2.5 5.2 4.1 3.6 6.1 3.6C7.6 3.6 9 4.4 10 5.8C11 4.4 12.4 3.6 13.9 3.6C15.9 3.6 17.5 5.2 17.5 7.3C17.5 9.8 16 12.5 10 16.5Z"
                    fill={liked ? "#ff4d6d" : "none"}
                    stroke={liked ? "#ff4d6d" : "#b6b6b6"}
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                </svg>
                {liked ? 1 : 0}
              </button>
              <span className="flex items-center gap-[4px]">
                <Img src="/figma/04/icon-comment.svg" width={20} height={20} className="block size-[20px]" />
                0
              </span>
            </span>
            <button type="button" onClick={() => setSaved((v) => !v)} aria-pressed={saved} aria-label="스크랩" className="active:opacity-60">
              <svg viewBox="0 0 20 20" className="size-[22px]" aria-hidden>
                <path d="M5 3H15V17L10 13.5L5 17V3Z" fill={saved ? "#333" : "none"} stroke={saved ? "#333" : "#999"} strokeWidth="1.6" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        </article>

        <div className="h-[10px] shrink-0 bg-[#f3f4f6]" />

        {/* 댓글 */}
        <div className="flex items-center justify-between px-[20px] pt-[18px]">
          <span className="text-[16px] font-bold leading-[1.3] text-[#222]">댓글 0</span>
          <span className="text-[14px] leading-[18px] text-[#666]">최신순 ↓↑</span>
        </div>
        <div className="flex flex-1 flex-col items-center justify-center gap-[12px] py-[48px]">
          <svg viewBox="0 0 64 48" className="h-[48px] w-[64px]" aria-hidden>
            <path d="M30 6a14 12 0 1 1 7 22l2 6-8-4a14 12 0 0 1-1-24z" fill="#d6dae3" />
            <circle cx="22" cy="26" r="14" fill="#a7afc1" />
            <path d="M22 20v12M16 26h12" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
          <p className="text-[15px] leading-[1.4] text-[#666]">가장 먼저 댓글을 남겨보세요.</p>
        </div>
      </div>

      {/* 댓글 입력줄(모양만) */}
      <div className="flex shrink-0 items-center gap-[10px] border-t border-[#e5e5e5] px-[12px] pt-[10px] pb-[calc(env(safe-area-inset-bottom)+10px)]">
        <Img src="/figma/04/profile-default-44.svg" width={36} height={36} className="block size-[36px] shrink-0" />
        <span className="flex-1 text-[15px] leading-[20px] text-[#b6b6b6]">댓글을 입력해주세요</span>
        <span aria-hidden className="flex size-[40px] items-center justify-center rounded-[10px] bg-[#f3f4f6] text-[20px] text-[#444]">#</span>
      </div>
    </div>,
    document.body,
  );
}
