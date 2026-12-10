"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  closeNest,
  freezeNest,
  openNest,
  operatorLogin,
  operatorLogout,
  reopenNest,
  reviewAppeal,
  reviewChat,
  reviewHeldVotes,
  reviewHeldVotesNest,
  reviewReportedChat,
  reviewSuspension,
  setCrowdEngine,
  setElection,
  slowNest,
  startCrowdBurst,
  type OperatorResult,
} from "./actions";

type Action =
  | "open"
  | "close"
  | "reopen"
  | "freeze"
  | "slow"
  | "confirm"
  | "overturn"
  | "reportHide"
  | "reportKeep"
  | "appealAccept"
  | "appealReject"
  | "suspendBan"
  | "suspendRelease"
  | "electionOn"
  | "electionOff"
  | "heldNestClear"
  | "heldNestExclude"
  | "crowdOn"
  | "crowdOff"
  | "burst";

const RUN: Record<Action, (id: number) => Promise<OperatorResult>> = {
  open: openNest,
  close: closeNest,
  reopen: reopenNest,
  freeze: freezeNest,
  slow: slowNest,
  confirm: (id) => reviewChat(id, "confirmed"),
  overturn: (id) => reviewChat(id, "overturned"),
  reportHide: (id) => reviewReportedChat(id, "hidden"),
  reportKeep: (id) => reviewReportedChat(id, "kept"),
  appealAccept: (id) => reviewAppeal(id, "accepted"),
  appealReject: (id) => reviewAppeal(id, "rejected"),
  suspendBan: (id) => reviewSuspension(id, "ban"),
  suspendRelease: (id) => reviewSuspension(id, "release"),
  electionOn: () => setElection(true),
  electionOff: () => setElection(false),
  heldNestClear: (id) => reviewHeldVotesNest(id, "cleared"),
  heldNestExclude: (id) => reviewHeldVotesNest(id, "excluded"),
  // 가상 이용자 활동: id 자리에 세기 × 100을 넘겨요(100 = 세기 1).
  crowdOn: (scalePct) => setCrowdEngine(true, scalePct / 100),
  crowdOff: () => setCrowdEngine(false),
  burst: startCrowdBurst,
};

// 서버 함수 부르기가 실패해도(연결 끊김 등) 화면이 멈추지 않게 결과로 바꿔요.
const OFFLINE: OperatorResult = {
  ok: false,
  message: "서버에 닿지 못했어요. 연결을 확인하고 다시 해 주세요.",
};

async function safely(
  run: () => Promise<OperatorResult>,
): Promise<OperatorResult> {
  try {
    return await run();
  } catch {
    return OFFLINE;
  }
}

function ResultText({ result }: { result: OperatorResult | null }) {
  if (!result?.message) return null;
  return (
    <span
      role="status"
      className={`text-[11px] ${result.ok ? "text-zinc-500" : "font-medium text-zinc-800"}`}
    >
      {result.message}
    </span>
  );
}

export function ActionButton({
  action,
  id,
  label,
  confirm,
}: {
  action: Action;
  id: number;
  label: string;
  confirm?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<OperatorResult | null>(null);

  return (
    <span className="flex flex-col gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          startTransition(async () => {
            setResult(await safely(() => RUN[action](id)));
            router.refresh();
          });
        }}
        className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium active:bg-zinc-50 disabled:text-zinc-300"
      >
        {pending ? "처리 중…" : label}
      </button>
      <ResultText result={result} />
    </span>
  );
}

export function LoginForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await safely(() => operatorLogin(code));
          if (res.ok) {
            setCode("");
            setMessage(null);
            router.refresh();
          } else {
            setMessage(res.message);
          }
        });
      }}
    >
      <label className="text-sm font-medium" htmlFor="operator-code">
        운영자 암호
      </label>
      <input
        id="operator-code"
        type="password"
        autoComplete="current-password"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        className="rounded-xl border border-zinc-200 px-3 py-2 text-sm"
      />
      <button
        type="submit"
        disabled={pending || !code}
        className="rounded-xl bg-zinc-900 py-2 text-sm font-medium text-white disabled:bg-zinc-300"
      >
        {pending ? "확인 중…" : "들어가기"}
      </button>
      {message && (
        <p role="alert" className="text-xs text-zinc-600">
          {message}
        </p>
      )}
    </form>
  );
}

export function LogoutButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await safely(operatorLogout);
          router.refresh();
        })
      }
      className="self-start text-xs text-zinc-400 underline"
    >
      운영자 나가기
    </button>
  );
}

export function HeldVoteButton({
  nestId,
  stockId,
  direction,
  decision,
  label,
}: {
  nestId: number;
  stockId: string;
  direction: "up" | "down";
  decision: "cleared" | "excluded";
  label: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<OperatorResult | null>(null);
  return (
    <span className="flex flex-col gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setResult(
              await safely(() =>
                reviewHeldVotes(nestId, stockId, direction, decision),
              ),
            );
            router.refresh();
          })
        }
        className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium active:bg-zinc-50 disabled:text-zinc-300"
      >
        {pending ? "처리 중…" : label}
      </button>
      <ResultText result={result} />
    </span>
  );
}
