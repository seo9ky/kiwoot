"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import {
  dragHeight,
  releaseMode,
  TAP,
  type SheetHeights,
  type SheetMode,
} from "@/lib/sheet-drag";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { editChat, explainChat, sendChat } from "@/app/nest/[id]/chat-actions";
import {
  CHANNEL_EVENTS,
  CHAT_MAX_CHARS,
  type ChatLine,
  type FeedEvent,
  type FreezeEvent,
  type SlowEvent,
  type SanctionEvent,
  type SendResult,
} from "@/lib/chat-types";
import {
  afterIdAt,
  applyLineEvent,
  applyLineEvents,
  mergeServerPage,
  placeNotes,
  trimLines,
  type LineEvent,
} from "@/lib/chat-lines";
import {
  freezeLineText,
  isBlankChat,
  sanctionApplies,
  sanctionLineText,
  sanctionNoteKind,
  sanctionNoteText,
  slowLineText,
  toSanctionKind,
  type AppealReason,
  type SanctionKind,
} from "@/lib/chat-text";
import { sanctionReasonTexts } from "@/lib/keeper/reasons";
import { CATEGORY_NAMES } from "@/lib/keeper/categories";
import {
  livePeople,
  toPastSanctions,
  type PastSanction,
} from "@/lib/live-stats";
import {
  draftNickname,
  saveDraftNickname,
  savedNickname,
  saveNickname,
} from "@/lib/nickname";
import { NICKNAME_TEXT } from "@/lib/nickname-text";
import { markJoined } from "@/lib/marks";
import { storageGet, storageSet } from "@/lib/safe-storage";
import { ensureSignedIn, getSupabaseBrowser } from "@/lib/supabase-browser";
import { AppealSheet } from "@/components/chat/AppealSheet";
import { ChatRow, type RowActions } from "@/components/chat/ChatRow";
import { useActiveUntil } from "@/components/chat/clock";
import { InputBar, type Blocked } from "@/components/chat/InputBar";
import {
  ClosedNote,
  KimusaeNote,
  type NoteKind,
} from "@/components/chat/KimusaeNote";
import { SheetHeader, type Counts } from "@/components/chat/SheetHeader";
import { useLiveStats } from "@/components/live-stats";
import {
  FreezeCard,
  penaltyChatText,
  SanctionCard,
  sanctionSentence,
  type FreezeInfo,
  type MyPenalty,
  type MySanction,
} from "@/components/chat/StatusCards";
import { KimusaeLoading } from "@/components/KimusaeLoading";

// 05 · 06 실시간 채팅 시트(피그마 05 아래 시트, 06 채팅 펼침, 06-1 새 채팅 바, 06-2 얼리기, 06-3 내 조치, 06-4 이의제기).
// 화면은 채팅 테이블을 직접 읽지 않아요: 지난 글은 recent_chat()으로, 새 글은 채널 'nest:<id>'로 가린 뒤 글만 받아요.
// 채널에 붙은 뒤(다시 붙을 때와 화면으로 돌아올 때도) 최근 글을 다시 읽어 합쳐요. 서버 것이 이기고, 읽는 동안 온 알림은 다시 적용해요.
// 머리의 수: 모이·채팅은 nest_activity(). 사람 수는 열린 둥지면 지금 채팅방에 있는 사람(채널 'nest:<id>:people'의 presence, DB 변경 21번),
// 닫힌 둥지면 참여한 사람 nest_people()(DB 변경 20번 전이면 빼요).
// 열린 둥지는 10초마다 nest_live_stats()(DB 변경 36번)로 모이·채팅 수를 다시 읽고, 사람 수는
// 지금 들어와 있는 사람 + 최근 5분 안에 활동한 가상 이용자(crowd_recent)예요(시연 커뮤니티 채우기 4절).
// 남의 조치 안내 줄: 들어올 때 nest_sanction_notes()로 지난 줄을 다시 그리고 걸린 구분을 붙여요(가안).
// 채널의 'sanction' 알림이 오면 먼저 구분 없이 그리고, 다시 읽어 구분이 붙은 줄로 바꿔요. 내 조치는 06-3 카드가 있어서 줄로 그리지 않아요.

export type { SheetMode } from "@/lib/sheet-drag";

// 시트 높이(홈 막대 자리 safe-area는 빼고). 피그마 05: 손잡이 16 + 머리 40 + 목록 178 + 입력창 52
export const SHEET_HEIGHT = { mini: 56, half: 286 } as const;

const PAGE_SIZE = 50;
const MAX_LINES = 300; // 화면에 들고 있는 최근 채팅 줄
const NOTICE_MS = 5000; // 안내 줄이 저절로 사라지는 시간
const COUNTS_GAP = 3000; // 머리 수를 다시 읽는 가장 짧은 간격(throttle)
const INFO_DELAY = 800; // 줄 정보(모이 수·배지·내 글)를 모아 읽는 시간
const MINE_MAX = 100;
const MAX_DELAY = 2 ** 31 - 1;
const NAVY = "#001e5a";

type FailCode = Exclude<SendResult, { ok: true }>["code"];

const FAIL_TEXT: Record<FailCode, string> = {
  no_config: "채팅 서버 설정 전이에요.",
  not_signed_in: "로그인이 풀렸어요. 화면을 새로 열어 주세요.",
  empty: "보낼 글을 적어 주세요.",
  too_long: `글은 ${CHAT_MAX_CHARS}자까지 보낼 수 있어요.`,
  no_nest: "둥지를 찾지 못했어요.",
  closed: "닫힌 둥지예요. 채팅은 읽기만 돼요.",
  stopped: "채팅 정지 중이에요. 이 둥지가 닫힐 때까지 보낼 수 없어요.",
  muted: "채팅 금지 중이에요.",
  frozen: "채팅창이 얼어 있어요. 잠시 뒤에 보내 주세요.",
  slow: "슬로우 모드예요. 잠시 뒤에 보내 주세요.",
  muted_all: "모든 둥지에서 7일 채팅 금지 중이에요.",
  suspended: "이용이 정지됐어요. 운영자가 확인하고 있어요.",
  banned: "이용이 영구 정지됐어요.",
  too_fast: "너무 빨리 보내고 있어요. 1초 뒤에 다시 보내 주세요.",
  blocked: "보낼 수 없는 내용이라 전송을 막았어요.",
  no_message: "채팅을 찾지 못했어요.",
  not_owner: "내 채팅만 고칠 수 있어요.",
  deleted: "지운 채팅이라 고칠 수 없어요.",
  not_editable: "가린 채팅은 고칠 수 없어요.",
  same: "고친 곳이 없어요.",
  ...NICKNAME_TEXT,
  error: "보내지 못했어요. 잠시 뒤 다시 보내 주세요.",
};

// 지우기 결과(delete_chat의 code, DB 변경 23번). 가안이에요.
const DELETE_TEXT: Record<string, string> = {
  done: "채팅을 지웠어요.",
  closed: "닫힌 둥지의 채팅은 지울 수 없어요.",
  not_deletable: "가린 채팅은 지울 수 없어요.",
  not_owner: "내 채팅만 지울 수 있어요.",
  no_message: "채팅을 찾지 못했어요.",
  not_signed_in: "로그인이 풀렸어요. 화면을 새로 열어 주세요.",
};
const DELETE_FAIL = "지우지 못했어요. 잠시 뒤 다시 해 주세요.";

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
const REPORT_FAIL = "신고하지 못했어요. 잠시 뒤 다시 해 주세요.";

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

// 모이 취소 결과(take_back_feed의 code, DB 변경 25번). 가안이에요.
const UNFEED_TEXT: Record<string, string> = {
  done: "모이를 취소했어요.",
  already: "이미 취소한 모이예요.",
  too_many: "모이를 너무 자주 취소하고 있어요. 1분 뒤에 다시 해 주세요.",
  closed: "닫힌 둥지에서는 모이를 취소할 수 없어요.",
  no_message: "채팅을 찾지 못했어요.",
  not_signed_in: "로그인이 풀렸어요. 화면을 새로 열어 주세요.",
};
const UNFEED_FAIL = "모이를 취소하지 못했어요. 잠시 뒤 다시 해 주세요.";

// 이의제기 결과(send_appeal · appeal_sanction의 code). 가안이에요.
const APPEAL_TEXT: Record<string, string> = {
  ended: "이미 끝난 조치예요.",
  no_sanction: "조치를 찾지 못했어요.",
  bad_reason: "사유를 하나 골라 주세요.",
  not_signed_in: "로그인이 풀렸어요. 화면을 새로 열어 주세요.",
};
const APPEAL_FAIL = "이의제기를 보내지 못했어요. 잠시 뒤 다시 해 주세요.";

type Notice = {
  id: number;
  text: string;
  sticky?: boolean; // 저절로 사라지지 않아요(다시 시도 버튼이 있는 안내)
  action?: { label: string; run: () => void };
};

// 실패하면 내 조치 · 얼림을 다시 읽는 코드(이용 정지 · 7일 금지 · 슬로우 모드 포함, DB 변경 42번)
const RELOAD_CODES: readonly string[] = [
  "muted",
  "stopped",
  "frozen",
  "slow",
  "muted_all",
  "suspended",
  "banned",
  "blocked",
];

type LineInfo = { feeds: number; badge: boolean; mine: boolean };

type SanctionNote = {
  key: string;
  afterId: number;
  kind: SanctionKind;
  minutes: number | null;
  at: number; // 알림을 받은 시각(ms). 이보다 늦게 시작한 다시 읽기가 오면 그 줄로 바꿔요.
};

type TimelineItem = {
  key: string;
  afterId: number;
  kind: NoteKind;
  text: string;
};

type RecentRow = {
  id: number;
  nickname: string | null;
  shown_body: string | null;
  state: ChatLine["state"];
  created_at: string;
  edited_at?: string | null; // chat_page()만(DB 변경 23번)
  deleted?: boolean;
};

function toLines(data: unknown): ChatLine[] {
  return ((data ?? []) as RecentRow[]).map((r) => ({
    id: r.id,
    nickname: r.nickname,
    shownBody: r.shown_body,
    state: r.state,
    createdAt: r.created_at,
    editedAt: r.edited_at ?? null,
    deleted: Boolean(r.deleted),
  }));
}

// 둥지 채팅이 오갔다고 같은 화면의 다른 곳(종목 시트의 종목방 칸)에 알려요. 글은 싣지 않아요.
function notifyChat(nestId: number) {
  window.dispatchEvent(new CustomEvent("kiwoot:chat", { detail: { nestId } }));
}

// 지난 채팅 한 쪽: 새 함수 chat_page()(고친 시각 · 지웠는지)로 읽고, 없으면(23번 전) recent_chat()으로 읽어요.
let chatPageMissing = false;
async function readChatPage(
  db: NonNullable<ReturnType<typeof getSupabaseBrowser>>,
  nestId: number,
  beforeId: number | null,
  limit: number,
) {
  const args = {
    p_nest_id: nestId,
    p_limit: limit,
    ...(beforeId === null ? {} : { p_before_id: beforeId }),
  };
  if (!chatPageMissing) {
    const res = await db.rpc("chat_page", args);
    if (!missingFunction(res.error)) return res;
    chatPageMissing = true;
  }
  return db.rpc("recent_chat", args);
}

// DB 함수가 아직 없을 때(DB 변경 20번 전)
function missingFunction(error: { code?: string } | null): boolean {
  return error?.code === "PGRST202" || error?.code === "42883";
}

// 이 브라우저에서 보낸 내 채팅 번호(둥지마다 최근 100개). 가린 내 채팅을 '내 채팅'으로 보여 주고, 메뉴를 열지 않으려고 써요.
const mineKey = (nestId: number) => `kiwoot-mine:${nestId}`;
function readMine(nestId: number): number[] {
  try {
    const v = JSON.parse(storageGet(mineKey(nestId)) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => Number.isInteger(x)) : [];
  } catch {
    return [];
  }
}

// 슬로우 모드(과열 첫 단계, DB 변경 42번 nest_slowmodes · 'slow' 알림)
type SlowInfo = {
  key: string;
  startsAt: string;
  endsAt: string;
  seconds: number;
};
type SlowRow = { id: number; seconds: number; starts_at: string; ends_at: string };

function mergeSlows(prev: SlowInfo[], rows: SlowRow[]): SlowInfo[] {
  const fromDb: SlowInfo[] = rows.map((r) => ({
    key: `slow-db-${r.id}`,
    startsAt: r.starts_at,
    endsAt: r.ends_at,
    seconds: r.seconds,
  }));
  const ends = new Set(fromDb.map((f) => Date.parse(f.endsAt)));
  const events = prev.filter(
    (f) => f.key.startsWith("slow-ev-") && !ends.has(Date.parse(f.endsAt)),
  );
  return [...fromDb, ...events]
    .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt))
    .slice(0, 10);
}

type FreezeRow = {
  id: number;
  minutes: number | null;
  starts_at: string;
  ends_at: string;
  reasons: string[] | null;
};

// DB에서 읽은 얼림과 알림으로 받은 얼림을 합쳐요(같은 끝 시각이면 DB 것). 최근 10개.
function mergeFreezes(prev: FreezeInfo[], rows: FreezeRow[]): FreezeInfo[] {
  const fromDb: FreezeInfo[] = rows.map((r) => ({
    key: `db-${r.id}`,
    startsAt: r.starts_at,
    endsAt: r.ends_at,
    minutes: r.minutes,
    reasons: r.reasons ?? [],
  }));
  const ends = new Set(fromDb.map((f) => Date.parse(f.endsAt)));
  const events = prev.filter(
    (f) => f.key.startsWith("ev-") && !ends.has(Date.parse(f.endsAt)),
  );
  return [...fromDb, ...events]
    .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt))
    .slice(0, 10);
}

export function ChatSheet({
  nestId,
  open,
  closesAt,
  closedNote,
  mode,
  onMode,
  halfHeight = null,
  freezeExtra = null,
}: {
  nestId: number;
  open: boolean;
  closesAt: string;
  closedNote: string;
  mode: SheetMode;
  onMode: (m: SheetMode) => void;
  // 반쯤 올린 높이(px, 홈 막대 자리 포함). NestRoom이 관련 종목 2종목 아래에 맞춰 재요(12/10). 없으면 SHEET_HEIGHT.half.
  halfHeight?: number | null;
  // 얼리기 카드 바로 아래에 같이 그릴 것(양쪽 신호 카드, 12/10). 얼어 있는 동안만 보여요.
  freezeExtra?: ReactNode;
}) {
  const router = useRouter();
  const [load, setLoad] = useState<"loading" | "ready" | "error" | "no_config">(
    "loading",
  );
  const [authState, setAuthState] = useState<"idle" | "ok" | "failed">("idle");
  const [connectKey, setConnectKey] = useState(0);
  const [lines, setLines] = useState<ChatLine[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [text, setText] = useState("");
  const [nick, setNick] = useState({ name: "", locked: false });
  // 투표하면서 닉네임이 정해지면(SignalBoard가 보내는 신호) 입력창의 닉네임도 같이 굳혀요.
  useEffect(() => {
    const onNickname = (e: Event) => {
      const name = (e as CustomEvent<unknown>).detail;
      if (typeof name === "string" && name.trim())
        setNick({ name, locked: true });
    };
    window.addEventListener("kiwoot:nickname", onNickname);
    return () => window.removeEventListener("kiwoot:nickname", onNickname);
  }, []);
  const [editorOpen, setEditorOpen] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  // 채팅 규칙 줄: 둥지에 들어올 때마다 펼친 채로 시작하고, 줄을 누르면 접혀요(12/7 석이 요청).
  const [rulesClosed, setRulesClosed] = useState(false);
  const [freezes, setFreezes] = useState<FreezeInfo[]>([]);
  const [slows, setSlows] = useState<SlowInfo[]>([]);
  const [sanction, setSanction] = useState<MySanction | null>(null);
  const [penalty, setPenalty] = useState<Omit<MyPenalty, "state"> | null>(null);
  const [notes, setNotes] = useState<SanctionNote[]>([]);
  // 다시 읽은 남의 조치 줄(nest_sanction_notes). 내 조치는 빼요.
  const [pastNotes, setPastNotes] = useState<PastSanction[]>([]);
  // 최근 5분 안에 활동한 가상 이용자 수(nest_live_stats). 모르면 null.
  const [crowd, setCrowd] = useState<number | null>(null);
  // 들어온 직후에는 나만 세어져 '1'이 먼저 보였다가 가상 이용자 수가 와서 튀어요.
  // 그래서 가상 이용자 수가 처음 올 때까지(못 읽어도 4초까지) 사람 수를 비워 둬요(12/11 석이 요청).
  const [crowdWait, setCrowdWait] = useState(open);
  useEffect(() => {
    if (!crowdWait) return;
    const t = setTimeout(() => setCrowdWait(false), 4000);
    return () => clearTimeout(t);
  }, [crowdWait]);
  const [info, setInfo] = useState<Record<number, LineInfo>>({});
  const [mineIds, setMineIds] = useState<number[]>([]);
  const [myStates, setMyStates] = useState<Record<number, ChatLine["state"]>>(
    {},
  );
  const [counts, setCounts] = useState<Counts | null>(null);
  // 열린 둥지: 지금 채팅방에 들어와 있는 사람 수(Realtime Presence, 12/7). 모르면 null이라 머리에서 빼요.
  const [here, setHere] = useState<number | null>(null);
  const [menu, setMenu] = useState<{
    id: number;
    up: boolean;
    byKeyboard: boolean;
  } | null>(null);
  const [busy, setBusy] = useState<
    "feed" | "unfeed" | "report" | "delete" | null
  >(null);
  // 내가 모이를 준 글(메뉴를 '모이 주기' · '모이 취소'로 가름, DB 변경 25번 chat_my_feeds()).
  const [fed, setFed] = useState<Record<number, boolean>>({});
  const fedOff = useRef(false);
  // 내 채팅 고치는 중(12/7 석이 요청): 입력창에 그 글을 넣고, 보내면 editChat()으로 가요.
  const [editing, setEditing] = useState<{ id: number } | null>(null);
  const [reasons, setReasons] = useState<Record<number, string | null>>({});
  const [newBarId, setNewBarId] = useState<number | null>(null);
  const [appeal, setAppeal] = useState<{
    busy: boolean;
    error: string | null;
  } | null>(null);
  const [closing, setClosing] = useState(false);
  const [pending, startTransition] = useTransition();

  const listRef = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const hasMoreRef = useRef(false);
  const linesRef = useRef<ChatLine[]>([]);
  const sanctionRef = useRef<MySanction | null>(null);
  const prepend = useRef<{ height: number; top: number } | null>(null);
  const drag = useRef<{
    id: number;
    y: number;
    start: number;
    heights: SheetHeights;
  } | null>(null);
  const sheetRef = useRef<HTMLElement>(null);
  // 끄는 동안 시트 높이(px). 놓으면 null로 돌아가 세 높이 가운데 하나로 붙어요.
  const [dragH, setDragH] = useState<number | null>(null);
  const noticeSeq = useRef(0);
  const infoQueue = useRef(new Set<number>());
  const infoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const infoOff = useRef(false);
  const countsTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countsAt = useRef(0);

  // 시트 높이가 바뀌면 메뉴를 닫아요(그리는 중에 앞 값과 견줘요).
  const [seenMode, setSeenMode] = useState(mode);
  if (seenMode !== mode) {
    setSeenMode(mode);
    setMenu(null);
  }

  useEffect(() => {
    linesRef.current = lines;
  }, [lines]);
  useEffect(() => {
    sanctionRef.current = sanction;
  }, [sanction]);

  const setMore = useCallback((v: boolean) => {
    hasMoreRef.current = v;
    setHasMore(v);
  }, []);

  const say = useCallback(
    (text: string | null, extra?: Omit<Notice, "id" | "text">) => {
      if (!text) return;
      noticeSeq.current += 1;
      setNotice({ id: noticeSeq.current, text, ...extra });
    },
    [],
  );

  // 안내 줄은 몇 초 뒤 저절로 사라져요(조치·얼리기 카드는 그대로).
  useEffect(() => {
    if (!notice || notice.sticky) return;
    const id = notice.id;
    const timer = setTimeout(
      () => setNotice((n) => (n?.id === id ? null : n)),
      NOTICE_MS,
    );
    return () => clearTimeout(timer);
  }, [notice]);

  const rememberMine = useCallback(
    (id: number, state: ChatLine["state"]) => {
      const next = [...readMine(nestId).filter((x) => x !== id), id].slice(
        -MINE_MAX,
      );
      storageSet(mineKey(nestId), JSON.stringify(next));
      setMineIds(next);
      setMyStates((s) => ({ ...s, [id]: state }));
    },
    [nestId],
  );

  const lockNickname = useCallback((name: string) => {
    saveNickname(name);
    setNick({ name, locked: true });
  }, []);

  // 줄 정보(모이 수 · 모이 배지 · 내 글): 모아서 한 번에 읽어요. 함수가 없으면(20번 전) 그만 읽어요.
  const requestInfo = useCallback(
    (ids: number[]) => {
      if (infoOff.current || ids.length === 0) return;
      for (const id of ids) infoQueue.current.add(id);
      if (infoTimer.current) return;
      const schedule = () => {
        infoTimer.current = setTimeout(async () => {
          infoTimer.current = null;
          const db = getSupabaseBrowser();
          const batch = [...infoQueue.current].slice(0, 200);
          for (const id of batch) infoQueue.current.delete(id);
          if (!db || batch.length === 0) return;
          try {
            const { data, error } = await db.rpc("chat_line_info", {
              p_nest_id: nestId,
              p_message_ids: batch,
            });
            if (error) {
              if (missingFunction(error)) infoOff.current = true;
              return;
            }
            const rows = (data ?? []) as {
              message_id: number;
              feeds: number;
              badge: boolean;
              mine: boolean;
            }[];
            setInfo((prev) => {
              const next = { ...prev };
              for (const r of rows)
                next[Number(r.message_id)] = {
                  feeds: Number(r.feeds),
                  badge: Boolean(r.badge),
                  mine: Boolean(r.mine),
                };
              return next;
            });
            // 내가 모이를 준 글: 남의 글이고 모이가 있는 것만 물어요. 25번 전이면 그만 물어요.
            const askFed = rows
              .filter((r) => !r.mine && Number(r.feeds) > 0)
              .map((r) => Number(r.message_id));
            if (!fedOff.current && askFed.length > 0) {
              const mf = await db.rpc("chat_my_feeds", {
                p_nest_id: nestId,
                p_message_ids: askFed,
              });
              if (mf.error) {
                if (missingFunction(mf.error)) fedOff.current = true;
              } else {
                const got = new Set(
                  ((mf.data ?? []) as { message_id: number }[]).map((r) =>
                    Number(r.message_id),
                  ),
                );
                setFed((prev) => {
                  const next = { ...prev };
                  for (const id of askFed) next[id] = got.has(id);
                  return next;
                });
              }
            }
          } catch {
            // 못 읽으면 줄 정보 없이 보여요.
          }
          if (infoQueue.current.size > 0) schedule();
        }, INFO_DELAY);
      };
      schedule();
    },
    [nestId],
  );

  // 머리의 수: 자주 바뀌어도 COUNTS_GAP에 한 번은 꼭 읽어요(throttle).
  const loadCounts = useCallback(async () => {
    countsAt.current = Date.now();
    const db = getSupabaseBrowser();
    if (!db) return;
    try {
      const [act, people] = await Promise.all([
        db.rpc("nest_activity", { p_nest_ids: [nestId] }),
        db.rpc("nest_people", { p_nest_ids: [nestId] }),
      ]);
      const row = (act.data ?? [])[0] as
        { feeds: number; chats: number } | undefined;
      if (act.error || !row) return;
      const p = people.error
        ? undefined
        : ((people.data ?? [])[0] as { people: number } | undefined);
      setCounts({
        feeds: Number(row.feeds),
        chats: Number(row.chats),
        people: p ? Number(p.people) : null,
      });
    } catch {
      // 못 읽으면 머리의 수를 빼요.
    }
  }, [nestId]);

  const requestCounts = useCallback(() => {
    if (countsTimer.current) return;
    const wait = Math.max(0, COUNTS_GAP - (Date.now() - countsAt.current));
    countsTimer.current = setTimeout(() => {
      countsTimer.current = null;
      void loadCounts();
    }, wait);
  }, [loadCounts]);

  // 내 조치·얼림을 다시 읽어요. 지난 조치가 끝났으면 왜 끝났는지(운영자가 풀었는지) 알려요.
  const loadMine = useCallback(async () => {
    const db = getSupabaseBrowser();
    if (!db) return;
    try {
      const nowIso = new Date().toISOString();
      const { data: session } = await db.auth.getSession();
      const signed = Boolean(session.session);
      const [fz, sl, mine, pen] = await Promise.all([
        db
          .from("nest_freezes")
          .select("id, minutes, starts_at, ends_at, reasons")
          .eq("nest_id", nestId)
          .order("starts_at", { ascending: false })
          .limit(10),
        // 42번 전에는 표가 없어 오류가 와요(그때는 슬로우 모드 줄 없이 보여요)
        db
          .from("nest_slowmodes")
          .select("id, seconds, starts_at, ends_at")
          .eq("nest_id", nestId)
          .order("starts_at", { ascending: false })
          .limit(10),
        signed
          ? db
              .from("sanctions")
              .select(
                "id, kind, minutes, starts_at, ends_at, reason, nest_id, appeal_state",
              )
              .gt("ends_at", nowIso)
              .order("ends_at", { ascending: false })
          : null,
        signed
          ? db
              .from("penalties")
              .select("message_id, created_at, reason")
              .order("created_at", { ascending: false })
              .limit(1)
          : null,
      ]);
      if (!fz.error)
        setFreezes((prev) =>
          mergeFreezes(prev, (fz.data ?? []) as FreezeRow[]),
        );
      if (!sl.error)
        setSlows((prev) => mergeSlows(prev, (sl.data ?? []) as SlowRow[]));
      if (pen && !pen.error) {
        const p = (pen.data ?? [])[0] as
          | { message_id: number | null; created_at: string; reason: string }
          | undefined;
        setPenalty(
          p
            ? {
                messageId: p.message_id,
                createdAt: p.created_at,
                reason: p.reason,
              }
            : null,
        );
      }
      if (!mine || mine.error) return;
      type Row = {
        id: number;
        kind: string;
        minutes: number | null;
        starts_at: string | null;
        ends_at: string;
        reason: string;
        nest_id: number;
        appeal_state: MySanction["appealState"];
      };
      // 이 둥지를 막는 조치: 모든 둥지 조치(7일 · 임시 · 영구 정지)를 먼저, 그다음 이 둥지의 채팅 금지 · 정지
      const rows = ((mine.data ?? []) as Row[]).filter((s) =>
        sanctionApplies(
          { kind: toSanctionKind(s.kind), nestId: s.nest_id },
          nestId,
        ),
      );
      const active =
        rows.find((s) => s.nest_id !== nestId || s.kind !== "mute") ??
        rows[0];
      const before = sanctionRef.current;
      if (before && !active) {
        const { data: again } = await db
          .from("sanctions")
          .select("appeal_state")
          .eq("id", before.id)
          .maybeSingle();
        say(
          (again as { appeal_state?: string } | null)?.appeal_state ===
            "accepted"
            ? "운영자가 확인하고 조치를 풀었어요. 다시 채팅할 수 있어요."
            : "조치 시간이 끝났어요. 다시 채팅할 수 있어요.",
        );
      }
      setSanction(
        active
          ? {
              id: active.id,
              kind: toSanctionKind(active.kind),
              minutes: active.minutes,
              startsAt: active.starts_at,
              endsAt: active.ends_at,
              reason: active.reason,
              appealState: active.appeal_state,
            }
          : null,
      );
    } catch {
      // 못 읽으면 지난 상태 그대로 둬요(서버가 보내기 전에 다시 막아요).
    }
  }, [nestId, say]);

  // 남의 조치 안내 줄 다시 읽기(열린 둥지만). 읽기를 시작하기 전에 알림으로 그린 줄은 읽은 줄로 바꿔요.
  // 함수가 없으면(36번 전) 그만 읽고, 알림으로 그린 줄만 예전처럼 남겨요.
  const notesOff = useRef(false);
  const loadNotes = useCallback(async () => {
    if (notesOff.current) return;
    const db = getSupabaseBrowser();
    if (!db) return;
    const start = Date.now();
    try {
      const { data, error } = await db.rpc("nest_sanction_notes", {
        p_nest_id: nestId,
      });
      if (error) {
        if (missingFunction(error)) notesOff.current = true;
        return;
      }
      setPastNotes(toPastSanctions(data).filter((n) => !n.mine));
      setNotes((prev) => prev.filter((n) => n.at > start));
    } catch {
      // 못 읽으면 지난 줄 없이 보여요.
    }
  }, [nestId]);

  // 열린 둥지의 수를 10초마다 다시 읽어요(components/live-stats.ts). 못 읽으면 예전처럼 nest_activity()의 수 그대로예요.
  useLiveStats(
    nestId,
    open,
    (s) => {
      if (s.closed) return;
      setCounts((prev) => ({
        feeds: s.feeds,
        chats: s.chats,
        people: prev?.people ?? null,
      }));
      setCrowd(s.crowdRecent);
      setCrowdWait(false);
    },
    open,
  );

  // 연결: 지난 글(로그인 없이) → 로그인 → 채널. 채널에 붙을 때마다 최근 글을 다시 읽어 빈틈을 메워요.
  useEffect(() => {
    const db = getSupabaseBrowser();
    let cancelled = false;
    let channel: RealtimeChannel | null = null;
    let presence: RealtimeChannel | null = null;
    // 다시 읽는 동안 온 알림을 적어 두었다가 합친 뒤 다시 적용해요.
    let seq = 0;
    const log: { seq: number; ev: LineEvent }[] = [];
    const starts: number[] = [];

    const apply = (ev: LineEvent) => {
      notifyChat(nestId);
      seq += 1;
      if (starts.length) log.push({ seq, ev });
      const trim =
        ev.type === "message" &&
        atBottom.current &&
        linesRef.current.length >= MAX_LINES;
      setLines((prev) => {
        const floor = hasMoreRef.current ? (prev[0]?.id ?? 0) : 0;
        const next = applyLineEvent(prev, ev, floor);
        return trim ? trimLines(next, MAX_LINES).lines : next;
      });
      if (trim) setMore(true);
    };

    const sync = async (initial: boolean): Promise<boolean> => {
      if (!db) return false;
      const start = seq;
      starts.push(start);
      try {
        const { data, error } = await readChatPage(db, nestId, null, PAGE_SIZE);
        if (cancelled || error) return false;
        const page = toLines(data).reverse();
        const replay = log.filter((x) => x.seq > start).map((x) => x.ev);
        const local = linesRef.current;
        const full = page.length === PAGE_SIZE;
        // 한 쪽이 꽉 찼고 내가 가진 마지막 글보다 모두 새 글이면 사이가 비었을 수 있어요: 새로 시작해요.
        const reset =
          !initial &&
          full &&
          local.length > 0 &&
          page[0].id > local[local.length - 1].id;
        setLines(
          (prev) =>
            trimLines(
              applyLineEvents(mergeServerPage(reset ? [] : prev, page), replay),
              MAX_LINES,
            ).lines,
        );
        if (initial || reset) setMore(full);
        setLoad("ready");
        requestInfo(page.filter((l) => l.state !== "hidden").map((l) => l.id));
        return true;
      } catch {
        return false;
      } finally {
        starts.splice(starts.indexOf(start), 1);
        if (starts.length === 0) log.length = 0;
      }
    };

    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      void sync(false);
      if (open) {
        void loadMine();
        void loadNotes();
      }
      requestCounts();
    };

    (async () => {
      if (!db) {
        setLoad("no_config");
        return;
      }
      setLoad("loading");
      const saved = savedNickname();
      setNick({ name: saved ?? draftNickname(), locked: Boolean(saved) });
      setMineIds(readMine(nestId));
      document.addEventListener("visibilitychange", onVisible);

      // 1 지난 글: 로그인을 기다리지 않아요(로그인이 안 돼도 읽을 수 있게).
      const first = sync(true);

      // 2 열린 둥지만 로그인과 실시간 연결
      if (open) {
        const token = await ensureSignedIn(db);
        if (cancelled) return;
        if (!token) {
          void loadNotes();
          setAuthState("failed");
          say("채팅에 들어가지 못했어요. 지금은 읽기만 돼요.", {
            sticky: true,
            action: {
              label: "다시 시도",
              run: () => setConnectKey((k) => k + 1),
            },
          });
        } else {
          setAuthState("ok");
          // 프로필이 이미 있으면 그 이름으로 잠가요(다른 둥지에서 정한 이름 등).
          const { data: s } = await db.auth.getSession();
          const uid = s.session?.user.id;
          if (cancelled) return;
          if (uid) {
            const { data: prof } = await db
              .from("profiles")
              .select("nickname")
              .eq("id", uid)
              .maybeSingle();
            if (cancelled) return;
            const name = (prof as { nickname?: string } | null)?.nickname;
            if (name) lockNickname(name);
          }
          await db.realtime.setAuth(token);
          if (cancelled) return;
          // 지금 채팅방에 있는 사람: 이용자 id 하나로 들어와 있다고 알리고, 모인 수를 세요(같은 사람의 여러 탭은 1명).
          // 채팅 알림 채널과 따로 둬서, 이 채널이 안 붙어도 채팅은 그대로 돼요(DB 변경 21번 전에는 수만 빠져요).
          const people = db.channel(`nest:${nestId}:people`, {
            config: {
              private: true,
              presence: { key: uid ?? crypto.randomUUID() },
            },
          });
          presence = people;
          people
            .on("presence", { event: "sync" }, () => {
              if (!cancelled)
                setHere(Object.keys(people.presenceState()).length);
            })
            .subscribe((status) => {
              if (cancelled) return;
              if (status === "SUBSCRIBED") void people.track({});
              else setHere(null);
            });
          channel = db
            .channel(`nest:${nestId}`, { config: { private: true } })
            .on(
              "broadcast",
              { event: CHANNEL_EVENTS.message },
              ({ payload }) => {
                const line = payload as ChatLine;
                apply({ type: "message", line });
                // 06-1: 위 채팅을 보는 중이면 입력창 위에 새 채팅 바를 띄워요.
                if (!atBottom.current) setNewBarId(line.id);
                requestInfo([line.id]);
                requestCounts();
              },
            )
            .on("broadcast", { event: CHANNEL_EVENTS.edit }, ({ payload }) => {
              apply({ type: "edit", line: payload as ChatLine });
            })
            .on(
              "broadcast",
              { event: CHANNEL_EVENTS.remove },
              ({ payload }) => {
                apply({ type: "delete", id: (payload as { id: number }).id });
              },
            )
            .on("broadcast", { event: CHANNEL_EVENTS.hide }, ({ payload }) => {
              apply({ type: "hide", id: (payload as { id: number }).id });
              requestCounts();
            })
            .on(
              "broadcast",
              { event: CHANNEL_EVENTS.restore },
              ({ payload }) => {
                const line = payload as ChatLine;
                apply({ type: "restore", line });
                requestInfo([line.id]);
              },
            )
            .on(
              "broadcast",
              { event: CHANNEL_EVENTS.freeze },
              ({ payload }) => {
                const ev = payload as FreezeEvent;
                const ends = Date.parse(ev.endsAt);
                if (!Number.isFinite(ends)) return;
                const startsAt = new Date(
                  ev.minutes ? ends - ev.minutes * 60000 : Date.now(),
                ).toISOString();
                setFreezes((prev) =>
                  prev.some((f) => Date.parse(f.endsAt) === ends)
                    ? prev
                    : [
                        {
                          key: `ev-${ends}`,
                          startsAt,
                          endsAt: ev.endsAt,
                          minutes: ev.minutes ?? null,
                          reasons: ev.reasons ?? [],
                        },
                        ...prev,
                      ].slice(0, 10),
                );
              },
            )
            .on(
              "broadcast",
              { event: CHANNEL_EVENTS.slow },
              ({ payload }) => {
                const ev = payload as SlowEvent;
                const ends = Date.parse(ev.endsAt);
                if (!Number.isFinite(ends)) return;
                setSlows((prev) =>
                  prev.some((f) => Date.parse(f.endsAt) === ends)
                    ? prev
                    : [
                        {
                          key: `slow-ev-${ends}`,
                          startsAt: new Date().toISOString(),
                          endsAt: ev.endsAt,
                          seconds: Number(ev.seconds) || 0,
                        },
                        ...prev,
                      ].slice(0, 10),
                );
              },
            )
            .on("broadcast", { event: CHANNEL_EVENTS.feed }, ({ payload }) => {
              const ev = payload as FeedEvent;
              setInfo((prev) => ({
                ...prev,
                [ev.id]: {
                  badge: prev[ev.id]?.badge ?? false,
                  mine: prev[ev.id]?.mine ?? false,
                  feeds: Number(ev.feeds),
                },
              }));
              requestCounts();
            })
            .on(
              "broadcast",
              { event: CHANNEL_EVENTS.sanction },
              ({ payload }) => {
                const ev = payload as SanctionEvent;
                const last =
                  linesRef.current[linesRef.current.length - 1]?.id ?? 0;
                setNotes((prev) =>
                  [
                    ...prev,
                    {
                      key: `s-${seq}-${prev.length}`,
                      afterId: last,
                      kind: toSanctionKind(ev.kind),
                      minutes: ev.minutes ?? null,
                      at: Date.now(),
                    },
                  ].slice(-30),
                );
                void loadMine(); // 나일 수도 있어요
                void loadNotes(); // 걸린 구분을 붙여요
              },
            )
            .on("broadcast", { event: CHANNEL_EVENTS.closed }, () => {
              setClosing(true);
              router.refresh();
            })
            .subscribe((status) => {
              if (cancelled || status !== "SUBSCRIBED") return;
              // 처음 붙을 때와 다시 붙을 때마다: 빈틈 메우기
              void sync(false);
              void loadMine();
              void loadNotes();
              requestCounts();
            });
        }
      }

      const ok = await first;
      if (cancelled) return;
      if (!ok) setLoad((l) => (l === "loading" ? "error" : l));
      if (open) void loadMine();
    })();

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      if (db && channel) void db.removeChannel(channel);
      if (db && presence) void db.removeChannel(presence);
      setHere(null);
    };
  }, [
    nestId,
    open,
    connectKey,
    loadMine,
    loadNotes,
    requestInfo,
    requestCounts,
    setMore,
    say,
    lockNickname,
    router,
  ]);

  // 머리의 수: 처음, 채팅 줄 수가 바뀔 때(모아서), 열린 둥지는 30초마다
  useEffect(() => {
    requestCounts();
  }, [lines.length, requestCounts]);
  useEffect(() => {
    if (!open) return;
    const every = setInterval(() => requestCounts(), 30000);
    return () => clearInterval(every);
  }, [open, requestCounts]);
  useEffect(
    () => () => {
      if (countsTimer.current) clearTimeout(countsTimer.current);
      if (infoTimer.current) clearTimeout(infoTimer.current);
    },
    [],
  );

  // 닫히는 시각이 지나면 화면을 새로 그려 07(닫힌 둥지)로 바꿔요. 서버가 아직 열림이면 몇 번 더 해 봐요.
  useEffect(() => {
    if (!open) return;
    const ms = Date.parse(closesAt) - Date.now();
    if (!Number.isFinite(ms) || ms > MAX_DELAY) return;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    const kick = () => {
      router.refresh();
      tries += 1;
      if (tries < 4) timer = setTimeout(kick, 5000);
    };
    timer = setTimeout(kick, Math.max(0, ms) + 1500);
    return () => clearTimeout(timer);
  }, [open, closesAt, router]);

  // 이의제기를 보낸 동안에는 15초마다 조치 상태를 다시 봐요(운영자가 풀면 바로 채팅할 수 있게).
  const waitingAppeal = sanction?.appealState === "requested";
  useEffect(() => {
    if (!waitingAppeal) return;
    const timer = setInterval(() => void loadMine(), 15000);
    return () => clearInterval(timer);
  }, [waitingAppeal, loadMine]);

  const latestFreeze = useMemo(
    () =>
      freezes.reduce<FreezeInfo | null>(
        (a, f) => (!a || Date.parse(f.endsAt) > Date.parse(a.endsAt) ? f : a),
        null,
      ),
    [freezes],
  );
  const frozen = useActiveUntil(open ? (latestFreeze?.endsAt ?? null) : null);
  const sanctionOn = useActiveUntil(open ? (sanction?.endsAt ?? null) : null);

  // 조치 시간이 끝나는 순간 다시 읽어요(끝났다는 안내와 입력창 열기).
  useEffect(() => {
    if (!sanction || sanctionOn) return;
    const timer = setTimeout(() => void loadMine(), 500);
    return () => clearTimeout(timer);
  }, [sanction, sanctionOn, loadMine]);

  // 메뉴: 바깥을 누르거나 Esc면 닫아요(마우스로 길게 누른 뒤 떼는 클릭으로는 닫히지 않아요).
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: PointerEvent) => {
      if (
        !(e.target instanceof Element) ||
        !e.target.closest("[data-chat-menu]")
      )
        setMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMenu(null);
      if (menu.byKeyboard)
        listRef.current
          ?.querySelector<HTMLElement>(
            '[aria-haspopup="menu"][aria-expanded="true"]',
          )
          ?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menu]);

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
    let text = "까닭을 불러오지 못했어요.";
    try {
      const res = await explainChat({ nestId, messageId: line.id });
      if (res.ok) {
        const found = res.reasons.filter((r) => !r.byOperator);
        const names = found.map((r) => `'${r.text}'`).join(", ");
        text = res.byOperator
          ? `운영자가 신고를 확인하고 가렸어요.${names ? ` (둥지 지킴이: ${names})` : ""}`
          : `둥지 지킴이가 ${names} 때문에 ${line.state === "hidden" ? "가렸어요" : "일부를 가렸어요"}.${
              found.some((r) => r.byModel) ? " (분류 모델 판정)" : ""
            }`;
      }
    } catch {
      // 위의 '불러오지 못했어요'
    }
    setReasons((r) => (line.id in r ? { ...r, [line.id]: text } : r));
  }

  function openMenu(line: ChatLine, row: HTMLElement, byKeyboard: boolean) {
    if (!open || line.state === "hidden" || line.deleted) return;
    const list = listRef.current;
    let up = false;
    if (list) {
      const space =
        list.getBoundingClientRect().bottom -
        row.getBoundingClientRect().bottom;
      up = space < 44; // 맨 아래 줄은 위로 열어요
    }
    // 내 글인지 아직 모르는 줄이면 바로 물어봐요. 답이 오면 메뉴가 '수정 | 삭제'로 바뀌어요(내 채팅에 모이를 주는 일은 DB도 막아요).
    if (!info[line.id]) requestInfo([line.id]);
    setMenu({ id: line.id, up, byKeyboard });
  }

  // 줄 끝 모이 아이콘은 그 줄의 id를 넘겨요(12/10 동동 요청). 메뉴에서 부르면 메뉴의 줄이에요.
  async function giveFeed(id?: ChatLine["id"]) {
    const target = id !== undefined ? { id } : menu;
    const db = getSupabaseBrowser();
    if (!db || !target || busy) return;
    setBusy("feed");
    try {
      const { data, error } = await db.rpc("give_feed", {
        p_message_id: target.id,
      });
      const answer = data as {
        ok: boolean;
        already?: boolean;
        code?: string;
        feeds?: number;
      } | null;
      if (error || !answer) say(FEED_FAIL);
      else if (answer.ok) {
        say(answer.already ? FEED_TEXT.already : FEED_TEXT.done);
        if (!answer.already) markJoined(nestId);
        setFed((prev) => ({ ...prev, [target.id]: true }));
        if (typeof answer.feeds === "number") {
          const feeds = answer.feeds;
          setInfo((prev) => ({
            ...prev,
            [target.id]: {
              badge: prev[target.id]?.badge ?? false,
              mine: false,
              feeds,
            },
          }));
        }
        requestCounts();
      } else {
        say(FEED_TEXT[answer.code ?? ""] ?? FEED_FAIL);
        if (answer.code === "own_message") rememberMine(target.id, "shown");
      }
    } catch {
      say(FEED_FAIL);
    } finally {
      setBusy(null);
      setMenu(null);
    }
  }

  // 모이 취소(12/7 석이 요청, DB 변경 25번 take_back_feed()).
  async function takeBackFeed(id?: ChatLine["id"]) {
    const target = id !== undefined ? { id } : menu;
    const db = getSupabaseBrowser();
    if (!db || !target || busy) return;
    setBusy("unfeed");
    try {
      const { data, error } = await db.rpc("take_back_feed", {
        p_message_id: target.id,
      });
      const answer = data as {
        ok: boolean;
        already?: boolean;
        code?: string;
        feeds?: number;
      } | null;
      if (error || !answer) say(UNFEED_FAIL);
      else if (answer.ok) {
        say(answer.already ? UNFEED_TEXT.already : UNFEED_TEXT.done);
        setFed((prev) => ({ ...prev, [target.id]: false }));
        if (typeof answer.feeds === "number") {
          const feeds = answer.feeds;
          setInfo((prev) => ({
            ...prev,
            [target.id]: {
              badge: prev[target.id]?.badge ?? false,
              mine: false,
              feeds,
            },
          }));
        }
        requestCounts();
      } else {
        say(UNFEED_TEXT[answer.code ?? ""] ?? UNFEED_FAIL);
      }
    } catch {
      say(UNFEED_FAIL);
    } finally {
      setBusy(null);
      setMenu(null);
    }
  }

  async function sendReport() {
    const target = menu;
    const db = getSupabaseBrowser();
    if (!db || !target || busy) return;
    setBusy("report");
    try {
      const { data, error } = await db.rpc("report_chat", {
        p_message_id: target.id,
      });
      const answer = data as {
        ok: boolean;
        already?: boolean;
        code?: string;
      } | null;
      if (error || !answer) say(REPORT_FAIL);
      else if (answer.ok)
        say(answer.already ? REPORT_TEXT.already : REPORT_TEXT.done);
      else {
        say(REPORT_TEXT[answer.code ?? ""] ?? REPORT_FAIL);
        if (answer.code === "own_message") rememberMine(target.id, "shown");
      }
    } catch {
      say(REPORT_FAIL);
    } finally {
      setBusy(null);
      setMenu(null);
    }
  }

  // 내 채팅 고치기: 입력창에 그 글을 넣어요(보이는 채팅만).
  function startEdit() {
    const target = menu;
    setMenu(null);
    if (!target) return;
    const line = linesRef.current.find((l) => l.id === target.id);
    if (!line || line.state !== "shown" || line.deleted || !line.shownBody)
      return;
    setEditing({ id: line.id });
    setText(line.shownBody);
    setEditorOpen(false);
  }

  // 내 채팅 지우기: delete_chat()이 지우고 모두에게 알려요. 흔적('삭제된 채팅입니다')은 남아요.
  async function removeChat() {
    const target = menu;
    const db = getSupabaseBrowser();
    if (!db || !target || busy) return;
    setBusy("delete");
    try {
      const { data, error } = await db.rpc("delete_chat", {
        p_message_id: target.id,
      });
      const answer = data as { ok: boolean; code?: string } | null;
      if (error || !answer) say(DELETE_FAIL);
      else if (answer.ok) {
        notifyChat(nestId);
        say(DELETE_TEXT.done);
        setLines((prev) =>
          applyLineEvent(prev, { type: "delete", id: target.id }),
        );
        if (editing?.id === target.id) {
          setEditing(null);
          setText("");
        }
      } else say(DELETE_TEXT[answer.code ?? ""] ?? DELETE_FAIL);
    } catch {
      say(DELETE_FAIL);
    } finally {
      setBusy(null);
      setMenu(null);
    }
  }

  // 줄 컴포넌트에 넘기는 동작은 늘 같은 것(memo가 깨지지 않게)이고, 부를 때 최신 함수를 써요.
  const handlers = useRef<RowActions | null>(null);
  useEffect(() => {
    handlers.current = {
      reason: (l) => void showReason(l),
      openMenu,
      feed: (l) => void giveFeed(l?.id),
      unfeed: (l) => void takeBackFeed(l?.id),
      report: () => void sendReport(),
      edit: () => startEdit(),
      remove: () => void removeChat(),
      closeMenu: () => setMenu(null),
    };
  });
  const rowActions = useMemo<RowActions>(
    () => ({
      reason: (l) => handlers.current?.reason(l),
      openMenu: (l, el, k) => handlers.current?.openMenu(l, el, k),
      feed: (l) => handlers.current?.feed(l),
      unfeed: (l) => handlers.current?.unfeed(l),
      report: () => handlers.current?.report(),
      edit: () => handlers.current?.edit(),
      remove: () => handlers.current?.remove(),
      closeMenu: () => handlers.current?.closeMenu(),
    }),
    [],
  );

  const closeAppeal = useCallback(() => setAppeal(null), []);

  async function submitAppeal(reason: AppealReason, note: string) {
    const db = getSupabaseBrowser();
    if (!db || !sanction) return;
    setAppeal({ busy: true, error: null });
    try {
      let res = await db.rpc("send_appeal", {
        p_sanction_id: sanction.id,
        p_reason: reason,
        p_note: note || null,
      });
      // DB 변경 20번 전: 사유 없이 옛 함수로 보내요.
      if (missingFunction(res.error))
        res = await db.rpc("appeal_sanction", { p_sanction_id: sanction.id });
      const answer = res.data as { ok: boolean; code?: string } | null;
      if (res.error || !answer) setAppeal({ busy: false, error: APPEAL_FAIL });
      else if (!answer.ok)
        setAppeal({
          busy: false,
          error: APPEAL_TEXT[answer.code ?? ""] ?? APPEAL_FAIL,
        });
      else {
        setAppeal(null);
        say("이의제기를 보냈어요. 운영자가 확인하면 여기에 알려 드려요.");
        await loadMine();
      }
    } catch {
      setAppeal({ busy: false, error: APPEAL_FAIL });
    }
  }

  function toBottom() {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight });
    atBottom.current = true;
    setNewBarId(null);
  }

  const showFreezeCard = open && frozen && latestFreeze !== null;
  const showSanctionCard = open && sanctionOn && sanction !== null;

  // 맨 아래를 보고 있을 때만 새 글·카드를 따라 내려가요(지난 글을 위에 더 불러올 때는 그대로).
  const lastId = lines.length > 0 ? lines[lines.length - 1].id : 0;
  useEffect(() => {
    if (!atBottom.current) return;
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight });
  }, [
    lastId,
    mode,
    showFreezeCard,
    showSanctionCard,
    notes.length,
    pastNotes.length,
  ]);

  // 이전 채팅을 위에 붙인 뒤 보던 자리를 지켜요.
  const firstId = lines[0]?.id ?? 0;
  useLayoutEffect(() => {
    const keep = prepend.current;
    const el = listRef.current;
    if (!keep || !el) return;
    prepend.current = null;
    el.scrollTop = el.scrollHeight - keep.height + keep.top;
  }, [firstId]);

  function onScroll() {
    const el = listRef.current;
    if (!el) return;
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
    if (atBottom.current && newBarId !== null) setNewBarId(null);
    if (menu) setMenu(null);
  }

  async function loadOlder() {
    const db = getSupabaseBrowser();
    const first = lines[0];
    if (!db || !first || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const { data, error } = await readChatPage(
        db,
        nestId,
        first.id,
        PAGE_SIZE,
      );
      if (error) {
        say("이전 채팅을 불러오지 못했어요. 다시 눌러 주세요.");
        return;
      }
      const older = toLines(data).reverse();
      const el = listRef.current;
      if (el && older.length > 0)
        prepend.current = { height: el.scrollHeight, top: el.scrollTop };
      setLines((prev) => mergeServerPage(prev, older));
      setMore(older.length === PAGE_SIZE);
      requestInfo(older.filter((l) => l.state !== "hidden").map((l) => l.id));
    } catch {
      say("이전 채팅을 불러오지 못했어요. 다시 눌러 주세요.");
    } finally {
      setLoadingOlder(false);
    }
  }

  const mineSet = useMemo(() => new Set(mineIds), [mineIds]);
  const isMine = (l: ChatLine) =>
    mineSet.has(l.id) ||
    Boolean(info[l.id]?.mine) ||
    (nick.locked && l.nickname !== null && l.nickname === nick.name);

  let blocked: Blocked | null = null;
  if (open) {
    if (closing) blocked = { kind: "wait", text: "둥지가 닫혔어요" };
    else if (sanction && sanctionOn)
      blocked =
        sanction.kind === "mute"
          ? { kind: "mute", endsAt: sanction.endsAt }
          : sanction.kind === "week"
            ? { kind: "week", endsAt: sanction.endsAt }
            : { kind: sanction.kind };
    else if (latestFreeze && frozen)
      blocked = { kind: "freeze", endsAt: latestFreeze.endsAt };
    else if (authState === "failed")
      blocked = { kind: "wait", text: "채팅에 들어가지 못해 읽기만 돼요" };
  }

  function submitEdit(id: number, body: string) {
    startTransition(async () => {
      try {
        const db = getSupabaseBrowser();
        const { data } = (await db?.auth.getSession()) ?? { data: null };
        const token = data?.session?.access_token;
        if (!token) {
          say(FAIL_TEXT.not_signed_in);
          return;
        }
        const result = await editChat({
          nestId,
          messageId: id,
          body,
          accessToken: token,
        });
        if (result.ok) {
          notifyChat(nestId);
          setEditing(null);
          setText("");
          setLines((prev) =>
            result.line.state === "hidden"
              ? applyLineEvent(prev, { type: "hide", id })
              : applyLineEvent(prev, { type: "edit", line: result.line }),
          );
          if (result.line.state === "hidden") rememberMine(id, "hidden");
          say(result.notice ?? "채팅을 고쳤어요.");
          if (result.sanction) await loadMine();
        } else {
          say(
            result.code === "blocked"
              ? "보낼 수 없는 내용이라 고치지 않았어요."
              : FAIL_TEXT[result.code],
          );
          if (
            ["deleted", "not_editable", "no_message", "not_owner"].includes(
              result.code,
            )
          ) {
            setEditing(null);
            setText("");
          }
          if (RELOAD_CODES.includes(result.code)) await loadMine();
        }
      } catch {
        say("고치지 못했어요. 잠시 뒤 다시 해 주세요.");
      }
    });
  }

  function submit() {
    const db = getSupabaseBrowser();
    const body = text.trim();
    if (!db || isBlankChat(body) || pending || blocked) return;
    if (editing) {
      submitEdit(editing.id, body);
      return;
    }
    startTransition(async () => {
      try {
        const { data } = await db.auth.getSession();
        const token = data.session?.access_token;
        if (!token) {
          say(FAIL_TEXT.not_signed_in);
          return;
        }
        const nickname = nick.locked
          ? nick.name
          : nick.name.trim() || draftNickname();
        const result = await sendChat({
          nestId,
          body,
          accessToken: token,
          nickname,
        });
        // 프로필 이름이 오면(가린 채팅·전송 차단이어도) 그 이름으로 잠가요.
        if (result.nickname) {
          lockNickname(result.nickname);
          setEditorOpen(false);
        }
        if (result.ok) {
          markJoined(nestId); // 08 조회의 '참여한 둥지만'(이 브라우저에만)
          setText("");
          atBottom.current = true;
          setNewBarId(null);
          notifyChat(nestId);
          rememberMine(result.line.id, result.line.state);
          setLines((prev) =>
            applyLineEvent(prev, { type: "message", line: result.line }),
          );
          say(result.notice);
          if (result.sanction) await loadMine();
        } else {
          say(
            result.code === "slow" && result.seconds
              ? `슬로우 모드예요. ${result.seconds}초에 한 번 보낼 수 있어요.`
              : result.code === "blocked" && result.warning
                ? "보낼 수 없는 내용이라 전송을 막았어요. 첫 경고예요."
                : FAIL_TEXT[result.code],
          );
          if (result.code === "blocked") {
            setText("");
            if (result.messageId) rememberMine(result.messageId, "blocked");
          }
          if (result.code.startsWith("nickname_")) setEditorOpen(true);
          if (RELOAD_CODES.includes(result.code)) await loadMine();
        }
      } catch {
        say(FAIL_TEXT.error);
      }
    });
  }

  // 손잡이·머리를 위아래로 끌면 시트가 손가락·마우스를 따라 움직이고, 놓으면 가장 가까운
  // 높이(접힘 · 중간 · 전체)에 붙어요. 누르면 05 ↔ 06. 마우스는 손잡이 밖에서 놓아도 끝나게
  // 누른 순간 포인터를 붙잡아요(setPointerCapture). 손가락은 원래 저절로 붙잡혀요.
  function dragStart(e: ReactPointerEvent<HTMLElement>) {
    if (e.pointerType === "mouse") {
      if (e.button !== 0) return;
      e.preventDefault(); // 끄는 동안 글자가 선택되거나 그림이 끌려 나가지 않게
    }
    const sheet = sheetRef.current;
    if (!sheet) return;
    // 중간 · 접힘 높이에는 홈 막대 자리(아래 여백)가 더해져 있어요. 전체는 화면 높이로 어림해요.
    const pad = parseFloat(getComputedStyle(sheet).paddingBottom) || 0;
    drag.current = {
      id: e.pointerId,
      y: e.clientY,
      start: sheet.getBoundingClientRect().height,
      heights: {
        mini: SHEET_HEIGHT.mini + pad,
        half: halfHeight ?? SHEET_HEIGHT.half + pad,
        full: window.innerHeight,
      },
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 붙잡지 못해도 손잡이 위에서 놓으면 그대로 돼요.
    }
  }
  function dragMove(e: ReactPointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dy = e.clientY - d.y;
    if (dragH === null && Math.abs(dy) < 4) return; // 누르기만 할 때는 흔들지 않아요
    setDragH(dragHeight(d.start, dy, d.heights));
  }
  function dragEnd(e: ReactPointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    setDragH(null);
    onMode(releaseMode(mode, d.start, e.clientY - d.y, d.heights));
  }
  function dragCancel() {
    drag.current = null;
    setDragH(null);
  }

  // 목록 줄: 채팅과 키무새 안내 줄(얼림 · 남의 조치)을 시각 순서로
  const timeline = useMemo(() => {
    const first = lines[0];
    const items: TimelineItem[] = [];
    if (open) {
      for (const f of freezes) {
        if (
          hasMore &&
          (!first || Date.parse(f.startsAt) < Date.parse(first.createdAt))
        )
          continue;
        items.push({
          key: f.key,
          afterId: afterIdAt(lines, f.startsAt),
          kind: "freeze",
          text: freezeLineText(f.minutes, f.reasons.includes("운영자")),
        });
      }
    }
    if (open) {
      for (const p of pastNotes) {
        if (
          hasMore &&
          (!first || Date.parse(p.startsAt) < Date.parse(first.createdAt))
        )
          continue;
        items.push({
          key: `past-${p.id}`,
          afterId: afterIdAt(lines, p.startsAt),
          kind: sanctionNoteKind(p.kind),
          text: sanctionNoteText(
            p.kind,
            p.minutes,
            sanctionReasonTexts(p.hits, p.byReports, CATEGORY_NAMES),
          ),
        });
      }
    }
    for (const n of notes)
      items.push({
        key: n.key,
        afterId: n.afterId,
        kind: sanctionNoteKind(n.kind),
        text: sanctionLineText(n.kind, n.minutes),
      });
    if (open) {
      for (const f of slows) {
        if (
          hasMore &&
          (!first || Date.parse(f.startsAt) < Date.parse(first.createdAt))
        )
          continue;
        items.push({
          key: f.key,
          afterId: afterIdAt(lines, f.startsAt),
          kind: "slow",
          text: slowLineText(f.seconds),
        });
      }
    }
    return placeNotes(lines, items);
  }, [lines, freezes, slows, notes, pastNotes, hasMore, open]);

  const barLine =
    newBarId !== null ? (lines.find((l) => l.id === newBarId) ?? null) : null;
  const penaltyView: MyPenalty | null = penalty
    ? {
        ...penalty,
        state:
          penalty.messageId !== null
            ? ((myStates[penalty.messageId] as MyPenalty["state"]) ?? null)
            : null,
      }
    : null;
  const shownPenaltyState =
    penaltyView?.state === "hidden" ||
    penaltyView?.state === "partly_masked" ||
    penaltyView?.state === "blocked"
      ? penaltyView
      : penaltyView && { ...penaltyView, state: null };

  const sheetHeight =
    mode === "full"
      ? "calc(100dvh - env(safe-area-inset-top))"
      : mode === "half" && halfHeight !== null
        ? `${halfHeight}px`
        : `calc(${SHEET_HEIGHT[mode]}px + env(safe-area-inset-bottom))`;

  return (
    <section
      aria-label={open ? "실시간 채팅" : "채팅 기록"}
      ref={sheetRef}
      className={`fixed bottom-0 left-1/2 z-50 flex w-full max-w-[440px] -translate-x-1/2 flex-col overflow-hidden rounded-t-[24px] bg-white pb-[env(safe-area-inset-bottom)] tracking-[-0.02em] shadow-[0_-4px_16px_rgba(34,20,90,0.06)] ${dragH === null ? "transition-[height] duration-300 ease-out" : ""}`}
      style={{ height: dragH === null ? sheetHeight : `${dragH}px` }}
    >
      <SheetHeader
        open={open}
        expanded={mode === "full"}
        toggleLabel={mode === "full" ? "채팅 줄이기" : "채팅 펼치기"}
        closesAt={closesAt}
        counts={
          counts && {
            ...counts,
            people: open
              ? crowdWait
                ? null
                : livePeople(here, crowd)
              : counts.people,
          }
        }
        onToggle={() => onMode(TAP[mode])}
        onDragStart={dragStart}
        onDragMove={dragMove}
        onDragEnd={dragEnd}
        onDragCancel={dragCancel}
      />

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

      {/* 채팅 규칙 줄(12/7 석이 요청): 열린 둥지에서 시트를 중간 · 전체로 올렸을 때 맨 위에 한 줄로 보여요.
          12/10 석이 요청: 오른쪽 X를 누르면 줄이 아예 사라져요(05-3 종목 채팅방의 안내 줄 닫기와 같은 방식).
          기억은 이 화면을 보는 동안만이라, 둥지에서 나갔다가 다시 들어오면 다시 보여요. 전에는 줄을 누르면 접히고
          목록 오른쪽 위에 작은 경고 단추가 남았어요. */}
      {open && mode !== "mini" && !rulesClosed && (
        <div
          className="flex h-[34px] w-full shrink-0 items-center gap-[5px] bg-[#f3f4f8] pr-[8px] pl-[14px] text-[13px] leading-[16px] font-medium tracking-[-0.3px] whitespace-nowrap max-[370px]:text-[12px]"
          style={{ color: NAVY }}
        >
          <RuleIcon />
          <p className="min-w-0 flex-1 truncate">
            투자 권유, 리딩 제공, 개인정보 공유, 욕설 모두 금지
          </p>
          <button
            type="button"
            onClick={() => setRulesClosed(true)}
            aria-label="채팅 규칙 안내 닫기"
            className="relative flex size-[24px] shrink-0 items-center justify-center after:absolute after:-inset-[5px] after:content-[''] active:opacity-60"
          >
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden>
              <path d="m1 1 10 10M11 1 1 11" stroke="#8a93a8" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      )}

      {mode !== "mini" && (
        <>
          <div className="relative min-h-0 flex-1">
            <div
              ref={listRef}
              onScroll={onScroll}
              role="log"
              aria-live="polite"
              aria-relevant="additions"
              aria-label={open ? "채팅 목록" : "채팅 기록 목록"}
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
              {load === "no_config" && (
                <Empty text="채팅 서버 설정 전이에요." />
              )}
              {load === "loading" && lines.length === 0 && (
                <KimusaeLoading scene="chat" size={72} full={false} />
              )}
              {load === "error" && lines.length === 0 && (
                <p className="px-[25px] py-[10px] text-[14px] text-[#999]">
                  채팅을 불러오지 못했어요 ·{" "}
                  <button
                    type="button"
                    onClick={() => setConnectKey((k) => k + 1)}
                    className="font-medium text-[#6e5cff] underline"
                  >
                    다시 불러오기
                  </button>
                </p>
              )}
              {load === "ready" && lines.length === 0 && (
                <Empty
                  text={
                    open
                      ? "아직 채팅이 없어요. 첫 채팅을 남겨 보세요."
                      : "채팅 기록이 없어요."
                  }
                />
              )}
              {timeline.map((item) =>
                item.kind === "note" ? (
                  <KimusaeNote
                    key={`n-${item.note.key}`}
                    kind={item.note.kind}
                    text={item.note.text}
                  />
                ) : (
                  <ChatRow
                    key={item.line.id}
                    line={item.line}
                    open={open}
                    mine={isMine(item.line)}
                    feeds={
                      item.line.state === "hidden"
                        ? 0
                        : (info[item.line.id]?.feeds ?? 0)
                    }
                    badge={
                      item.line.state !== "hidden" &&
                      Boolean(info[item.line.id]?.badge)
                    }
                    menu={
                      menu?.id === item.line.id
                        ? { up: menu.up, byKeyboard: menu.byKeyboard }
                        : null
                    }
                    fed={Boolean(fed[item.line.id])}
                    busy={menu?.id === item.line.id ? busy : null}
                    reason={reasons[item.line.id]}
                    actions={rowActions}
                  />
                ),
              )}
              {!open && load === "ready" && <ClosedNote text={closedNote} />}
              {showFreezeCard && latestFreeze && (
                <>
                  <FreezeCard freeze={latestFreeze} />
                  {freezeExtra}
                </>
              )}
              {showSanctionCard && sanction && (
                <SanctionCard
                  sanction={sanction}
                  penalty={shownPenaltyState}
                  onAppeal={() => setAppeal({ busy: false, error: null })}
                />
              )}
            </div>

            {barLine && (
              <button
                type="button"
                onClick={toBottom}
                className="absolute right-[16px] bottom-[8px] left-[16px] flex h-[44px] items-center gap-[8px] rounded-[22px] bg-[#222]/[.88] pr-[12px] pl-[10px] text-left text-[14px]"
              >
                <span className="shrink-0 font-bold text-white/70">
                  {barLine.state === "hidden"
                    ? "가린 이용자"
                    : barLine.nickname}
                </span>
                <span className="min-w-0 flex-1 truncate text-white">
                  {barLine.state === "hidden"
                    ? "키무새가 가린 채팅이에요"
                    : barLine.shownBody}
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

          <div aria-live="polite" className="shrink-0">
            {notice && (
              <div className="flex items-center gap-[8px] bg-[#f3f4f8] px-[16px] py-[8px] text-[13px] leading-[18px] text-[#444]">
                <span className="min-w-0 flex-1">{notice.text}</span>
                {notice.action && (
                  <button
                    type="button"
                    onClick={() => {
                      const run = notice.action?.run;
                      setNotice(null);
                      run?.();
                    }}
                    className="shrink-0 font-medium text-[#6e5cff]"
                  >
                    {notice.action.label}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setNotice(null)}
                  aria-label="안내 닫기"
                  className="shrink-0 px-[2px] text-[16px] leading-none text-[#999]"
                >
                  ×
                </button>
              </div>
            )}
          </div>

          {open ? (
            <InputBar
              nickname={nick.name}
              locked={nick.locked}
              editorOpen={editorOpen}
              onToggleEditor={() => setEditorOpen((v) => !v)}
              onNickname={(v) => {
                setNick({ name: v, locked: false });
                saveDraftNickname(v);
              }}
              text={text}
              onText={setText}
              blocked={blocked}
              pending={pending}
              onSubmit={submit}
              editing={editing !== null}
              onCancelEdit={() => {
                setEditing(null);
                setText("");
              }}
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

      {appeal && sanction && (
        <AppealSheet
          summary={sanctionSentence(sanction)}
          reasonLine={[
            penaltyChatText(shownPenaltyState),
            `이유: ${shownPenaltyState?.reason ?? sanction.reason}`,
          ]
            .filter(Boolean)
            .join(" · ")}
          busy={appeal.busy}
          error={appeal.error}
          onSubmit={(r, n) => void submitAppeal(r, n)}
          onClose={closeAppeal}
        />
      )}
    </section>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="px-[25px] py-[10px] text-[14px] text-[#999]">{text}</p>;
}

// 채팅 규칙 줄의 경고 아이콘(세모 속 느낌표)
function RuleIcon() {
  return (
    <svg viewBox="0 0 14 14" className="size-[14px] shrink-0" aria-hidden>
      <path
        d="M7 1.5 13 12.5H1z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path
        d="M7 5.6v3.2"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <circle cx="7" cy="10.6" r="0.75" fill="currentColor" />
    </svg>
  );
}
