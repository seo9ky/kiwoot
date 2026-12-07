"use client";
/* eslint-disable @next/next/no-img-element */

import { useState, type ReactNode } from "react";
import { chatTime } from "@/lib/room";
import { freezeReasonText } from "@/lib/chat-text";
import { KimusaeFace } from "./KimusaeFace";
import { ClockLeft, LeftBar } from "./clock";

// 06-2 얼리기 카드 · 06-3 내 조치 카드(피그마 310:4108 · 310:4640). 문구는 가안이에요.
// 06-2의 신호 카드 넘기기(캐러셀)는 아직 만들지 않았어요.

export type FreezeInfo = {
  key: string;
  startsAt: string;
  endsAt: string;
  minutes: number | null;
  reasons: string[];
};

export type MySanction = {
  id: number;
  kind: "mute" | "stop";
  minutes: number | null;
  startsAt: string | null;
  endsAt: string;
  reason: string; // '누적 벌점 N점'
  appealState: "none" | "requested" | "accepted" | "rejected";
};

export type MyPenalty = {
  messageId: number | null;
  createdAt: string;
  reason: string;
  state: "hidden" | "partly_masked" | "blocked" | null; // 이 브라우저가 아는 그 글의 상태
};

function Icon16({ src }: { src: string }) {
  return (
    <img src={src} alt="" draggable={false} className="size-[16px] shrink-0" />
  );
}

function CardShell({
  face,
  tag,
  right,
  title,
  fold,
  children,
  footer,
}: {
  face: ReactNode;
  tag: string;
  right: ReactNode;
  title: ReactNode;
  fold?: ReactNode;
  children?: ReactNode;
  footer: string;
}) {
  return (
    <div className="px-[12px] pt-[8px] pb-[4px]">
      <section className="flex flex-col gap-[8px] rounded-[14px] border border-[#e2e2e2] bg-[#f3f4f8] px-[14px] py-[12px]">
        <div className="flex items-center gap-[12px]">
          {face}
          <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
            <div className="flex items-center justify-between gap-[8px]">
              <span className="flex min-w-0 items-center gap-[4px]">
                <span className="text-[14px] leading-[18px] font-bold text-[#222]">
                  키무새
                </span>
                <span className="truncate rounded-[8px] bg-[#f3f4f8] px-[6px] py-px text-[14px] leading-[16px] text-[#001e5a]">
                  {tag}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-[4px] text-[14px] leading-[18px] font-bold whitespace-nowrap text-[#001e5a]">
                {right}
              </span>
            </div>
            <div className="flex items-center justify-between gap-[8px]">
              <h3 className="flex min-w-0 items-center gap-[4px] text-[16px] leading-[22px] font-bold text-[#222]">
                {title}
              </h3>
              {fold}
            </div>
          </div>
        </div>
        {children}
        <p className="text-[14px] leading-[16px] text-[#999]">{footer}</p>
      </section>
    </div>
  );
}

export function FreezeCard({ freeze }: { freeze: FreezeInfo }) {
  const why = freezeReasonText(freeze.reasons);
  return (
    <CardShell
      face={<KimusaeFace mood="mung" size={56} />}
      tag="둥지 지킴이"
      right={
        <>
          <Icon16 src="/figma/06/icon-freeze-16.svg" />
          <ClockLeft endsAt={freeze.endsAt} />
        </>
      }
      title={
        <>
          <Icon16 src="/figma/06/icon-freeze-16.svg" />
          <span className="truncate">
            {freeze.minutes
              ? `채팅창을 ${freeze.minutes}분 동안 얼렸어요`
              : "채팅창을 얼렸어요"}
          </span>
        </>
      }
      footer="읽기와 투표는 계속할 수 있어요"
    >
      {why && (
        <p className="text-[14px] leading-[18px] text-[#555]">이유: {why}</p>
      )}
      <LeftBar startsAt={freeze.startsAt} endsAt={freeze.endsAt} />
    </CardShell>
  );
}

const STATE_TEXT: Record<NonNullable<MyPenalty["state"]>, string> = {
  hidden: " (가려졌어요)",
  partly_masked: " (일부를 가렸어요)",
  blocked: " (전송을 막았어요)",
};

// 조치 요약(카드와 이의제기 시트가 같이 써요)
export function sanctionTitle(s: MySanction): string {
  return s.kind === "stop"
    ? "채팅 정지"
    : s.minutes
      ? `채팅 금지 ${s.minutes}분`
      : "채팅 금지";
}

export function penaltyChatText(p: MyPenalty | null): string | null {
  return p ? `${chatTime(p.createdAt)}에 보낸 채팅 1개` : null;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-[8px] text-[14px] leading-[18px]">
      <span className="w-[44px] shrink-0 text-[#999]">{label}</span>
      <span className="min-w-0 flex-1 text-[#222]">{children}</span>
    </div>
  );
}

export function SanctionCard({
  sanction,
  penalty,
  onAppeal,
}: {
  sanction: MySanction;
  penalty: MyPenalty | null;
  onAppeal: () => void;
}) {
  const [folded, setFolded] = useState(false);
  const [rules, setRules] = useState(false);
  const stop = sanction.kind === "stop";
  const chat = penaltyChatText(penalty);
  return (
    <CardShell
      face={<KimusaeFace mood="danho" size={56} />}
      tag="나에게만 보여요"
      right={
        <>
          <Icon16 src="/figma/06/icon-lock-16.svg" />
          {stop ? "둥지가 닫힐 때까지" : <ClockLeft endsAt={sanction.endsAt} />}
        </>
      }
      title={
        <>
          <Icon16 src="/figma/06/icon-mute-16.svg" />
          <span className="truncate">
            {stop
              ? "이 둥지에서 채팅 정지예요"
              : `${sanctionTitle(sanction)}이에요`}
          </span>
        </>
      }
      fold={
        <button
          type="button"
          onClick={() => setFolded((v) => !v)}
          aria-expanded={!folded}
          aria-label={folded ? "자세히 보기" : "접기"}
          className="flex size-[24px] shrink-0 items-center justify-center"
        >
          <img
            src="/figma/06/icon-fold-20.svg"
            alt=""
            draggable={false}
            className={`size-[20px] transition-transform ${folded ? "" : "rotate-180"}`}
          />
        </button>
      }
      footer="읽기, 신호 보기, 투표는 계속할 수 있어요 · 숫자는 가안"
    >
      {!folded && (
        <>
          <div className="flex flex-col gap-[4px]">
            {chat && (
              <Row label="채팅">
                {chat}
                {penalty?.state ? STATE_TEXT[penalty.state] : ""}
              </Row>
            )}
            {penalty && <Row label="이유">{penalty.reason}</Row>}
            <Row label="기간">
              {sanction.startsAt ? `${chatTime(sanction.startsAt)} ~ ` : ""}
              {stop ? "둥지가 닫힐 때까지" : chatTime(sanction.endsAt)} ·{" "}
              {sanction.reason}
            </Row>
          </div>
          <div className="flex flex-wrap items-center gap-[8px]">
            {sanction.appealState === "none" ? (
              <button
                type="button"
                onClick={onAppeal}
                className="rounded-[10px] bg-[#001e5a] px-[16px] py-[7px] text-[14px] leading-[18px] font-bold text-white"
              >
                이의제기
              </button>
            ) : (
              <span
                role="status"
                className="text-[14px] leading-[18px] font-medium text-[#001e5a]"
              >
                {sanction.appealState === "requested"
                  ? "이의제기를 보냈어요 · 운영자가 확인해요"
                  : "운영자가 확인했고 조치는 그대로예요"}
              </span>
            )}
            <button
              type="button"
              onClick={() => setRules((v) => !v)}
              aria-expanded={rules}
              className="rounded-[10px] border border-[#e2e2e2] bg-white px-[16px] py-[7px] text-[14px] leading-[18px] font-medium text-[#001e5a]"
            >
              기준 보기
            </button>
          </div>
          {rules && (
            <p className="rounded-[10px] bg-white px-[12px] py-[8px] text-[13px] leading-[18px] text-[#555]">
              벌점 기준(가안): 30일 안의 벌점이 3·6·9점이 되면 채팅 금지
              5·10·30분, 12점 이상이면 그 둥지가 닫힐 때까지 채팅 정지예요.
              벌점은 30일 뒤에 사라져요.
            </p>
          )}
        </>
      )}
    </CardShell>
  );
}
