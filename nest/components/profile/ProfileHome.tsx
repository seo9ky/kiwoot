"use client";
/* eslint-disable @next/next/no-img-element */

import { BackButton, HEADER_ROW } from "@/components/KiwootHeader";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { joinCommunity } from "@/app/join/actions";
import { rememberMyAvatar } from "@/lib/avatars";
import { forgetJoinState, joinState } from "@/lib/join";
import {
  activityText,
  filterActivities,
  parseProfileHome,
  type ActivityFilter,
  type ProfileHome as Home,
} from "@/lib/profile-home";
import { activityTime, localActivities, parseHostPosts, parseScrapTimes, scrappedPosts, type LocalActivity } from "@/lib/host-posts";
import { SCRAP_AT_KEY, SCRAP_KEY } from "@/lib/marks";
import { avatarFor, DEFAULT_AVATAR_KEY, faceSrc, PICKABLE_FACES, postTime } from "@/lib/room";
import { storageGet } from "@/lib/safe-storage";
import { getSupabaseBrowser } from "@/lib/supabase-browser";
import { KimusaeLoading } from "@/components/KimusaeLoading";
import { Pager } from "@/components/Pager";
import { ScrollLock } from "@/components/ScrollLock";

// 가입 7 프로필 홈(12/7 석이 요청, 피그마 '가입 7 · 프로필 홈' 기준). 04 머리 줄의 사람 아이콘에서 와요.
// 가입 전이면 가입 화면으로 보내요. 숫자는 DB my_profile_home()(DB 변경 28번)이 센 값이에요.
// 피그마와 다른 점: '팔로워' 자리는 사람끼리 팔로우하는 기능이 없어 '받은 모이'(내 채팅이 받은 모이 수),
// '팔로잉'은 이 브라우저의 키무새 팔로우(0 · 1), 칩은 '게시글 · 댓글 · 체결내역' 대신 키웃키웃 활동인 '채팅 · 투표'.
// 12/9 동동 요청(석이 확인 필요): '최근활동'에 이 브라우저에 남긴 것도 같이 보여요 — 04 토론 카드의 내 댓글 · 좋아요 · 스크랩
// (lib/host-posts.ts)과 둥지 스크랩(lib/marks.ts). 칩에 '댓글 · 좋아요 · 스크랩'을 더했어요. '투자정보' 탭에는 스크랩한 토론 글을 모아요.
// 이 줄들은 DB가 아니라 이 브라우저의 기록이라 다른 기기에서는 보이지 않아요. 둥지 하트는 '내가 누른 것'을 읽는 DB 함수가 없어 넣지 않았어요.
// 머리 줄 오른쪽의 설정 아이콘(모양만 있던 것)은 12/9 동동 요청으로 뺐어요(그림 파일은 그대로 둠). '프로필 편집'은 그림만 바꿔요(닉네임은 처음 한 번 정해요).

type Load =
  | { kind: "loading" }
  | { kind: "no_config" }
  | { kind: "error" }
  | { kind: "ready"; home: Home; partial: boolean };
type Tab = "activity" | "invest" | "badge";

const FOLLOW_KEY = "kiwoot-follow-kimusae";
const POSTS_KEY = "kiwoot-host-posts";
type Filter = ActivityFilter | LocalActivity["kind"];
const SEP = "\u0001";
// 이 브라우저 기록 세 가지를 글 하나로 읽어요(값이 같으면 같은 글이라 다시 그리지 않아요).
const localSnapshot = () => [storageGet(POSTS_KEY) ?? "", storageGet(SCRAP_KEY) ?? "", storageGet(SCRAP_AT_KEY) ?? ""].join(SEP);
const KIND_NAME = { chat: "채팅", vote: "투표", comment: "댓글", like: "좋아요", scrap: "스크랩" } as const;

function subscribeStorage(cb: () => void) {
  window.addEventListener("storage", cb);
  return () => window.removeEventListener("storage", cb);
}
function followingCount(): number {
  try {
    return window.localStorage.getItem(FOLLOW_KEY) === "1" ? 1 : 0;
  } catch {
    return 0;
  }
}

export function ProfileHome() {
  const router = useRouter();
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [tab, setTab] = useState<Tab>("activity");
  const [filter, setFilter] = useState<Filter>("all");
  const localRaw = useSyncExternalStore(subscribeStorage, localSnapshot, () => SEP + SEP);
  const [nestTitles, setNestTitles] = useState<Record<number, string>>({});
  const { posts, scrapIds, scrapAt } = useMemo(() => {
    const [p, ids, at] = localRaw.split(SEP);
    let list: number[] = [];
    try {
      const raw = JSON.parse(ids || "[]");
      if (Array.isArray(raw)) list = raw.filter((n): n is number => Number.isInteger(n) && n > 0);
    } catch {
      // 못 읽으면 스크랩 없음으로 봐요.
    }
    return { posts: parseHostPosts(p), scrapIds: list, scrapAt: parseScrapTimes(at) };
  }, [localRaw]);

  // 스크랩한 둥지의 제목(둥지 목록과 같은 nests 읽기). 못 읽으면 제목 없이 보여요.
  useEffect(() => {
    if (scrapIds.length === 0) return;
    let live = true;
    const db = getSupabaseBrowser();
    if (!db) return;
    db.from("nests")
      .select("id, title")
      .in("id", scrapIds)
      .then(({ data }) => {
        if (!live || !Array.isArray(data)) return;
        const next: Record<number, string> = {};
        for (const r of data as { id: unknown; title: unknown }[])
          if (typeof r.id === "number" && typeof r.title === "string") next[r.id] = r.title;
        setNestTitles(next);
      });
    return () => {
      live = false;
    };
  }, [scrapIds]);

  const locals = useMemo(
    () => localActivities(posts, scrapIds.map((id) => ({ id, title: nestTitles[id] ?? null, at: scrapAt[id] ?? null }))),
    [posts, scrapIds, scrapAt, nestTitles],
  );
  const saved = useMemo(() => scrappedPosts(posts), [posts]);
  const [editing, setEditing] = useState(false);
  // 내 모이(DB 변경 41번 my_moi(), 43번부터 모이 받기 + 출석 + 투표 + 내 채팅이 받은 공감(하루 상한)). 41번 전이거나 못 읽으면 전처럼 '받은 모이'예요.
  const [myMoi, setMyMoi] = useState<number | null>(null);
  const following = useSyncExternalStore(subscribeStorage, followingCount, () => 0);

  useEffect(() => {
    let live = true;
    (async () => {
      const db = getSupabaseBrowser();
      if (!db) {
        setLoad({ kind: "no_config" });
        return;
      }
      const { data } = await db.auth.getSession();
      if (!live) return;
      // 로그인 기록이 없으면 가입 화면에서 로그인과 가입을 같이 해요.
      if (!data.session) {
        router.replace("/join");
        return;
      }
      const res = await db.rpc("my_profile_home");
      if (!live) return;
      if (res.error?.code === "PGRST202" || res.error?.code === "42883") {
        // 28번 전: 가입 상태만 읽고 숫자와 활동은 빼요.
        const s = await joinState();
        if (!live) return;
        if (!s) return setLoad({ kind: "error" });
        if (!s.joined) return router.replace("/join");
        setLoad({
          kind: "ready",
          partial: true,
          home: {
            joined: true,
            nickname: s.nickname,
            avatar: s.avatar,
            chatCount: null,
            feedsReceived: null,
            feedBadge: false,
            activities: [],
          },
        });
        return;
      }
      const home = res.error ? null : parseProfileHome(res.data);
      if (!home) return setLoad({ kind: "error" });
      if (!home.joined) return router.replace("/join");
      setLoad({ kind: "ready", home, partial: false });
      const moi = await db.rpc("my_moi");
      const total = (moi.data as { total?: unknown } | null)?.total;
      if (live && !moi.error && typeof total === "number") setMyMoi(total);
    })();
    return () => {
      live = false;
    };
  }, [router]);

  const home = load.kind === "ready" ? load.home : null;
  const nickname = home?.nickname ?? "";

  return (
    <main className="flex h-dvh w-full flex-col overflow-hidden bg-white pt-[calc(env(safe-area-inset-top)+8px)] pb-[env(safe-area-inset-bottom)]">
      {/* 고정 화면(12/11 석이 요청): 페이지는 움직이지 않고, 긴 목록은 아래 쪽 번호 · 좌우 밀기로 넘겨요. */}
      <ScrollLock />
      {/* 머리 줄은 05 · 07 · 08과 같은 규격이에요(12/10 석이 요청, HEADER_ROW). 뒤로는 전처럼 04로. */}
      <header className={HEADER_ROW}>
        <BackButton href="/community" />
      </header>

      {load.kind === "loading" && <KimusaeLoading scene="profile" />}
      {load.kind === "no_config" && (
        <p className="px-[24px] pt-[24px] text-[14px] text-[#999]">지금은 프로필을 볼 수 없어요.</p>
      )}
      {load.kind === "error" && (
        <p className="px-[24px] pt-[24px] text-[14px] text-[#999]">프로필을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p>
      )}

      {home && (
        <>
          <section className="flex items-center gap-[14px] px-[24px] pt-[8px]">
            <img
              src={avatarFor(nickname, home.avatar ?? DEFAULT_AVATAR_KEY)}
              alt=""
              className="size-[60px] shrink-0 rounded-full object-cover"
            />
            <h1 className="min-w-0 truncate text-[20px] font-bold leading-[1.3] text-[#222]">{nickname}</h1>
          </section>

          <dl className="flex h-[52px] items-end px-[24px] pb-[6px]">
            <Stat label="채팅" value={home.chatCount} />
            {myMoi !== null ? <Stat label="내 모이" value={myMoi} /> : <Stat label="받은 모이" value={home.feedsReceived} />}
            <Stat label="팔로잉" value={following} />
          </dl>

          <div className="px-[24px]">
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="h-[48px] w-full rounded-[16px] bg-[#f4f4f4] text-[15px] font-medium text-[#333]"
            >
              프로필 편집
            </button>
          </div>

          <nav className="mt-[20px] flex h-[32px] gap-[22px] px-[24px]" aria-label="프로필 탭">
            <TabButton on={tab === "activity"} onClick={() => setTab("activity")}>최근활동</TabButton>
            <TabButton on={tab === "invest"} onClick={() => setTab("invest")}>투자정보</TabButton>
            <TabButton on={tab === "badge"} onClick={() => setTab("badge")}>배지</TabButton>
          </nav>
          <div className="h-px w-full bg-[#eee]" />

          {/* 탭 아래 남은 높이를 목록이 다 채우고, 그 높이에 맞춰 쪽을 나눠요(components/Pager.tsx). */}
          <div className="flex min-h-0 flex-1 flex-col">
          {tab === "activity" && (
            <>
              <div className="flex shrink-0 gap-[8px] overflow-x-auto px-[24px] pt-[14px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <Chip on={filter === "all"} onClick={() => setFilter("all")}>전체</Chip>
                {(["chat", "vote", "comment", "like", "scrap"] as const).map((k) => (
                  <Chip key={k} on={filter === k} onClick={() => setFilter(k)}>{KIND_NAME[k]}</Chip>
                ))}
              </div>
              <ActivityList home={home} locals={locals} filter={filter} partial={load.kind === "ready" && load.partial} />
            </>
          )}
          {tab === "invest" &&
            (saved.length === 0 ? (
              <Empty lines={["스크랩한 토론 글이 여기에 모여요.", "투자정보는 영웅문S#에서 볼 수 있어요."]} />
            ) : (
              <>
                <p className="shrink-0 px-[24px] pt-[16px] text-[13px] leading-[18px] text-[#999]">스크랩한 토론 글 {saved.length}개</p>
                <Pager
                  label="스크랩한 토론 글"
                  listClassName="pt-[4px]"
                  items={saved.map((p) => (
                    <li key={p.title}>
                      <Link href="/community" className="block border-b border-[#f2f2f2] px-[24px] py-[14px]">
                        <span className="flex items-center gap-[8px] text-[12px] leading-[16px] text-[#999]">
                          <span className="shrink-0 rounded-[4px] bg-[#f4f1ff] px-[6px] py-[1px] text-[#6e5cff]">스크랩</span>
                          <span className="min-w-0 flex-1 truncate">
                            {p.author} · {p.tag}
                          </span>
                          <span className="shrink-0">{postTime(p.at)}</span>
                        </span>
                        <span className="mt-[6px] line-clamp-2 block text-[15px] leading-[21px] text-[#222]">{p.title}</span>
                      </Link>
                    </li>
                  ))}
                />
                <p className="shrink-0 px-[24px] py-[12px] text-center text-[13px] leading-[18px] text-[#aaa]">투자정보는 영웅문S#에서 볼 수 있어요.</p>
              </>
            ))}
          {tab === "badge" && <Badge earned={home.feedBadge} />}
          </div>

          {editing && (
            <EditSheet
              nickname={nickname}
              current={home.avatar}
              onClose={() => setEditing(false)}
              onSaved={(avatar) => {
                setEditing(false);
                setLoad((l) => (l.kind === "ready" ? { ...l, home: { ...l.home, avatar } } : l));
              }}
            />
          )}
        </>
      )}
    </main>
  );
}

function Stat({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="flex flex-1 items-center justify-center gap-[6px]">
      <dt className="text-[14px] leading-[17px] text-[#888]">{label}</dt>
      <dd className="text-[16px] font-bold leading-[20px] text-[#222]">{value === null ? "–" : value.toLocaleString("ko-KR")}</dd>
    </div>
  );
}

function TabButton({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`relative h-[32px] text-[17px] leading-[22px] ${on ? "font-bold text-[#222]" : "font-medium text-[#999]"}`}
    >
      <span className="block h-[22px]">{children}</span>
      {on && <span className="absolute bottom-0 left-0 h-[2px] w-full rounded-full bg-[#222]" />}
    </button>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`h-[30px] shrink-0 rounded-full px-[14px] text-[14px] leading-[18px] whitespace-nowrap ${
        on ? "bg-[#333] font-bold text-white" : "bg-[#f4f4f4] font-medium text-[#999]"
      }`}
    >
      {children}
    </button>
  );
}

function Empty({ lines }: { lines: string[] }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-[12px] py-[24px]">
      <img src="/figma/join7/icon-doc.svg" alt="" className="size-[44px]" />
      <p className="text-center text-[14px] leading-[20px] text-[#999]">
        {lines.map((l) => (
          <span key={l} className="block">{l}</span>
        ))}
      </p>
    </div>
  );
}

function ActivityList({ home, locals, filter, partial }: { home: Home; locals: LocalActivity[]; filter: Filter; partial: boolean }) {
  // DB의 채팅 · 투표와 이 브라우저의 댓글 · 좋아요 · 스크랩을 합쳐 새것부터 보여요.
  const fromDb = partial || filter === "comment" || filter === "like" || filter === "scrap" ? [] : filterActivities(home.activities, filter);
  const fromLocal = filter === "all" ? locals : locals.filter((a) => a.kind === filter);
  const list = [...fromDb, ...fromLocal].sort((a, b) => activityTime(b.at) - activityTime(a.at));
  if (list.length === 0) return <Empty lines={["아직 활동 내역이 없어요.", "활동을 시작하면 여기에 보여요."]} />;
  return (
    <Pager
      label="최근활동"
      listClassName="pt-[8px]"
      resetKey={filter}
      items={list.map((a, i) => {
        const text = "href" in a ? a.text : activityText(a);
        const dim = a.kind === "chat" && (a.deleted || a.state === "hidden" || a.body === null);
        return (
          <li key={`${a.kind}-${a.title}-${a.at}-${i}`}>
            <Link href={"href" in a ? a.href : `/nest/${a.nestId}`} className="block border-b border-[#f2f2f2] px-[24px] py-[14px]">
              <span className="flex items-center gap-[8px] text-[12px] leading-[16px] text-[#999]">
                <span className="shrink-0 rounded-[4px] bg-[#f4f1ff] px-[6px] py-[1px] text-[#6e5cff]">{KIND_NAME[a.kind]}</span>
                <span className="min-w-0 flex-1 truncate">{a.title}</span>
                {a.at && <span className="shrink-0">{postTime(a.at)}</span>}
              </span>
              <span className={`mt-[6px] line-clamp-2 block text-[15px] leading-[21px] ${dim ? "text-[#aaa]" : "text-[#222]"}`}>
                {text}
              </span>
            </Link>
          </li>
        );
      })}
    />
  );
}

function Badge({ earned }: { earned: boolean }) {
  return (
    <div className="px-[24px] pt-[20px]">
      <div className="flex items-center gap-[12px] rounded-[16px] border border-[#eee] p-[16px]">
        <span className={`flex size-[44px] shrink-0 items-center justify-center rounded-full ${earned ? "bg-[#f4f1ff]" : "bg-[#f4f4f4]"}`}>
          <img src="/figma/06/icon-moi.svg" alt="" className={`size-[24px] ${earned ? "" : "opacity-40 grayscale"}`} />
        </span>
        <span className="min-w-0">
          <span className="block text-[15px] font-bold leading-[20px] text-[#222]">
            모이 배지 {earned ? "· 받았어요" : ""}
          </span>
          <span className="mt-[4px] block text-[13px] leading-[18px] text-[#888]">
            최근 30일 모이가 많은 사람(모이를 모은 사람 15명 가운데 1명꼴)에게 붙어요. 모이는 리포트 끝 모이 받기 · 출석 · 투표 · 내 채팅이 받은 공감(하루 10개까지)으로 모아요.
          </span>
        </span>
      </div>
    </div>
  );
}

function EditSheet({
  nickname,
  current,
  onClose,
  onSaved,
}: {
  nickname: string;
  current: string | null;
  onClose: () => void;
  onSaved: (avatar: string) => void;
}) {
  const [pick, setPick] = useState<string | null>(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!pick || busy) return;
    setBusy(true);
    setError(null);
    const db = getSupabaseBrowser();
    const { data } = db ? await db.auth.getSession() : { data: { session: null } };
    const token = data.session?.access_token;
    if (!token) {
      setBusy(false);
      setError("로그인이 끊겼어요. 다시 열어 주세요.");
      return;
    }
    const res = await joinCommunity({ accessToken: token, nickname, avatar: pick });
    setBusy(false);
    if (!res.ok) {
      setError("바꾸지 못했어요. 잠시 뒤 다시 해 주세요.");
      return;
    }
    if (!res.avatar) return;
    rememberMyAvatar(res.nickname, res.avatar);
    forgetJoinState();
    onSaved(res.avatar);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="프로필 그림 바꾸기"
        className="w-full max-w-[440px] rounded-t-[20px] bg-white px-[20px] pb-[calc(env(safe-area-inset-bottom)+16px)] pt-[20px]"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-[18px] font-bold text-[#222]">프로필 그림 바꾸기</h2>
        <p className="mt-[6px] text-[13px] text-[#888]">닉네임은 바꿀 수 없어요.</p>
        <div className="mt-[16px] grid grid-cols-7 gap-[8px]">
          {PICKABLE_FACES.map((key, i) => {
            const on = pick === key;
            return (
              <button
                key={key}
                type="button"
                aria-label={`그림 ${i + 1}`}
                aria-pressed={on}
                onClick={() => setPick(key)}
                className={`relative aspect-square rounded-full ${on ? "ring-[3px] ring-[#6e5cff]" : ""}`}
              >
                <img src={faceSrc(key)} alt="" className="size-full rounded-full object-cover" />
              </button>
            );
          })}
        </div>
        {error && <p className="mt-[12px] text-[13px] text-[#e5484d]">{error}</p>}
        <div className="mt-[20px] flex gap-[8px]">
          <button
            type="button"
            onClick={onClose}
            className="h-[52px] w-[112px] shrink-0 rounded-[12px] bg-[#ececf0] text-[16px] font-bold text-[#222]"
          >
            닫기
          </button>
          <button
            type="button"
            onClick={save}
            disabled={!pick || pick === current || busy}
            className="h-[52px] flex-1 rounded-[12px] bg-[#001e5a] text-[16px] font-bold text-white disabled:bg-[#a9adbf]"
          >
            {busy ? "바꾸는 중" : "바꾸기"}
          </button>
        </div>
      </div>
    </div>
  );
}
