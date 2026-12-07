"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  APPEAL_NOTE_MAX,
  APPEAL_REASONS,
  type AppealReason,
} from "@/lib/chat-text";
import { KimusaeFace } from "./KimusaeFace";

// 06-4 이의제기 시트(피그마 310:4858). 문구는 가안이에요.
// 채팅 시트가 transform으로 가운데에 놓여 있어서, 화면 전체를 덮도록 body 바로 아래에 그려요(portal).
export function AppealSheet({
  summary,
  reasonLine,
  busy,
  error,
  onSubmit,
  onClose,
}: {
  summary: string; // '채팅 금지 5분 · 09:24에 보낸 채팅 1개'
  reasonLine: string | null; // '이유: …'
  busy: boolean;
  error: string | null;
  onSubmit: (reason: AppealReason, note: string) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState<AppealReason>("not_violation");
  const [note, setNote] = useState("");
  const titleId = useId();
  const first = useRef<HTMLInputElement>(null);
  const back = useRef<Element | null>(null);

  // 열면 첫 사유에 초점, 닫으면 연 버튼으로 돌려줘요. Esc로 닫아요.
  useEffect(() => {
    back.current = document.activeElement;
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (back.current instanceof HTMLElement) back.current.focus();
    };
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center">
      <button
        type="button"
        aria-label="이의제기 닫기"
        onClick={onClose}
        className="absolute inset-0 bg-black/40"
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative w-full max-w-[440px] rounded-t-[28px] bg-white pb-[env(safe-area-inset-bottom)] tracking-[-0.02em]"
      >
        <div className="flex justify-center pt-[8px] pb-[4px]">
          <i className="h-[4px] w-[36px] rounded-[2px] bg-[#e2e2e2]" />
        </div>
        <form
          className="flex flex-col gap-[12px] px-[20px] pt-[8px] pb-[14px]"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) onSubmit(reason, note.trim());
          }}
        >
          <div className="flex items-center justify-between">
            <h2
              id={titleId}
              className="text-[18px] leading-[26px] font-bold text-[#222]"
            >
              이의제기
            </h2>
            <button type="button" onClick={onClose} aria-label="닫기">
              <img
                src="/figma/06/icon-close-24.svg"
                alt=""
                draggable={false}
                className="size-[24px]"
              />
            </button>
          </div>
          <div className="flex items-center gap-[10px]">
            <KimusaeFace mood="gunggeum" size={40} />
            <p className="text-[14px] leading-[18px] text-[#777]">
              조치가 맞지 않으면 알려 주세요. 운영자가 다시 보고 결과를 알려
              드려요.
            </p>
          </div>
          <div className="flex flex-col gap-[2px] rounded-[12px] bg-[#f3f4f8] px-[12px] py-[10px] text-[14px] leading-[18px]">
            <p className="font-medium text-[#222]">{summary}</p>
            {reasonLine && <p className="text-[#777]">{reasonLine}</p>}
          </div>
          <fieldset className="flex flex-col">
            <legend className="mb-[2px] text-[14px] leading-[20px] font-bold text-[#222]">
              어떤 점이 다른가요?
            </legend>
            {APPEAL_REASONS.map((r, i) => (
              <label
                key={r.value}
                className="flex cursor-pointer items-center gap-[10px] py-[10px] text-[14px] leading-[20px] text-[#222]"
              >
                <input
                  ref={i === 0 ? first : undefined}
                  type="radio"
                  name="appeal-reason"
                  value={r.value}
                  checked={reason === r.value}
                  onChange={() => setReason(r.value)}
                  className="peer sr-only"
                />
                <img
                  src={
                    reason === r.value
                      ? "/figma/06/radio-on.svg"
                      : "/figma/06/radio-off.svg"
                  }
                  alt=""
                  draggable={false}
                  className="size-[18px] shrink-0 rounded-full peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#6a42de]"
                />
                {r.text}
              </label>
            ))}
          </fieldset>
          <textarea
            value={note}
            maxLength={APPEAL_NOTE_MAX}
            onChange={(e) => setNote(e.target.value)}
            placeholder="덧붙일 말 (선택)"
            aria-label={`덧붙일 말, ${APPEAL_NOTE_MAX}자까지`}
            className="h-[64px] resize-none rounded-[12px] bg-[#f5f5f5] px-[12px] py-[10px] text-[16px] leading-[20px] text-[#222] outline-none placeholder:text-[14px] placeholder:text-[#bbb]"
          />
          {error && (
            <p role="alert" className="text-[13px] leading-[18px] text-[#d23]">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="rounded-[12px] bg-[#001e5a] py-[13px] text-[16px] leading-[22px] font-bold text-white disabled:opacity-50"
          >
            {busy ? "보내는 중…" : "이의제기 보내기"}
          </button>
          <p className="flex items-center gap-[6px] text-[14px] leading-[16px] text-[#999]">
            받아들여지면 조치를 풀고 벌점을 되돌려요
            <span className="rounded-[8px] bg-[#eeeef2] px-[6px] py-px text-[14px] leading-[16px] text-[#666]">
              문구 가안
            </span>
          </p>
        </form>
      </section>
    </div>,
    document.body,
  );
}
