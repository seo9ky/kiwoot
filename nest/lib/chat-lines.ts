// 채팅 목록 합치기(순수 함수, 시험: chat-lines.test.mjs).
// 화면은 채널 알림과 recent_chat()으로 받은 줄을 여기서 합쳐요.
// 다시 읽은 서버 줄이 이겨요(가린 채팅 등). 다시 읽는 동안 온 알림은 합친 뒤 다시 적용해요.
import type { ChatLine } from "./chat-types";

export type LineEvent =
  | { type: "message"; line: ChatLine }
  | { type: "hide"; id: number }
  | { type: "restore"; line: ChatLine }
  | { type: "edit"; line: ChatLine } // 고친 글: 목록에 있으면 바꿔요(없으면 넣지 않아요)
  | { type: "delete"; id: number }; // 지운 글: 흔적만 남겨요

function insertSorted(lines: ChatLine[], line: ChatLine): ChatLine[] {
  const last = lines[lines.length - 1];
  if (!last || last.id < line.id) return [...lines, line];
  const at = lines.findIndex((l) => l.id > line.id);
  return [...lines.slice(0, at), line, ...lines.slice(at)];
}

// floorId: 이 번호보다 오래된 줄은 목록 밖(아직 안 불러온 지난 채팅)이라 넣지 않아요.
export function applyLineEvent(
  lines: ChatLine[],
  ev: LineEvent,
  floorId = 0,
): ChatLine[] {
  if (ev.type === "message") {
    if (ev.line.id < floorId || lines.some((l) => l.id === ev.line.id))
      return lines;
    return insertSorted(lines, ev.line);
  }
  if (ev.type === "hide") {
    let hit = false;
    const next = lines.map((l) => {
      if (l.id !== ev.id || l.state === "hidden") return l;
      hit = true;
      return {
        ...l,
        state: "hidden" as const,
        nickname: null,
        shownBody: null,
      };
    });
    return hit ? next : lines;
  }
  if (ev.type === "delete") {
    let hit = false;
    const next = lines.map((l) => {
      if (l.id !== ev.id || l.deleted) return l;
      hit = true;
      return { ...l, deleted: true, shownBody: null };
    });
    return hit ? next : lines;
  }
  if (ev.type === "edit") {
    const at = lines.findIndex((l) => l.id === ev.line.id);
    // 지운 글은 고친 알림이 늦게 와도 되살리지 않아요.
    if (at < 0 || lines[at].deleted) return lines;
    const next = lines.slice();
    next[at] = ev.line;
    return next;
  }
  const at = lines.findIndex((l) => l.id === ev.line.id);
  if (at < 0)
    return ev.line.id < floorId ? lines : insertSorted(lines, ev.line);
  const next = lines.slice();
  next[at] = ev.line;
  return next;
}

export function applyLineEvents(
  lines: ChatLine[],
  events: readonly LineEvent[],
  floorId = 0,
): ChatLine[] {
  return events.reduce((acc, ev) => applyLineEvent(acc, ev, floorId), lines);
}

// 서버에서 다시 읽은 한 쪽(page)을 합쳐요. 같은 번호는 서버 것이 이겨요.
export function mergeServerPage(
  lines: ChatLine[],
  page: readonly ChatLine[],
): ChatLine[] {
  if (page.length === 0) return lines;
  const byId = new Map(lines.map((l) => [l.id, l]));
  for (const p of page) byId.set(p.id, p);
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

// 최근 max줄만 들고 있어요. 잘라 냈으면 trimmed가 true예요(그때는 '이전 채팅 더 보기'가 다시 보여요).
export function trimLines(
  lines: ChatLine[],
  max: number,
): { lines: ChatLine[]; trimmed: boolean } {
  if (lines.length <= max) return { lines, trimmed: false };
  return { lines: lines.slice(lines.length - max), trimmed: true };
}

// 키무새 안내 줄(얼림·조치)을 어느 채팅 뒤에 둘지: 그 시각까지 온 마지막 채팅 번호(없으면 0)
export function afterIdAt(lines: readonly ChatLine[], iso: string): number {
  const t = Date.parse(iso);
  let after = 0;
  for (const l of lines) {
    if (Date.parse(l.createdAt) <= t) after = l.id;
    else break;
  }
  return after;
}

export type TimelineNote = { key: string; afterId: number };

// 채팅 줄과 안내 줄을 한 줄로 세워요. 안내 줄은 afterId 채팅 바로 뒤에 와요(0이면 맨 위).
export function placeNotes<N extends TimelineNote>(
  lines: readonly ChatLine[],
  notes: readonly N[],
): ({ kind: "line"; line: ChatLine } | { kind: "note"; note: N })[] {
  const sorted = [...notes].sort((a, b) => a.afterId - b.afterId);
  const out: ({ kind: "line"; line: ChatLine } | { kind: "note"; note: N })[] =
    [];
  let n = 0;
  while (n < sorted.length && sorted[n].afterId < (lines[0]?.id ?? Infinity))
    out.push({ kind: "note", note: sorted[n++] });
  for (let i = 0; i < lines.length; i++) {
    out.push({ kind: "line", line: lines[i] });
    const nextId = lines[i + 1]?.id ?? Infinity;
    while (n < sorted.length && sorted[n].afterId < nextId)
      out.push({ kind: "note", note: sorted[n++] });
  }
  return out;
}
