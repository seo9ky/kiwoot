"use client";
/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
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
import { avatarFor, faceSrc, PICKABLE_FACES, postTime } from "@/lib/room";
import { getSupabaseBrowser } from "@/lib/supabase-browser";

// 가입 7 프로필 홈(12/7 석이 요청, 피그마 '가입 7 · 프로필 홈' 기준). 04 머리 줄의 사람 아이콘에서 와요.
// 가입 전이면 가입 화면으로 보내요. 숫자는 DB my_profile_home()(DB 변경 28번)이 센 값이에요.
// 피그마와 다른 점: '팔로워' 자리는 사람끼리 팔로우하는 기능이 없어 '받은 모이'(내 채팅이 받은 모이 수),
// '팔로잉'은 이 브라우저의 키무새 팔로우(0 · 1), 칩은 '게시글 · 댓글 · 체결내역' 대신 키웃키웃 활동인 '채팅 · 투표'.
// 설정 아이콘은 모양만 있어요. '프로필 편집'은 그림만 바꿔요(닉네임은 처음 한 번 정해요).

type Load =
  | { kind: "loading" }
  | { kind: "no_config" }
  | { kind: "error" }
  | { kind: "ready"; home: Home; partial: boolean };
type Tab = "activity" | "invest" | "badge";

const FOLLOW_KEY = "kiwoot-follow-kimusae";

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
  const [filter, setFilter] = useState<ActivityFilter>("all");
  const [editing, setEditing] = useState(false);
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
    })();
    return () => {
      live = false;
    };
  }, [router]);

  const home = load.kind === "ready" ? load.home : null;
  const nickname = home?.nickname ?? "";

  return (
    <main className="flex min-h-dvh w-full flex-col bg-white pt-[calc(env(safe-area-inset-top)+8px)] pb-[env(safe-area-inset-bottom)]">
      <header className="flex h-[44px] shrink-0 items-center justify-between px-[8px]">
        <Link
          href="/community"
          aria-label="뒤로"
          className="flex size-[44px] items-center justify-center"
        >
          <img src="/figma/join7/icon-back.svg" alt="" className="size-[24px]" />
        </Link>
        <span className="flex size-[44px] items-center justify-center" aria-hidden>
          <img src="/figma/join7/icon-settings.svg" alt="" className="size-[24px]" />
        </span>
      </header>

      {load.kind === "loading" && <p className="px-[24px] pt-[24px] text-[14px] text-[#999]">불러오는 중이에요.</p>}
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
              src={avatarFor(nickname, home.avatar)}
              alt=""
              className="size-[60px] shrink-0 rounded-full object-cover"
            />
            <h1 className="min-w-0 truncate text-[20px] font-bold leading-[1.3] text-[#222]">{nickname}</h1>
          </section>

          <dl className="flex h-[52px] items-end px-[24px] pb-[6px]">
            <Stat label="의견" value={home.chatCount} />
            <Stat label="받은 모이" value={home.feedsReceived} />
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

          {tab === "activity" && (
            <>
              <div className="flex gap-[8px] px-[24px] pt-[14px]">
                <Chip on={filter === "all"} onClick={() => setFilter("all")}>전체</Chip>
                <Chip on={filter === "chat"} onClick={() => setFilter("chat")}>채팅</Chip>
                <Chip on={filter === "vote"} onClick={() => setFilter("vote")}>투표</Chip>
              </div>
              <ActivityList home={home} filter={filter} partial={load.kind === "ready" && load.partial} />
            </>
          )}
          {tab === "invest" && <Empty lines={["투자정보는 영웅문S#에서 볼 수 있어요."]} />}
          {tab === "badge" && <Badge earned={home.feedBadge} />}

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
      className={`h-[30px] rounded-full px-[14px] text-[14px] leading-[18px] ${
        on ? "bg-[#333] font-bold text-white" : "bg-[#f4f4f4] font-medium text-[#999]"
      }`}
    >
      {children}
    </button>
  );
}

function Empty({ lines }: { lines: string[] }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-[12px] py-[120px]">
      <img src="/figma/join7/icon-doc.svg" alt="" className="size-[44px]" />
      <p className="text-center text-[14px] leading-[20px] text-[#999]">
        {lines.map((l) => (
          <span key={l} className="block">{l}</span>
        ))}
      </p>
    </div>
  );
}

function ActivityList({ home, filter, partial }: { home: Home; filter: ActivityFilter; partial: boolean }) {
  const list = filterActivities(home.activities, filter);
  if (partial || list.length === 0)
    return <Empty lines={["아직 활동 내역이 없어요.", "활동을 시작하면 여기에 보여요."]} />;
  return (
    <ul className="pt-[8px]">
      {list.map((a, i) => {
        const text = activityText(a);
        const dim = a.kind === "chat" && (a.deleted || a.state === "hidden" || a.body === null);
        return (
          <li key={`${a.kind}-${a.nestId}-${a.at}-${i}`}>
            <Link href={`/nest/${a.nestId}`} className="block border-b border-[#f2f2f2] px-[24px] py-[14px]">
              <span className="flex items-center gap-[8px] text-[12px] leading-[16px] text-[#999]">
                <span className="shrink-0 rounded-[4px] bg-[#f4f1ff] px-[6px] py-[1px] text-[#6e5cff]">
                  {a.kind === "chat" ? "채팅" : "투표"}
                </span>
                <span className="min-w-0 flex-1 truncate">{a.title}</span>
                <span className="shrink-0">{postTime(a.at)}</span>
              </span>
              <span className={`mt-[6px] line-clamp-2 block text-[15px] leading-[21px] ${dim ? "text-[#aaa]" : "text-[#222]"}`}>
                {text}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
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
            최근 30일 동안 내 채팅이 모이를 10개 넘게 받으면 채팅 닉네임 옆에 붙어요.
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
