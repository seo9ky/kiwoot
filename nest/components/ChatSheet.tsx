"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { explainChat, sendChat } from "@/app/nest/[id]/chat-actions";
import {
  CHANNEL_EVENTS,
  CHAT_MAX_CHARS,
  type ChatLine,
  type SendResult,
} from "@/lib/chat-types";
import { defaultNickname, savedNickname, saveNickname } from "@/lib/nickname";
import { ensureSignedIn, getSupabaseBrowser } from "@/lib/supabase-browser";

// 06 실시간 채팅(간단판). 화면은 채팅 테이블을 직접 읽지 않아요:
// 지난 글은 recent_chat()으로, 새 글은 채널 'nest:<id>'로 가린 뒤 글만 받아요.

type Status = "loading" | "ready" | "no_config" | "auth_error";

const FAIL_TEXT: Record<Exclude<SendResult, { ok: true }>["code"], string> = {
  no_config: "채팅 서버 설정 전이에요.",
  not_signed_in: "로그인이 풀렸어요. 화면을 새로 열어 주세요.",
  empty: "보낼 글을 적어 주세요.",
  too_long: `글은 ${CHAT_MAX_CHARS}자까지 보낼 수 있어요.`,
  no_nest: "둥지를 찾지 못했어요.",
  closed: "닫힌 둥지예요. 채팅은 읽기만 돼요.",
  stopped: "채팅 정지 중이에요. 이 둥지가 닫힐 때까지 보낼 수 없어요.",
  muted: "채팅 금지 중이에요.",
  frozen: "채팅창이 얼어 있어요. 잠시 뒤에 보내 주세요.",
  too_fast: "너무 빨리 보내고 있어요. 1초 뒤에 다시 보내 주세요.",
  blocked: "보낼 수 없는 내용이라 전송을 막았어요.",
  error: "보내지 못했어요. 잠시 뒤 다시 보내 주세요.",
};

function leftText(endsAt: string | null, now: number): string | null {
  if (!endsAt || now === 0) return null;
  const s = Math.ceil((new Date(endsAt).getTime() - now) / 1000);
  if (s <= 0) return null;
  const m = Math.floor(s / 60);
  return m > 0 ? `${m}분 ${s % 60}초` : `${s}초`;
}

const PAGE_SIZE = 50;
const LONG_PRESS_MS = 500;

// 신고 결과(report_chat의 code). 가안이에요.
const REPORT_TEXT: Record<string, string> = {
  done: "신고했어요. 운영자가 확인해요.",
  already: "이미 신고한 채팅이에요.",
  own_message: "내 채팅은 신고할 수 없어요.",
  already_hidden: "이미 가린 채팅이에요.",
  too_many: "신고를 너무 많이 했어요. 10분 뒤에 다시 해 주세요.",
  closed: "닫힌 둥지의 채팅은 신고할 수 없어요.",
  no_message: "채팅을 찾지 못했어요.",
  not_signed_in: "로그인이 풀렸어요. 화면을 새로 열어 주세요.",
};

type RecentRow = {
  id: number;
  nickname: string | null;
  shown_body: string | null;
  state: ChatLine["state"];
  created_at: string;
};

function toLines(data: unknown): ChatLine[] {
  return ((data ?? []) as RecentRow[]).map((r) => ({
    id: r.id,
    nickname: r.nickname,
    shownBody: r.shown_body,
    state: r.state,
    createdAt: r.created_at,
  }));
}

function mergeLine(lines: ChatLine[], line: ChatLine): ChatLine[] {
  if (lines.some((l) => l.id === line.id)) return lines;
  return [...lines, line].sort((a, b) => a.id - b.id);
}

export function ChatSheet({ nestId, open }: { nestId: number; open: boolean }) {
  const [status, setStatus] = useState<Status>("loading");
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [lines, setLines] = useState<ChatLine[]>([]);
  const [text, setText] = useState("");
  const [nickname, setNickname] = useState("");
  const [nickLocked, setNickLocked] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [freezeUntil, setFreezeUntil] = useState<string | null>(null);
  const [sanction, setSanction] = useState<{
    id: number;
    kind: "mute" | "stop";
    endsAt: string;
    reason: string;
    appealState: "none" | "requested" | "accepted" | "rejected";
  } | null>(null);
  const [appealing, setAppealing] = useState(false);
  const appealWaiting = useRef(false);
  const [now, setNow] = useState(0);
  const [pending, startTransition] = useTransition();
  const listRef = useRef<HTMLDivElement>(null);
  const [reportTarget, setReportTarget] = useState<ChatLine | null>(null);
  // '이유 보기'로 받은 까닭(글 id → 문장). 받는 중이면 null
  const [reasons, setReasons] = useState<Record<number, string | null>>({});

  async function showReason(line: ChatLine) {
    if (line.id in reasons) {
      setReasons((r) => {
        const next = { ...r };
        delete next[line.id];
        return next;
      });
      return;
    }
    setReasons((r) => ({ ...r, [line.id]: null }));
    const res = await explainChat({ nestId, messageId: line.id }).catch(
      () => ({ ok: false }) as const,
    );
    const text = res.ok
      ? `둥지 지킴이가 ${res.reasons
          .map((r) => `'${r.text}'`)
          .join(
            ", ",
          )} 때문에 ${line.state === "hidden" ? "가렸어요" : "일부를 가렸어요"}.${
          res.reasons.some((r) => r.byModel) ? " (분류 모델 판정)" : ""
        }`
      : "까닭을 불러오지 못했어요.";
    setReasons((r) => ({ ...r, [line.id]: text }));
  }
  const [reporting, setReporting] = useState(false);
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 남의 채팅을 길게 누르면(또는 오른쪽 클릭) 신고 확인 줄이 떠요. 열린 둥지에서만.
  function pressStart(line: ChatLine) {
    if (!open || line.state === "hidden") return;
    pressTimer.current = setTimeout(() => {
      setReportTarget(line);
      setNotice(null);
    }, LONG_PRESS_MS);
  }
  function pressEnd() {
    if (pressTimer.current) clearTimeout(pressTimer.current);
    pressTimer.current = null;
  }

  async function sendReport() {
    const db = getSupabaseBrowser();
    if (!db || !reportTarget || reporting) return;
    setReporting(true);
    const { data, error } = await db.rpc("report_chat", {
      p_message_id: reportTarget.id,
    });
    setReporting(false);
    setReportTarget(null);
    const answer = data as { ok: boolean; already?: boolean; code?: string };
    if (error || !answer) {
      setNotice("신고하지 못했어요. 잠시 뒤 다시 해 주세요.");
    } else if (answer.ok) {
      setNotice(answer.already ? REPORT_TEXT.already : REPORT_TEXT.done);
    } else {
      setNotice(
        REPORT_TEXT[answer.code ?? ""] ??
          "신고하지 못했어요. 잠시 뒤 다시 해 주세요.",
      );
    }
  }

  // 남은 시간 표시용 시계(1초마다)
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);

  const loadMine = useCallback(async () => {
    const db = getSupabaseBrowser();
    if (!db) return;
    const nowIso = new Date().toISOString();
    const [freeze, mine] = await Promise.all([
      db
        .from("nest_freezes")
        .select("ends_at")
        .eq("nest_id", nestId)
        .gt("ends_at", nowIso)
        .order("ends_at", { ascending: false })
        .limit(1),
      db
        .from("sanctions")
        .select("id, kind, ends_at, reason, nest_id, appeal_state")
        .gt("ends_at", nowIso)
        .order("ends_at", { ascending: false }),
    ]);
    setFreezeUntil(freeze.data?.[0]?.ends_at ?? null);
    const active = (mine.data ?? []).find(
      (s) => s.kind === "mute" || s.nest_id === nestId,
    );
    setSanction(
      active
        ? {
            id: active.id,
            kind: active.kind,
            endsAt: active.ends_at,
            reason: active.reason,
            appealState: active.appeal_state,
          }
        : null,
    );
    // 이의제기를 기다리다가 조치가 사라지면(운영자가 풀어 줌) 알려요.
    if (appealWaiting.current && !active) {
      setNotice("운영자가 확인하고 조치를 풀었어요. 다시 채팅할 수 있어요.");
    }
    appealWaiting.current = active?.appeal_state === "requested";
  }, [nestId]);

  useEffect(() => {
    const db = getSupabaseBrowser();
    let channel: RealtimeChannel | null = null;
    let cancelled = false;

    (async () => {
      if (!db) {
        setStatus("no_config");
        return;
      }
      const saved = savedNickname();
      setNickname(saved ?? defaultNickname());
      setNickLocked(Boolean(saved));

      // 닫힌 둥지는 읽기만: 로그인과 실시간 연결을 하지 않아요.
      if (open) {
        const token = await ensureSignedIn(db);
        if (cancelled) return;
        if (!token) {
          setStatus("auth_error");
          return;
        }
        await db.realtime.setAuth(token);
      }

      const { data } = await db.rpc("recent_chat", {
        p_nest_id: nestId,
        p_limit: PAGE_SIZE,
      });
      if (cancelled) return;
      setHasMore((data ?? []).length === PAGE_SIZE);
      const recent = toLines(data).reverse();
      setLines(recent);
      if (!open) {
        setStatus("ready");
        return;
      }
      await loadMine();

      channel = db
        .channel(`nest:${nestId}`, { config: { private: true } })
        .on("broadcast", { event: CHANNEL_EVENTS.message }, ({ payload }) => {
          setLines((prev) => mergeLine(prev, payload as ChatLine));
        })
        .on("broadcast", { event: CHANNEL_EVENTS.hide }, ({ payload }) => {
          const { id } = payload as { id: number };
          setLines((prev) =>
            prev.map((l) =>
              l.id === id
                ? { ...l, state: "hidden", nickname: null, shownBody: null }
                : l,
            ),
          );
        })
        .on("broadcast", { event: CHANNEL_EVENTS.restore }, ({ payload }) => {
          const line = payload as ChatLine;
          setLines((prev) => prev.map((l) => (l.id === line.id ? line : l)));
        })
        .on("broadcast", { event: CHANNEL_EVENTS.freeze }, ({ payload }) => {
          setFreezeUntil((payload as { endsAt: string }).endsAt);
        })
        .subscribe();
      setStatus("ready");
    })();

    return () => {
      cancelled = true;
      if (db && channel) void db.removeChannel(channel);
    };
  }, [nestId, open, loadMine]);

  // 이의제기를 보낸 동안에는 15초마다 조치 상태를 다시 봐요(운영자가 풀면 바로 채팅할 수 있게).
  const waitingAppeal = sanction?.appealState === "requested";
  useEffect(() => {
    if (!waitingAppeal) return;
    const timer = setInterval(() => void loadMine(), 15000);
    return () => clearInterval(timer);
  }, [waitingAppeal, loadMine]);

  async function sendAppeal() {
    const db = getSupabaseBrowser();
    if (!db || !sanction || appealing) return;
    setAppealing(true);
    const { data, error } = await db.rpc("appeal_sanction", {
      p_sanction_id: sanction.id,
    });
    setAppealing(false);
    const answer = data as { ok: boolean; code?: string } | null;
    if (error || !answer?.ok) {
      setNotice(
        answer?.code === "ended"
          ? "이미 끝난 조치예요."
          : "이의제기를 보내지 못했어요. 잠시 뒤 다시 해 주세요.",
      );
    }
    await loadMine();
  }

  // 새 글이 아래에 붙으면 맨 아래로(지난 글을 위에 더 불러올 때는 그대로)
  const lastId = lines.length > 0 ? lines[lines.length - 1].id : 0;
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [lastId]);

  async function loadOlder() {
    const db = getSupabaseBrowser();
    if (!db || lines.length === 0 || loadingOlder) return;
    setLoadingOlder(true);
    const { data } = await db.rpc("recent_chat", {
      p_nest_id: nestId,
      p_before_id: lines[0].id,
      p_limit: PAGE_SIZE,
    });
    const older = toLines(data).reverse();
    setLines((prev) => [
      ...older,
      ...prev.filter((l) => !older.some((o) => o.id === l.id)),
    ]);
    setHasMore(older.length === PAGE_SIZE);
    setLoadingOlder(false);
  }

  const freezeLeft = leftText(freezeUntil, now);
  const sanctionLeft = sanction ? leftText(sanction.endsAt, now) : null;
  const blockedBy = !open
    ? "닫힌 둥지예요. 채팅은 읽기만 돼요."
    : sanctionLeft
      ? sanction?.kind === "stop"
        ? "채팅 정지 중이에요. 이 둥지가 닫힐 때까지 보낼 수 없어요."
        : `채팅 금지 중이에요. ${sanctionLeft} 남았어요.`
      : freezeLeft
        ? `채팅창이 얼어 있어요. ${freezeLeft} 남았어요.`
        : null;

  function submit() {
    const db = getSupabaseBrowser();
    const body = text.trim();
    if (!db || !body || pending || blockedBy) return;
    startTransition(async () => {
      const { data } = await db.auth.getSession();
      const token = data.session?.access_token;
      if (!token) {
        setNotice(FAIL_TEXT.not_signed_in);
        return;
      }
      const result = await sendChat({
        nestId,
        body,
        accessToken: token,
        nickname,
      });
      if (result.ok) {
        setText("");
        setLines((prev) => mergeLine(prev, result.line));
        if (!nickLocked && result.line.nickname) {
          saveNickname(result.line.nickname);
          setNickname(result.line.nickname);
          setNickLocked(true);
        }
        setNotice(result.notice);
        if (result.sanction) await loadMine();
      } else {
        setNotice(FAIL_TEXT[result.code]);
        if (result.code === "blocked") setText("");
        if (["muted", "stopped", "frozen", "blocked"].includes(result.code))
          await loadMine();
      }
    });
  }

  return (
    <section className="flex flex-col gap-2 rounded-2xl border border-zinc-200 p-3">
      <div className="flex flex-col gap-0.5">
        <h2 className="font-semibold">{open ? "실시간 채팅" : "채팅 기록"}</h2>
        <span className="text-[11px] text-zinc-400">
          둥지 지킴이 키무새가 투자 권유·리딩, 허위정보, 개인정보, 욕설을
          가려요.
        </span>
      </div>

      {status === "no_config" && (
        <p className="text-sm text-zinc-500">채팅 서버 설정 전이에요.</p>
      )}
      {status === "auth_error" && (
        <p className="text-sm text-zinc-500">
          채팅에 들어가지 못했어요. 잠시 뒤 화면을 새로 열어 주세요.
        </p>
      )}

      <div
        ref={listRef}
        className="flex max-h-80 min-h-32 flex-col gap-1.5 overflow-y-auto"
      >
        {hasMore && (
          <button
            type="button"
            onClick={() => void loadOlder()}
            disabled={loadingOlder}
            className="self-center text-xs text-zinc-500 underline disabled:text-zinc-300"
          >
            {loadingOlder ? "불러오는 중…" : "이전 글 더 보기"}
          </button>
        )}
        {status === "loading" && (
          <p className="text-sm text-zinc-400">채팅을 불러오는 중…</p>
        )}
        {status === "ready" && lines.length === 0 && (
          <p className="text-sm text-zinc-400">
            {open ? "아직 채팅이 없어요." : "채팅 기록이 없어요."}
          </p>
        )}
        {lines.map((l) =>
          l.state === "hidden" ? (
            <div key={l.id} className="text-sm text-zinc-400">
              <p>
                <span className="mr-1.5 font-medium">가린 이용자</span>가린
                채팅이에요.
                <ReasonButton
                  opened={l.id in reasons}
                  onClick={() => showReason(l)}
                />
              </p>
              {l.id in reasons && <ReasonText text={reasons[l.id]} />}
            </div>
          ) : (
            <p
              key={l.id}
              onPointerDown={() => pressStart(l)}
              onPointerUp={pressEnd}
              onPointerLeave={pressEnd}
              onPointerCancel={pressEnd}
              onContextMenu={(e) => {
                if (!open) return;
                e.preventDefault();
                setReportTarget(l);
                setNotice(null);
              }}
              className={`text-sm break-words text-zinc-800 ${open ? "select-none" : ""} ${reportTarget?.id === l.id ? "rounded bg-zinc-100" : ""}`}
            >
              <span className="mr-1.5 font-medium text-zinc-500">
                {l.nickname}
              </span>
              {l.shownBody}
              {l.state === "partly_masked" && (
                <ReasonButton
                  opened={l.id in reasons}
                  onClick={() => showReason(l)}
                />
              )}
              {l.id in reasons && <ReasonText text={reasons[l.id]} />}
            </p>
          ),
        )}
      </div>

      {reportTarget && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 px-3 py-2">
          <span className="text-xs text-zinc-600">
            {reportTarget.nickname}님의 채팅을 신고할까요? 운영자가 확인해요.
          </span>
          <span className="flex shrink-0 gap-1.5">
            <button
              type="button"
              onClick={() => setReportTarget(null)}
              className="rounded-lg px-2 py-1 text-xs text-zinc-500"
            >
              취소
            </button>
            <button
              type="button"
              onClick={() => void sendReport()}
              disabled={reporting}
              className="rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white disabled:bg-zinc-300"
            >
              {reporting ? "신고 중…" : "신고하기"}
            </button>
          </span>
        </div>
      )}
      {notice && (
        <p className="rounded-lg bg-zinc-100 px-3 py-2 text-xs text-zinc-600">
          {notice}
        </p>
      )}
      {blockedBy && (
        <p className="rounded-lg bg-zinc-100 px-3 py-2 text-xs text-zinc-600">
          {blockedBy}
        </p>
      )}

      {open && sanction && sanctionLeft && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-xs text-zinc-600">
          <span>
            사유: {sanction.reason}
            {sanction.appealState === "requested" &&
              " · 이의제기를 보냈어요. 운영자가 확인해요."}
            {sanction.appealState === "rejected" &&
              " · 운영자가 확인했고 조치는 그대로예요."}
          </span>
          {sanction.appealState === "none" && (
            <button
              type="button"
              onClick={() => void sendAppeal()}
              disabled={appealing}
              className="shrink-0 rounded-lg border border-zinc-300 px-2.5 py-1 font-medium disabled:text-zinc-300"
            >
              {appealing ? "보내는 중…" : "이의제기"}
            </button>
          )}
        </div>
      )}

      {open && status === "ready" && (
        <div className="flex flex-col gap-1.5">
          <p className="text-[11px] text-zinc-400">
            남의 채팅을 길게 누르면 신고할 수 있어요.
          </p>
          {!nickLocked && (
            <label className="flex items-center gap-2 text-xs text-zinc-500">
              닉네임
              <input
                value={nickname}
                maxLength={12}
                onChange={(e) => setNickname(e.target.value)}
                className="flex-1 rounded-lg border border-zinc-200 px-2 py-1 text-sm text-zinc-800"
              />
            </label>
          )}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <input
              value={text}
              maxLength={CHAT_MAX_CHARS}
              onChange={(e) => setText(e.target.value)}
              disabled={Boolean(blockedBy)}
              placeholder={blockedBy ? "지금은 보낼 수 없어요" : "채팅 보내기"}
              className="flex-1 rounded-xl border border-zinc-200 px-3 py-2 text-sm disabled:bg-zinc-50"
            />
            <button
              type="submit"
              disabled={pending || !text.trim() || Boolean(blockedBy)}
              className="rounded-xl bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:bg-zinc-300"
            >
              보내기
            </button>
          </form>
        </div>
      )}
    </section>
  );
}

function ReasonButton({
  opened,
  onClick,
}: {
  opened: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="ml-1.5 text-[11px] text-zinc-400 underline"
    >
      {opened ? "닫기" : "이유 보기"}
    </button>
  );
}

function ReasonText({ text }: { text: string | null }) {
  return (
    <span className="mt-0.5 block text-[11px] text-zinc-500">
      {text ?? "불러오는 중…"}
    </span>
  );
}
