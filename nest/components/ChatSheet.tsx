"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useTransition,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { explainChat, sendChat } from "@/app/nest/[id]/chat-actions";
import {
  CHANNEL_EVENTS,
  CHAT_MAX_CHARS,
  type ChatLine,
  type SendResult,
} from "@/lib/chat-types";
import { defaultNickname, savedNickname, saveNickname } from "@/lib/nickname";
import { markJoined } from "@/lib/marks";
import { birdAvatar, chatTime, leftLabel } from "@/lib/room";
import { NICKNAME_TEXT } from "@/lib/nickname-text";
import { ensureSignedIn, getSupabaseBrowser } from "@/lib/supabase-browser";

// 05 · 06 실시간 채팅 시트(피그마 05 아래 시트, 06 채팅 펼침, 06-1 새 채팅 바).
// 화면은 채팅 테이블을 직접 읽지 않아요: 지난 글은 recent_chat()으로,
// 새 글은 채널 'nest:<id>'로 가린 뒤 글만 받아요.
// 머리의 모이 수 · 채팅 수는 nest_activity()가 센 값이에요. 참여 인원은 셀 곳이 없어 빼요.

export type SheetMode = "mini" | "half" | "full";

// 시트 높이(홈 막대 자리 safe-area는 빼고). 피그마 05: 손잡이 16 + 머리 40 + 목록 178 + 입력창 52
export const SHEET_HEIGHT = { mini: 56, half: 286 } as const;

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
  ...NICKNAME_TEXT,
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
const DRAG_STEP = 40;
const NAVY = "#001e5a";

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

// 모이 주기 결과(give_feed의 code). 가안이에요.
const FEED_TEXT: Record<string, string> = {
  done: "모이를 줬어요.",
  already: "이미 모이를 준 채팅이에요.",
  own_message: "내 채팅에는 모이를 줄 수 없어요.",
  hidden: "가린 채팅에는 모이를 줄 수 없어요.",
  too_many: "모이를 너무 빨리 주고 있어요. 1분 뒤에 다시 해 주세요.",
  closed: "닫힌 둥지에서는 모이를 줄 수 없어요.",
  no_message: "채팅을 찾지 못했어요.",
  not_signed_in: "로그인이 풀렸어요. 화면을 새로 열어 주세요.",
};
const FEED_FAIL = "모이를 주지 못했어요. 잠시 뒤 다시 해 주세요.";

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

const UP: Record<SheetMode, SheetMode> = {
  mini: "half",
  half: "full",
  full: "full",
};
const DOWN: Record<SheetMode, SheetMode> = {
  mini: "mini",
  half: "mini",
  full: "half",
};
const TAP: Record<SheetMode, SheetMode> = {
  mini: "half",
  half: "full",
  full: "half",
};

export function ChatSheet({
  nestId,
  open,
  closesAt,
  closedNote,
  mode,
  onMode,
}: {
  nestId: number;
  open: boolean;
  closesAt: string;
  closedNote: string;
  mode: SheetMode;
  onMode: (m: SheetMode) => void;
}) {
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
  const atBottom = useRef(true);
  const [newBar, setNewBar] = useState<ChatLine | null>(null);
  const [menuFor, setMenuFor] = useState<ChatLine | null>(null);
  const [reporting, setReporting] = useState(false);
  const [feeding, setFeeding] = useState(false);
  // 머리의 모이 수 · 채팅 수. 못 읽으면(함수가 아직 없는 DB 등) null이라 빼요.
  const [activity, setActivity] = useState<{
    feeds: number;
    chats: number;
  } | null>(null);
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const drag = useRef<{ y: number } | null>(null);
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

  // 남의 채팅을 길게 누르면(또는 오른쪽 클릭) '모이 주기 | 신고' 메뉴가 떠요(피그마 06). 열린 둥지에서만.
  function pressStart(line: ChatLine) {
    if (!open || line.state === "hidden") return;
    pressTimer.current = setTimeout(() => {
      setMenuFor(line);
      setNotice(null);
    }, LONG_PRESS_MS);
  }
  function pressEnd() {
    if (pressTimer.current) clearTimeout(pressTimer.current);
    pressTimer.current = null;
  }

  async function sendReport() {
    const db = getSupabaseBrowser();
    if (!db || !menuFor || reporting) return;
    setReporting(true);
    const { data, error } = await db.rpc("report_chat", {
      p_message_id: menuFor.id,
    });
    setReporting(false);
    setMenuFor(null);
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

  async function loadActivity() {
    const db = getSupabaseBrowser();
    if (!db) return;
    const { data, error } = await db.rpc("nest_activity", {
      p_nest_ids: [nestId],
    });
    const row = (data ?? [])[0] as { feeds: number; chats: number } | undefined;
    if (error || !row) return;
    setActivity({ feeds: Number(row.feeds), chats: Number(row.chats) });
  }

  async function giveFeed() {
    const db = getSupabaseBrowser();
    if (!db || !menuFor || feeding) return;
    setFeeding(true);
    const { data, error } = await db.rpc("give_feed", {
      p_message_id: menuFor.id,
    });
    setFeeding(false);
    setMenuFor(null);
    const answer = data as { ok: boolean; already?: boolean; code?: string };
    if (error || !answer) {
      setNotice(FEED_FAIL);
    } else if (answer.ok) {
      setNotice(answer.already ? FEED_TEXT.already : FEED_TEXT.done);
      if (!answer.already) markJoined(nestId);
      void loadActivity();
    } else {
      setNotice(FEED_TEXT[answer.code ?? ""] ?? FEED_FAIL);
    }
  }

  // 모이 · 채팅 수: 처음과, 채팅 줄 수가 바뀐 뒤(1초 모아서), 열린 둥지는 30초마다 다시 읽어요.
  useEffect(() => {
    const first = setTimeout(() => void loadActivity(), 1000);
    const every = open ? setInterval(() => void loadActivity(), 30000) : null;
    return () => {
      clearTimeout(first);
      if (every) clearInterval(every);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nestId, open, lines.length]);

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
          const line = payload as ChatLine;
          setLines((prev) => mergeLine(prev, line));
          // 06-1: 위 채팅을 보는 중이면 입력창 위에 새 채팅 바를 띄워요.
          if (!atBottom.current) setNewBar(line);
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

  function toBottom() {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight });
    atBottom.current = true;
    setNewBar(null);
  }

  // 맨 아래를 보고 있을 때만 새 글을 따라 내려가요(지난 글을 위에 더 불러올 때는 그대로).
  const lastId = lines.length > 0 ? lines[lines.length - 1].id : 0;
  useEffect(() => {
    if (!atBottom.current) return;
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight });
  }, [lastId, mode]);

  function onScroll() {
    const el = listRef.current;
    if (!el) return;
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
    if (atBottom.current && newBar) setNewBar(null);
  }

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
        markJoined(nestId); // 08 조회의 '참여한 둥지만'(이 브라우저에만)
        setText("");
        atBottom.current = true;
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

  // 손잡이·머리를 위아래로 끌면 시트가 한 칸씩 올라가고 내려가요. 누르면 05 ↔ 06.
  function dragStart(e: ReactPointerEvent) {
    drag.current = { y: e.clientY };
  }
  function dragEnd(e: ReactPointerEvent) {
    if (!drag.current) return;
    const dy = e.clientY - drag.current.y;
    drag.current = null;
    if (dy < -DRAG_STEP) onMode(UP[mode]);
    else if (dy > DRAG_STEP) onMode(DOWN[mode]);
    else if (Math.abs(dy) < 8) onMode(TAP[mode]);
  }

  const left = open && now > 0 ? leftLabel(closesAt, now) : null;
  const sheetHeight =
    mode === "full"
      ? "calc(100dvh - env(safe-area-inset-top))"
      : `calc(${SHEET_HEIGHT[mode]}px + env(safe-area-inset-bottom))`;

  return (
    <section
      aria-label={open ? "실시간 채팅" : "채팅 기록"}
      className="fixed bottom-0 left-1/2 z-50 flex w-full max-w-[440px] -translate-x-1/2 flex-col overflow-hidden rounded-t-[24px] bg-white pb-[env(safe-area-inset-bottom)] tracking-[-0.02em] shadow-[0_-4px_16px_rgba(34,20,90,0.06)] transition-[height] duration-300 ease-out"
      style={{ height: sheetHeight }}
    >
      {/* 손잡이 + 머리(끌거나 누르는 곳) */}
      <div
        onPointerDown={dragStart}
        onPointerUp={dragEnd}
        onPointerCancel={() => (drag.current = null)}
        className="shrink-0 cursor-grab touch-none select-none"
        role="button"
        tabIndex={0}
        aria-label={mode === "full" ? "채팅 줄이기" : "채팅 펼치기"}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") onMode(TAP[mode]);
        }}
      >
        <div className="flex h-[16px] items-center justify-center">
          <i className="h-[4px] w-[36px] rounded-[2px] bg-[#e2e2e2]" />
        </div>
        <div className="flex h-[40px] items-center justify-between px-[25px]">
          <div className="flex items-center gap-[10px]">
            <h2 className="text-[18px] leading-[22px] font-bold text-[#222]">
              {open ? "실시간 채팅" : "채팅 기록"}
            </h2>
            {left && (
              <span className="flex items-center gap-[4px] text-[14px] leading-[18px] text-[#666]">
                <svg viewBox="0 0 14 14" className="size-[14px]" aria-hidden>
                  <circle
                    cx="7"
                    cy="7.5"
                    r="5.3"
                    fill="none"
                    stroke="#f04452"
                    strokeWidth="1.3"
                  />
                  <path
                    d="M7 4.8v2.9l1.6 1"
                    fill="none"
                    stroke="#f04452"
                    strokeWidth="1.3"
                    strokeLinecap="round"
                  />
                </svg>
                {left}
              </span>
            )}
          </div>
          {activity && (
            <div className="flex items-center gap-[10px] text-[14px] leading-[19px] whitespace-nowrap text-[#666]">
              <HeadCount
                icon="/figma/06/icon-moi.svg"
                label="모이"
                value={activity.feeds}
              />
              <HeadCount
                icon="/figma/06/icon-chat.svg"
                label="채팅"
                value={activity.chats}
              />
            </div>
          )}
        </div>
      </div>

      {!open && mode !== "mini" && (
        <p
          className="flex h-[34px] shrink-0 items-center gap-[6px] bg-[#f3f4f8] px-[16px] text-[14px] leading-[18px]"
          style={{ color: NAVY }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/figma/05/icon-info.svg"
            alt=""
            className="size-[14px] shrink-0"
          />
          <span className="truncate">
            닫힌 둥지예요. 채팅과 모이는 읽기만 돼요
          </span>
        </p>
      )}

      {open && mode === "full" && (
        <p
          className="flex h-[34px] shrink-0 items-center gap-[6px] bg-[#f3f4f8] px-[16px] text-[14px] leading-[17px]"
          style={{ color: NAVY }}
        >
          <svg viewBox="0 0 14 14" className="size-[14px] shrink-0" aria-hidden>
            <path
              d="M7 1.5 13 12.5H1z"
              fill="none"
              stroke={NAVY}
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <path
              d="M7 5.6v3.2"
              stroke={NAVY}
              strokeWidth="1.3"
              strokeLinecap="round"
            />
            <circle cx="7" cy="10.6" r="0.75" fill={NAVY} />
          </svg>
          <span className="truncate">
            둥지 지킴이 키무새가 투자 권유·리딩, 허위정보, 개인정보, 욕설을
            가려요
          </span>
        </p>
      )}

      {mode !== "mini" && (
        <>
          <div className="relative min-h-0 flex-1">
            <div
              ref={listRef}
              onScroll={onScroll}
              onClick={() => menuFor && setMenuFor(null)}
              className="h-full overflow-y-auto overscroll-contain pb-[6px]"
            >
              {hasMore && (
                <button
                  type="button"
                  onClick={() => void loadOlder()}
                  disabled={loadingOlder}
                  className="mx-auto block py-2 text-[12px] text-[#999] underline disabled:text-zinc-300"
                >
                  {loadingOlder ? "불러오는 중…" : "이전 채팅 더 보기"}
                </button>
              )}
              {status === "no_config" && (
                <Empty text="채팅 서버 설정 전이에요." />
              )}
              {status === "auth_error" && (
                <Empty text="채팅에 들어가지 못했어요. 잠시 뒤 화면을 새로 열어 주세요." />
              )}
              {status === "loading" && <Empty text="채팅을 불러오는 중…" />}
              {status === "ready" && lines.length === 0 && (
                <Empty
                  text={
                    open
                      ? "아직 채팅이 없어요. 첫 채팅을 남겨 보세요."
                      : "채팅 기록이 없어요."
                  }
                />
              )}
              {lines.map((l) =>
                l.state === "hidden" ? (
                  <div key={l.id} className="flex gap-[8px] px-[16px] py-[5px]">
                    <HiddenAvatar />
                    <span className="w-[94px] shrink-0 pt-[5px] text-[14px] leading-[20px] text-[#999]">
                      가린 이용자
                    </span>
                    <p className="min-w-0 flex-1 py-[6px] text-[12px] leading-[22px] text-[#999]">
                      키무새가 가린 채팅이에요 ·{" "}
                      <ReasonButton
                        opened={l.id in reasons}
                        onClick={() => showReason(l)}
                      />
                      <Time iso={l.createdAt} />
                      {l.id in reasons && <ReasonText text={reasons[l.id]} />}
                    </p>
                  </div>
                ) : (
                  <div
                    key={l.id}
                    onPointerDown={() => pressStart(l)}
                    onPointerUp={pressEnd}
                    onPointerLeave={pressEnd}
                    onPointerCancel={pressEnd}
                    onContextMenu={(e) => {
                      if (!open) return;
                      e.preventDefault();
                      setMenuFor(l);
                      setNotice(null);
                    }}
                    className={`relative flex gap-[8px] px-[16px] py-[5px] ${open ? "select-none" : ""} ${menuFor?.id === l.id ? "bg-[#fff8e6]" : ""}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={birdAvatar(l.nickname ?? "")}
                      alt=""
                      className="size-[30px] shrink-0 rounded-full object-cover"
                    />
                    <span className="w-[94px] shrink-0 truncate pt-[5px] text-[14px] leading-[20px] text-[#666]">
                      {l.nickname}
                    </span>
                    <p className="min-w-0 flex-1 py-[6px] text-[16px] leading-[22px] break-words whitespace-pre-line text-[#222]">
                      {l.shownBody}
                      {l.state === "partly_masked" && (
                        <span className="text-[12px] text-[#999]">
                          {" "}
                          ·{" "}
                          <ReasonButton
                            opened={l.id in reasons}
                            onClick={() => showReason(l)}
                          />
                        </span>
                      )}
                      <Time iso={l.createdAt} />
                      {l.id in reasons && <ReasonText text={reasons[l.id]} />}
                    </p>
                    {menuFor?.id === l.id && (
                      <span className="absolute top-full right-[10px] z-10 -mt-[8px] flex items-center gap-[10px] rounded-[18px] bg-[#222] py-[8px] pr-[14px] pl-[12px] text-[14px] leading-[18px] shadow-[0px_4px_10px_0px_rgba(0,0,0,0.2)]">
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            void giveFeed();
                          }}
                          disabled={feeding || reporting}
                          className="flex items-center gap-[10px] font-medium text-white disabled:text-[#777]"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src="/figma/06/icon-moi.svg"
                            alt=""
                            className="size-[16px] shrink-0"
                          />
                          {feeding ? "주는 중…" : "모이 주기"}
                        </button>
                        <i className="h-[12px] w-px bg-[#555]" aria-hidden />
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            void sendReport();
                          }}
                          disabled={reporting || feeding}
                          className="text-[#ddd] disabled:text-[#777]"
                        >
                          {reporting ? "신고 중…" : "신고"}
                        </button>
                      </span>
                    )}
                  </div>
                ),
              )}
              {!open && status === "ready" && (
                <div className="flex min-h-[40px] items-center gap-[8px] bg-[#f3f4f8] pr-[10px] pl-[16px]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/figma/06/kimusae.svg"
                    alt=""
                    className="size-[30px] shrink-0 rounded-full border border-[#e6e6ec] bg-white"
                  />
                  <span className="w-[94px] shrink-0 text-[14px] leading-[18px] font-bold text-[#222]">
                    키무새
                  </span>
                  <span
                    className="min-w-0 flex-1 truncate py-[10px] text-[14px] leading-[18px] font-medium"
                    style={{ color: NAVY }}
                  >
                    {closedNote}
                  </span>
                </div>
              )}
              {freezeLeft && (
                <KimusaeLine tag="얼리기" icon="freeze">
                  채팅창을 얼렸어요 · {freezeLeft} 남았어요
                </KimusaeLine>
              )}
            </div>

            {newBar && (
              <button
                type="button"
                onClick={toBottom}
                className="absolute right-[16px] bottom-[8px] left-[16px] flex h-[44px] items-center gap-[8px] rounded-[22px] bg-[#222]/[.88] pr-[12px] pl-[10px] text-left text-[14px]"
              >
                <span className="shrink-0 font-bold text-white/70">
                  {newBar.nickname ?? "가린 이용자"}
                </span>
                <span className="min-w-0 flex-1 truncate text-white">
                  {newBar.shownBody ?? "키무새가 가린 채팅이에요"}
                </span>
                <svg
                  viewBox="0 0 20 20"
                  className="size-[20px] shrink-0"
                  aria-hidden
                >
                  <path
                    d="M5 8l5 5 5-5"
                    fill="none"
                    stroke="#fff"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            )}
          </div>

          {(notice || (blockedBy && open)) && (
            <div className="flex shrink-0 flex-col gap-px">
              {blockedBy && open && (
                <KimusaeLine
                  tag={
                    sanctionLeft
                      ? sanction?.kind === "stop"
                        ? "채팅 정지"
                        : "채팅 금지"
                      : "얼리기"
                  }
                  icon={sanctionLeft ? "ban" : "freeze"}
                >
                  {blockedBy}
                  {sanction && sanctionLeft && (
                    <span className="mt-[2px] block text-[12px] font-normal text-[#4a5a7d]">
                      사유: {sanction.reason}
                      {sanction.appealState === "requested" &&
                        " · 이의제기를 보냈어요. 운영자가 확인해요."}
                      {sanction.appealState === "rejected" &&
                        " · 운영자가 확인했고 조치는 그대로예요."}
                      {sanction.appealState === "none" && (
                        <button
                          type="button"
                          onClick={() => void sendAppeal()}
                          disabled={appealing}
                          className="ml-[6px] rounded-[8px] border border-[#c9cfdd] bg-white px-[8px] py-[1px] text-[12px] font-medium disabled:text-zinc-300"
                          style={{ color: NAVY }}
                        >
                          {appealing ? "보내는 중…" : "이의제기"}
                        </button>
                      )}
                    </span>
                  )}
                </KimusaeLine>
              )}
              {notice && (
                <button
                  type="button"
                  onClick={() => setNotice(null)}
                  className="bg-[#f3f4f8] px-[16px] py-[8px] text-left text-[13px] leading-[18px] text-[#444]"
                >
                  {notice}
                </button>
              )}
            </div>
          )}

          {open ? (
            <InputBar
              tall={mode === "full"}
              nickname={nickname}
              nickLocked={nickLocked}
              onNickname={setNickname}
              text={text}
              onText={setText}
              disabled={Boolean(blockedBy) || status !== "ready"}
              blocked={Boolean(blockedBy)}
              pending={pending}
              onSubmit={submit}
            />
          ) : (
            <div className="flex h-[56px] shrink-0 items-center border-t border-[#eeeef2] px-[12px] py-[8px]">
              <p className="flex flex-1 items-center justify-center gap-[6px] rounded-[18px] bg-[#f5f5f5] px-[14px] py-[8px] text-[14px] leading-[20px] text-[#666]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/figma/05/icon-lock.svg"
                  alt=""
                  className="size-[14px]"
                />
                닫힌 둥지라 채팅을 쓸 수 없어요
              </p>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function InputBar({
  tall,
  nickname,
  nickLocked,
  onNickname,
  text,
  onText,
  disabled,
  blocked,
  pending,
  onSubmit,
}: {
  tall: boolean;
  nickname: string;
  nickLocked: boolean;
  onNickname: (v: string) => void;
  text: string;
  onText: (v: string) => void;
  disabled: boolean;
  blocked: boolean;
  pending: boolean;
  onSubmit: () => void;
}) {
  const [editNick, setEditNick] = useState(false);
  return (
    <div className="shrink-0 border-t border-[#eeeef2] bg-white">
      {!nickLocked && editNick && (
        <label className="flex items-center gap-[8px] px-[19px] pt-[8px] text-[13px] text-[#666]">
          닉네임
          <input
            value={nickname}
            maxLength={12}
            onChange={(e) => onNickname(e.target.value)}
            className="flex-1 rounded-[10px] bg-[#f5f5f5] px-[10px] py-[4px] text-[14px] text-[#222]"
          />
        </label>
      )}
      <form
        className={`flex items-center gap-[10px] px-[16px] ${tall ? "h-[56px]" : "h-[52px]"}`}
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        <button
          type="button"
          aria-label={nickLocked ? "더하기" : "닉네임 정하기"}
          onClick={() => !nickLocked && setEditNick((v) => !v)}
          className="flex size-[32px] shrink-0 items-center justify-center rounded-full bg-[#f5f5f5]"
        >
          <svg viewBox="0 0 20 20" className="size-[19px]" aria-hidden>
            <path
              d="M10 3.5v13M3.5 10h13"
              stroke="#444"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        </button>
        <span className="flex h-[38px] min-w-0 flex-1 items-center gap-[8px] rounded-[19px] bg-[#f5f5f5] pr-[12px] pl-[6px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={birdAvatar(nickname)}
            alt=""
            className="size-[26px] shrink-0 rounded-full object-cover"
          />
          <input
            value={text}
            maxLength={CHAT_MAX_CHARS}
            onChange={(e) => onText(e.target.value)}
            disabled={disabled}
            enterKeyHint="send"
            aria-label="메시지 입력"
            placeholder={blocked ? "지금은 보낼 수 없어요" : "메시지 입력"}
            className="min-w-0 flex-1 bg-transparent text-[16px] leading-[23px] text-[#222] outline-none placeholder:text-[#bbb] disabled:text-[#bbb]"
          />
          {text.trim() && !disabled ? (
            <button
              type="submit"
              disabled={pending}
              aria-label="보내기"
              className="flex size-[26px] shrink-0 items-center justify-center rounded-full bg-[#6a42de] disabled:bg-[#c9bdf2]"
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
              className="w-[18px] shrink-0 text-center text-[18px] leading-[22px] font-medium text-[#666]"
            >
              #
            </span>
          )}
        </span>
      </form>
    </div>
  );
}

// 키무새 안내 줄(피그마 06: 네이비·회색 한 가지 모양, 종류는 아이콘과 태그로 구분)
function KimusaeLine({
  tag,
  icon,
  children,
}: {
  tag: string;
  icon: "freeze" | "ban";
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-[8px] bg-[#f3f4f8] py-[8px] pr-[10px] pl-[16px]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/figma/06/kimusae.svg"
        alt=""
        className="size-[30px] shrink-0 rounded-full"
      />
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-[8px] gap-y-[2px] pt-[5px]">
        <span className="text-[14px] leading-[18px] font-bold text-[#222]">
          키무새
        </span>
        <span
          className="flex items-center gap-[3px] rounded-[8px] bg-[#e3e7f0] py-[3px] pr-[8px] pl-[6px] text-[12px] leading-[14px] font-medium"
          style={{ color: NAVY }}
        >
          {icon === "freeze" ? (
            <svg viewBox="0 0 14 14" className="size-[13px]" aria-hidden>
              <path
                d="M7 1.5v11M2.2 4.2l9.6 5.6M2.2 9.8l9.6-5.6"
                stroke={NAVY}
                strokeWidth="1.3"
                strokeLinecap="round"
              />
            </svg>
          ) : (
            <svg viewBox="0 0 14 14" className="size-[13px]" aria-hidden>
              <circle
                cx="7"
                cy="7"
                r="5.2"
                fill="none"
                stroke={NAVY}
                strokeWidth="1.3"
              />
              <path d="M3.4 3.4l7.2 7.2" stroke={NAVY} strokeWidth="1.3" />
            </svg>
          )}
          {tag}
        </span>
        <span
          className="basis-full text-[14px] leading-[18px] font-medium"
          style={{ color: NAVY }}
        >
          {children}
        </span>
      </span>
    </div>
  );
}

function HiddenAvatar() {
  return (
    <span
      aria-hidden
      className="relative size-[30px] shrink-0 overflow-hidden rounded-full bg-[#ececf1]"
    >
      <i className="absolute top-[7px] left-[10px] size-[10px] rounded-full bg-[#c5c7d0]" />
      <i className="absolute top-[19px] left-[4px] h-[20px] w-[22px] rounded-full bg-[#c5c7d0]" />
    </span>
  );
}

function Time({ iso }: { iso: string }) {
  return (
    <span className="ml-[8px] align-baseline text-[12px] leading-[22px] whitespace-nowrap text-[#999]">
      {chatTime(iso)}
    </span>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="px-[25px] py-[10px] text-[14px] text-[#999]">{text}</p>;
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
      className="text-[12px] text-[#6e5cff]"
    >
      {opened ? "닫기" : "이유 보기"}
    </button>
  );
}

function ReasonText({ text }: { text: string | null }) {
  return (
    <span className="mt-0.5 block text-[12px] leading-[18px] text-[#666]">
      {text ?? "불러오는 중…"}
    </span>
  );
}

// 채팅 시트 머리의 모이 수 · 채팅 수(아이콘 16 · 14px)
function HeadCount({
  icon,
  label,
  value,
}: {
  icon: string;
  label: string;
  value: number;
}) {
  return (
    <span
      className="flex items-center gap-[4px]"
      aria-label={`${label} ${value.toLocaleString("ko-KR")}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={icon} alt="" className="size-[16px] shrink-0" />
      {value.toLocaleString("ko-KR")}
    </span>
  );
}
