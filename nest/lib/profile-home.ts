// 가입 7 프로필 홈(12/7 석이 요청). DB my_profile_home()(DB 변경 28번)의 답을 화면 모양으로 바꿔요.
// 숫자는 모두 DB가 센 값이에요. 팔로잉만 이 브라우저의 키무새 팔로우(0 또는 1)예요.

export type ChatActivity = {
  kind: "chat";
  nestId: number;
  title: string;
  body: string | null;
  state: string;
  deleted: boolean;
  closed: boolean; // 닫힌 둥지의 채팅(12/8부터 본인에게도 글을 보여 주지 않음, DB 변경 31번)
  at: string;
};
export type VoteActivity = {
  kind: "vote";
  nestId: number;
  title: string;
  stock: string;
  direction: "up" | "down";
  at: string;
};
export type Activity = ChatActivity | VoteActivity;

export type ProfileHome = {
  joined: boolean;
  nickname: string | null;
  avatar: string | null;
  chatCount: number | null;
  feedsReceived: number | null;
  feedBadge: boolean;
  activities: Activity[];
};

export type ActivityFilter = "all" | "chat" | "vote";

// 고를 수 있는 그림 이름(room.ts PICKABLE_FACES와 같음, DB 26번의 check와 같음). 시험이 바로 읽게 여기에 둬요.
const FACE = /^face-(0[1-9]|1[0-9]|2[01])$/;

const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function parseProfileHome(raw: unknown): ProfileHome | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const activities: Activity[] = [];
  for (const c of Array.isArray(r.chats) ? r.chats : []) {
    const o = c as Record<string, unknown>;
    const nestId = num(o.nest_id);
    const at = str(o.at);
    if (nestId === null || !at) continue;
    activities.push({
      kind: "chat",
      nestId,
      title: str(o.title) ?? "",
      body: str(o.body),
      state: str(o.state) ?? "",
      deleted: o.deleted === true,
      closed: o.closed === true,
      at,
    });
  }
  for (const v of Array.isArray(r.votes) ? r.votes : []) {
    const o = v as Record<string, unknown>;
    const nestId = num(o.nest_id);
    const at = str(o.at);
    const direction = o.direction === "up" || o.direction === "down" ? o.direction : null;
    if (nestId === null || !at || !direction) continue;
    activities.push({ kind: "vote", nestId, title: str(o.title) ?? "", stock: str(o.stock) ?? "", direction, at });
  }
  activities.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return {
    joined: r.joined === true,
    nickname: str(r.nickname),
    avatar: typeof r.avatar === "string" && FACE.test(r.avatar) ? r.avatar : null,
    chatCount: num(r.chat_count),
    feedsReceived: num(r.feeds_received),
    feedBadge: r.feed_badge === true,
    activities,
  };
}

export function filterActivities(list: Activity[], filter: ActivityFilter): Activity[] {
  return filter === "all" ? list : list.filter((a) => a.kind === filter);
}

// 활동 줄의 글. 가린 채팅 · 지운 채팅 · 닫힌 둥지의 채팅은 글을 보여 주지 않아요.
export function activityText(a: Activity): string {
  if (a.kind === "vote") return `${a.stock} · ${a.direction === "up" ? "오른다" : "내린다"}에 투표했어요`;
  if (a.deleted) return "삭제된 채팅입니다";
  if (a.closed) return "닫힌 둥지의 채팅이에요";
  if (a.state === "hidden" || a.body === null) return "가린 채팅";
  return a.body;
}
