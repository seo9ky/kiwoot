// 04 '실시간 인기 채팅방'의 영웅문S# 종목방을 가상 종목방 DB로(12/10 석이 요청).
// 사람 수 · 미리보기 · 채팅 줄은 DB 변경 36번의 stock_room_info() · stock_room_page()가 돌려준 값만 써요.
// 사람 수는 그 방에 글을 쓴 가상 이용자 수를 SQL이 센 것이에요(숫자를 정해 넣지 않아요, 루트 CLAUDE.md 3절 8번).
// 글은 활동 엔진(lib/crowd/engine.ts의 hotRooms)과 채우기 스크립트(npm run crowd:backfill)가 문장 묶음에서 골라 넣어요.

// 이 파일에는 import가 없어요(node 시험과 Next가 같이 읽게). 방 목록은 lib/demo-community.ts의 HOST_ROOMS예요.

export type RoomInfo = { people: number; nick: string | null; message: string | null; at: string | null };
export type RoomLine = { id: number; nick: string; message: string; time: string };

const SEOUL = 9 * 60 * 60_000;

/** '13:05'(서울 시각). 못 읽으면 빈 글 */
export function roomTime(iso: string | null | undefined): string {
  const t = Date.parse(iso ?? "");
  if (!Number.isFinite(t)) return "";
  const d = new Date(t + SEOUL);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

/** stock_room_info()의 줄들 → 종목 id마다 요약. 모양이 틀린 줄은 버려요 */
export function toRoomInfo(rows: unknown): Map<string, RoomInfo> {
  const out = new Map<string, RoomInfo>();
  if (!Array.isArray(rows)) return out;
  for (const r of rows as Record<string, unknown>[]) {
    if (!r || typeof r.stock_id !== "string") continue;
    const people = Number(r.people);
    if (!Number.isFinite(people) || people < 0) continue;
    out.set(r.stock_id, {
      people,
      nick: typeof r.last_nickname === "string" ? r.last_nickname : null,
      message: typeof r.last_body === "string" ? r.last_body : null,
      at: typeof r.last_at === "string" ? r.last_at : null,
    });
  }
  return out;
}

/** stock_room_page()의 줄들(새 글부터) → 화면 순서(옛 글부터) */
export function toRoomLines(rows: unknown): RoomLine[] | null {
  if (!Array.isArray(rows)) return null;
  const out: RoomLine[] = [];
  for (const r of rows as Record<string, unknown>[]) {
    if (!r || typeof r.body !== "string" || typeof r.nickname !== "string") continue;
    const id = Number(r.id);
    if (!Number.isFinite(id)) continue;
    out.push({ id, nick: r.nickname, message: r.body, time: roomTime(r.created_at as string) });
  }
  return out.reverse();
}

/** 사람 수가 많은 방부터(같으면 원래 순서). 04 카드는 이 앞 세 방을 보여요 */
export function byPeople<T extends { stockId: string }>(rooms: readonly T[], info: Map<string, RoomInfo> | null): T[] {
  if (!info || info.size === 0) return rooms.slice();
  return rooms
    .map((r, i) => ({ r, i, n: info.get(r.stockId)?.people ?? -1 }))
    .sort((a, b) => b.n - a.n || a.i - b.i)
    .map((x) => x.r);
}
