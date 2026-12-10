"use client";
/* eslint-disable @next/next/no-img-element */

import { CHAT_MAX_CHARS } from "@/lib/chat-types";
import { isBlankChat } from "@/lib/chat-text";
import { NICKNAME_MAX } from "@/lib/nickname-text";
import { postTime } from "@/lib/room";
import { Avatar } from "./Avatar";
import { WordsLeft } from "./clock";

// 입력창(피그마 06 '입력창', 06-2·06-3 막힌 입력창).
export type Blocked =
  | { kind: "freeze"; endsAt: string }
  | { kind: "mute"; endsAt: string }
  | { kind: "stop" }
  | { kind: "week"; endsAt: string } // 모든 둥지 7일 채팅 금지(DB 변경 41번)
  | { kind: "suspend" } // 임시 이용 정지(운영자 확인 전까지)
  | { kind: "ban" } // 영구 이용 정지
  | { kind: "closed" } // 07 닫힌 둥지(12/8 석이 요청: 열린 둥지와 같은 입력 줄을 잠가 둠)
  | { kind: "wait"; text: string }; // 로그인 전·로그인 실패 등

function BlockedText({ blocked }: { blocked: Blocked }) {
  if (blocked.kind === "freeze")
    return (
      <>
        채팅창이 얼었어요 · <WordsLeft endsAt={blocked.endsAt} /> 뒤에 열려요
      </>
    );
  if (blocked.kind === "mute")
    return (
      <>
        채팅 금지 중이에요 · <WordsLeft endsAt={blocked.endsAt} /> 남음
      </>
    );
  if (blocked.kind === "stop")
    return <>채팅 정지 중이에요 · 둥지가 닫힐 때까지</>;
  if (blocked.kind === "week")
    return (
      <>
        모든 둥지에서 채팅 금지 중이에요 · {postTime(blocked.endsAt)}까지
      </>
    );
  if (blocked.kind === "suspend")
    return <>이용이 정지됐어요 · 운영자가 확인하고 있어요</>;
  if (blocked.kind === "ban") return <>이용이 영구 정지됐어요</>;
  if (blocked.kind === "closed")
    return <>둥지가 닫혀 이제는 채팅할 수 없어요</>;
  return <>{blocked.text}</>;
}

export function InputBar({
  nickname,
  locked,
  editorOpen,
  onToggleEditor,
  onNickname,
  text,
  onText,
  blocked,
  pending,
  onSubmit,
  editing = false,
  onCancelEdit,
}: {
  nickname: string;
  locked: boolean;
  editorOpen: boolean;
  onToggleEditor: () => void;
  onNickname: (v: string) => void;
  text: string;
  onText: (v: string) => void;
  blocked: Blocked | null;
  pending: boolean;
  onSubmit: () => void;
  editing?: boolean; // 내 채팅을 고치는 중(12/7)
  onCancelEdit?: () => void;
}) {
  const canSend = !blocked && !pending && !isBlankChat(text);
  return (
    <div className="shrink-0 border-t border-[#eeeef2] bg-white">
      {editing && !blocked && (
        <p className="flex items-center gap-[8px] px-[19px] pt-[8px] text-[13px] leading-[18px] text-[#6a42de]">
          <span className="min-w-0 flex-1 font-medium">
            채팅을 고치는 중이에요
          </span>
          <button
            type="button"
            onClick={onCancelEdit}
            className="shrink-0 rounded-[10px] px-[8px] py-[2px] text-[#888] active:bg-[#f5f5f5]"
          >
            취소
          </button>
        </p>
      )}
      {editorOpen &&
        (locked ? (
          <p
            id="chat-nickname-info"
            className="px-[19px] pt-[8px] text-[13px] leading-[18px] text-[#666]"
          >
            닉네임 <b className="font-medium text-[#222]">{nickname}</b> · 첫
            채팅이나 투표 뒤에는 바꿀 수 없어요
          </p>
        ) : (
          <label className="flex items-center gap-[8px] px-[19px] pt-[8px] text-[13px] text-[#666]">
            닉네임
            <input
              id="chat-nickname"
              value={nickname}
              maxLength={NICKNAME_MAX}
              onChange={(e) => onNickname(e.target.value)}
              autoComplete="off"
              className="min-w-0 flex-1 rounded-[10px] bg-[#f5f5f5] px-[10px] py-[4px] text-[16px] leading-[20px] text-[#222] outline-none"
            />
          </label>
        ))}
      <form
        className="flex items-center gap-[10px] py-[8px] pr-[16px] pl-[14px]"
        onSubmit={(e) => {
          e.preventDefault();
          if (canSend) onSubmit();
        }}
      >
        <button
          type="button"
          aria-label={locked ? "내 닉네임 보기" : "닉네임 정하기"}
          aria-expanded={editorOpen}
          aria-controls={locked ? "chat-nickname-info" : "chat-nickname"}
          onClick={onToggleEditor}
          disabled={Boolean(blocked)}
          className="size-[32px] shrink-0"
        >
          <img
            src={
              blocked
                ? "/figma/06/icon-plus-32-off.svg"
                : "/figma/06/icon-plus-32.svg"
            }
            alt=""
            draggable={false}
            className="size-[32px]"
          />
        </button>
        {blocked ? (
          <p
            className={`flex min-h-[38px] min-w-0 flex-1 items-center gap-[8px] rounded-[19px] bg-[#f3f4f8] py-[6px] pr-[12px] text-[14px] leading-[20px] text-[#001e5a] ${
              blocked.kind === "closed" ? "pl-[6px]" : "pl-[10px]"
            }`}
            aria-live="polite"
          >
            {/* 07 닫힌 둥지: 열린 둥지 입력칸처럼 맨 왼쪽에 내 프로필 그림(12/8 석이 요청) */}
            {blocked.kind === "closed" && nickname && (
              <Avatar
                nickname={nickname}
                className="size-[26px] shrink-0 rounded-full object-cover"
              />
            )}
            {blocked.kind !== "wait" && (
              <img
                src={
                  blocked.kind === "freeze"
                    ? "/figma/06/icon-freeze-16.svg"
                    : "/figma/06/icon-lock-16.svg"
                }
                alt=""
                draggable={false}
                className="size-[16px] shrink-0"
              />
            )}
            <span className="min-w-0 flex-1 truncate">
              <BlockedText blocked={blocked} />
            </span>
            <span
              aria-hidden
              className="w-[18px] shrink-0 text-center text-[18px] leading-[22px] font-medium text-[#666] opacity-35"
            >
              #
            </span>
          </p>
        ) : (
          <span className="flex min-w-0 flex-1 items-center gap-[8px] rounded-[19px] bg-[#f5f5f5] py-[6px] pr-[12px] pl-[6px]">
            <Avatar
              nickname={nickname}
              className="size-[26px] shrink-0 rounded-full object-cover"
            />
            <input
              value={text}
              maxLength={CHAT_MAX_CHARS}
              onChange={(e) => onText(e.target.value)}
              enterKeyHint="send"
              aria-label="메시지 입력"
              placeholder="메시지 입력"
              className="h-[26px] min-w-0 flex-1 bg-transparent text-[16px] leading-[20px] text-[#222] outline-none placeholder:text-[14px] placeholder:text-[#bbb]"
            />
            {canSend || (pending && !isBlankChat(text)) ? (
              <button
                type="submit"
                disabled={pending}
                aria-label="보내기"
                className="flex size-[24px] shrink-0 items-center justify-center rounded-full bg-[#6a42de] disabled:bg-[#c9bdf2]"
              >
                <svg viewBox="0 0 16 16" className="size-[14px]" aria-hidden>
                  <path
                    d="M8 13V3.5M3.8 7.6 8 3.4l4.2 4.2"
                    fill="none"
                    stroke="#fff"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            ) : (
              <span
                aria-hidden
                className="flex h-[24px] w-[18px] shrink-0 items-center justify-center text-[18px] leading-[22px] font-medium text-[#666]"
              >
                #
              </span>
            )}
          </span>
        )}
      </form>
    </div>
  );
}
