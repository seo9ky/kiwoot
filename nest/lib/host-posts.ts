// 04 '지금 주목받고 있는 토론' 카드에서 누른 좋아요 · 스크랩 · 내 댓글(12/9 동동 요청, 석이 확인 필요).
// 이 브라우저(localStorage `kiwoot-host-posts`)에만 남겨요. 서버 · DB · 다른 사람에게 보내지 않고,
// 둥지 채팅 · 둥지 지킴이 · 신호 · 투표와 이어지지 않아요. 프로필 홈의 '최근활동' · '투자정보' 탭이 읽어요.
// 여기에는 계산만 둬요(저장소 읽고 쓰기는 HostControls.tsx · ProfileHome.tsx). 시험: host-posts.test.mjs

export type PostMark = {
  author: string;
  tag: string;
  liked: string | null; // 누른 시각(ISO). 안 눌렀으면 null
  scrapped: string | null;
  comments: { text: string; at: string }[];
};
/** 글 제목 → 내가 한 것 */
export type HostPosts = Record<string, PostMark>;

const MAX_COMMENTS = 50; // 글마다 최근 50개까지
const MAX_TEXT = 200;

const str = (v: unknown): string | null => (typeof v === "string" ? v : null);

export function parseHostPosts(raw: string | null | undefined): HostPosts {
  let data: unknown;
  try {
    data = JSON.parse(raw || "{}");
  } catch {
    return {};
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return {};
  const out: HostPosts = {};
  for (const [title, v] of Object.entries(data as Record<string, unknown>)) {
    if (!v || typeof v !== "object") continue;
    const o = v as Record<string, unknown>;
    const comments = (Array.isArray(o.comments) ? o.comments : [])
      .map((c) => {
        const r = (c ?? {}) as Record<string, unknown>;
        const text = str(r.text);
        const at = str(r.at);
        return text && at ? { text: text.slice(0, MAX_TEXT), at } : null;
      })
      .filter((c): c is { text: string; at: string } => c !== null)
      .slice(-MAX_COMMENTS);
    out[title] = { author: str(o.author) ?? "", tag: str(o.tag) ?? "", liked: str(o.liked), scrapped: str(o.scrapped), comments };
  }
  return out;
}

/** 좋아요 · 스크랩을 켜고 끄거나 댓글을 하나 더해요. 아무것도 안 남은 글은 지워요. */
export function markPost(
  posts: HostPosts,
  post: { title: string; author: string; tag: string },
  change: { liked?: boolean; scrapped?: boolean; comment?: string },
  now: string,
): HostPosts {
  const old = posts[post.title] ?? { author: post.author, tag: post.tag, liked: null, scrapped: null, comments: [] };
  const next: PostMark = { ...old, author: post.author, tag: post.tag };
  if (change.liked !== undefined) next.liked = change.liked ? now : null;
  if (change.scrapped !== undefined) next.scrapped = change.scrapped ? now : null;
  const text = change.comment?.trim().slice(0, MAX_TEXT);
  if (text) next.comments = [...old.comments, { text, at: now }].slice(-MAX_COMMENTS);
  const rest = { ...posts };
  delete rest[post.title];
  return next.liked || next.scrapped || next.comments.length > 0 ? { ...rest, [post.title]: next } : rest;
}

/** 둥지 스크랩을 누른 시각(localStorage `kiwoot-scrap-at`, lib/marks.ts가 씀): 둥지 번호 → ISO */
export function parseScrapTimes(raw: string | null | undefined): Record<string, string> {
  try {
    const data = JSON.parse(raw || "{}");
    if (!data || typeof data !== "object" || Array.isArray(data)) return {};
    return Object.fromEntries(Object.entries(data).filter((e): e is [string, string] => typeof e[1] === "string"));
  } catch {
    return {};
  }
}

export type LocalActivity = {
  kind: "comment" | "like" | "scrap";
  title: string;
  text: string;
  at: string | null; // 모르면 null(예전에 누른 둥지 스크랩). 맨 아래로 가요.
  href: string;
};

/** 프로필 홈 '최근활동'에 더할 줄. 새것부터. */
export function localActivities(posts: HostPosts, nestScraps: { id: number; title: string | null; at: string | null }[]): LocalActivity[] {
  const list: LocalActivity[] = [];
  for (const [title, p] of Object.entries(posts)) {
    for (const c of p.comments) list.push({ kind: "comment", title, text: c.text, at: c.at, href: "/community" });
    if (p.liked) list.push({ kind: "like", title, text: "토론 글에 좋아요를 눌렀어요", at: p.liked, href: "/community" });
    if (p.scrapped) list.push({ kind: "scrap", title, text: "토론 글을 스크랩했어요", at: p.scrapped, href: "/community" });
  }
  for (const n of nestScraps)
    list.push({ kind: "scrap", title: n.title ?? "키웃키웃 둥지", text: "둥지를 스크랩했어요", at: n.at, href: `/nest/${n.id}` });
  return list.sort((a, b) => activityTime(b.at) - activityTime(a.at));
}

/** 줄 세우기에 쓰는 시각(ms). 모르면 0 */
export function activityTime(at: string | null): number {
  const t = at ? Date.parse(at) : NaN;
  return Number.isFinite(t) ? t : 0;
}

/** '투자정보' 탭: 스크랩한 토론 글. 새것부터. */
export function scrappedPosts(posts: HostPosts): { title: string; author: string; tag: string; at: string }[] {
  return Object.entries(posts)
    .filter(([, p]) => p.scrapped)
    .map(([title, p]) => ({ title, author: p.author, tag: p.tag, at: p.scrapped as string }))
    .sort((a, b) => activityTime(b.at) - activityTime(a.at));
}
