"use client";
/* eslint-disable @next/next/no-img-element */

import { useState, type ReactNode } from "react";
import { chatTime, postTime } from "@/lib/room";
import {
  freezeReasonText,
  SANCTION_NAME,
  type SanctionKind,
} from "@/lib/chat-text";
import { KimusaeFace } from "./KimusaeFace";
import { ClockLeft, LeftBar } from "./clock";

// 06-2 얼리기 카드 · 06-3 내 조치 카드(피그마 310:4108 · 310:4640). 문구는 가안이에요.
// 06-2의 신호 카드 넘기기는 FreezeSignals.tsx에 있어요(12/10, 얼리기 카드 아래에 같이 그려요).

export type FreezeInfo = {
  key: string;
  startsAt: string;
  endsAt: string;
  minutes: number | null;
  reasons: string[];
};

export type MySanction = {
  id: number;
  kind: SanctionKind;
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

export function penaltyChatText(p: MyPenalty | null): string | null {
  return p ? `${chatTime(p.createdAt)}에 보낸 채팅 1개` : null;
}

// 조치 한 줄 문장(06-3 카드 제목과 06-4 이의제기 시트 요약이 같이 써요, 12/7 석이 요청)
export function sanctionSentence(s: MySanction): string {
  if (s.kind === "stop") return "규칙을 어긴 1명의 채팅을 정지시켰어요";
  if (s.kind === "week") return "모든 둥지에서 7일 동안 채팅이 금지됐어요";
  if (s.kind === "suspend") return "이용이 정지됐어요 · 운영자가 확인해요";
  if (s.kind === "ban") return "이용이 영구 정지됐어요";
  return s.minutes
    ? `규칙을 어긴 1명의 채팅을 ${s.minutes}분 동안 금지시켰어요`
    : "규칙을 어긴 1명의 채팅을 금지시켰어요";
}

// 남은 시간 대신 쓰는 말. null이면 남은 시간(분:초)을 보여요.
//   7일 금지는 분:초로 세기엔 길어서 끝나는 때를 적어요.
function untilText(s: MySanction): string | null {
  if (s.kind === "stop") return "둥지가 닫힐 때까지";
  if (s.kind === "suspend") return "운영자 확인 전까지";
  if (s.kind === "ban") return "영구";
  if (s.kind === "week") return `${postTime(s.endsAt)}까지`;
  return null;
}

// 조치 단계(노션 '둥지지킴이 (관리감독) 기획 및 기술' 4절, DB 변경 42번). 문구는 가안이에요.
export const SANCTION_RULES_TEXT =
  "90일 안에 규칙을 어긴 횟수로 정해요. 1회는 가리고 경고, 2회는 그 둥지에서 10분 채팅 금지, " +
  "3회는 그 둥지가 닫힐 때까지 채팅 정지, 4회는 모든 둥지에서 7일 채팅 금지, " +
  "5회부터는 이용을 정지하고 운영자가 확인해 영구 이용 정지를 정해요. " +
  "폭력 위협 · 주민등록번호 · 불법 광고 · 사칭 · 원금 · 수익 보장은 횟수와 상관없이 바로 이용을 정지하고 운영자가 확인해요. " +
  "한 채팅에 3명이 신고하면 그 둥지에서 5분 채팅 금지예요.";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-[12px] py-[9px] text-[14px] leading-[19px]">
      <span className="w-[32px] shrink-0 text-[#8b8b99]">{label}</span>
      <span className="min-w-0 flex-1 font-medium text-[#222]">{children}</span>
    </div>
  );
}

// 06-3 내 조치 카드. 12/7 석이 요청으로 '나에게만 보여요' 꼬리표와 아래 안내 줄을 빼고
// 흰 카드 · 남은 시간 칸 · 내용 칸 · 버튼 두 개로 다시 짰어요.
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
  const until = untilText(sanction);
  const chat = penaltyChatText(penalty);
  return (
    <div className="px-[12px] pt-[8px] pb-[4px]">
      <section className="flex flex-col gap-[12px] rounded-[18px] border border-[#ebe6ff] bg-white px-[16px] py-[14px] shadow-[0_4px_16px_rgba(64,40,160,0.08)]">
        <div className="flex items-center gap-[12px]">
          <KimusaeFace mood="danho" size={40} />
          <span className="min-w-0 flex-1 text-[15px] leading-[20px] font-bold text-[#222]">
            키무새
          </span>
          <button
            type="button"
            onClick={() => setFolded((v) => !v)}
            aria-expanded={!folded}
            aria-label={folded ? "자세히 보기" : "접기"}
            className="flex size-[32px] shrink-0 items-center justify-center rounded-full bg-[#f5f5f8]"
          >
            <img
              src="/figma/06/icon-fold-20.svg"
              alt=""
              draggable={false}
              className={`size-[20px] transition-transform ${folded ? "" : "rotate-180"}`}
            />
          </button>
        </div>

        {/* 아이콘 + 한 줄 문장(12/7 석이 요청). 좁은 폰에서도 한 줄이 되게 글씨가 화면 폭을 따라 줄어요. */}
        <h3 className="flex min-w-0 items-center gap-[6px] text-[clamp(12px,calc(4.1vw-2.5px),15px)] leading-[20px] font-bold whitespace-nowrap text-[#222]">
          <span className="flex size-[22px] shrink-0 items-center justify-center rounded-full bg-[#fff0f3]">
            <Icon16 src="/figma/06/icon-mute-16.svg" />
          </span>
          <span className="min-w-0 truncate">{sanctionSentence(sanction)}</span>
        </h3>

        <div className="flex flex-col gap-[8px] rounded-[12px] bg-[#f4f1ff] px-[14px] py-[10px]">
          <div className="flex items-center justify-between gap-[8px]">
            <span className="flex items-center gap-[4px] text-[13px] leading-[16px] font-medium text-[#5b4bb7]">
              <Icon16 src="/figma/06/icon-lock-16.svg" />
              {until ? SANCTION_NAME[sanction.kind] : "남은 시간"}
            </span>
            <span className="text-[16px] leading-[20px] font-bold whitespace-nowrap text-[#001e5a] tabular-nums">
              {until ?? <ClockLeft endsAt={sanction.endsAt} />}
            </span>
          </div>
          {!until && sanction.startsAt && (
            <LeftBar startsAt={sanction.startsAt} endsAt={sanction.endsAt} />
          )}
        </div>

        {!folded && (
          <>
            <div className="flex flex-col divide-y divide-[#f0f0f4] px-[2px]">
              {chat && (
                <Row label="채팅">
                  {chat}
                  {penalty?.state ? STATE_TEXT[penalty.state] : ""}
                </Row>
              )}
              {penalty && <Row label="이유">{penalty.reason}</Row>}
              <Row label="기간">
                {sanction.startsAt ? `${chatTime(sanction.startsAt)} ~ ` : ""}
                {until ?? chatTime(sanction.endsAt)}
                <span className="text-[#8b8b99]"> · {sanction.reason}</span>
              </Row>
            </div>
            {sanction.appealState !== "none" && (
              <p
                role="status"
                className="rounded-[10px] bg-[#f5f5f8] px-[12px] py-[9px] text-[14px] leading-[18px] font-medium text-[#001e5a]"
              >
                {sanction.appealState === "requested"
                  ? "이의제기를 보냈어요 · 운영자가 확인해요"
                  : "운영자가 확인했고 조치는 그대로예요"}
              </p>
            )}
            <div className="flex gap-[8px]">
              {sanction.appealState === "none" && (
                <button
                  type="button"
                  onClick={onAppeal}
                  className="h-[42px] flex-1 rounded-[12px] bg-[#001e5a] text-[15px] leading-[18px] font-bold text-white"
                >
                  이의제기
                </button>
              )}
              <button
                type="button"
                onClick={() => setRules((v) => !v)}
                aria-expanded={rules}
                className="h-[42px] flex-1 rounded-[12px] border border-[#dcdce4] bg-white text-[15px] leading-[18px] font-medium text-[#001e5a]"
              >
                {rules ? "기준 닫기" : "기준 보기"}
              </button>
            </div>
            {rules && (
              <p className="rounded-[10px] bg-[#f5f5f8] px-[12px] py-[10px] text-[13px] leading-[19px] text-[#555]">
                {SANCTION_RULES_TEXT}
              </p>
            )}
          </>
        )}
      </section>
    </div>
  );
}
