"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { forgetJoinState, joinState } from "@/lib/join";
import { readJoined, readScraps } from "@/lib/marks";
import { storageGet, storageRemove } from "@/lib/safe-storage";
import { parseSeenCookie, seenClearLine, seenCookieRaw } from "@/lib/seen";
import {
  ACCOUNT_KEYS,
  deployLabel,
  MARK_KEYS,
  MINE_PREFIX,
  shortId,
} from "@/lib/settings";
import { getSupabaseBrowser } from "@/lib/supabase-browser";

// 01 '설정' 아이콘을 누르면 뜨는 설정 창(12/8 석이 요청. 전에는 1초 길게 누르면 '들어가 봄'만 지웠어요).
// 내 정보 · 서버와 웹 앱 정보를 보여 주고, 이 브라우저의 기록 지우기와 운영자 화면 들어가기를 둬요.
// 홈 화면 웹 앱은 사파리와 쿠키 · 저장소를 따로 쓰고 주소창이 없어서, 웹 앱 안에서 지우는 길이 여기예요.
// 지우는 것은 이 브라우저의 기록뿐이고 DB는 건드리지 않아요. 지우기는 두 번 눌러요.

type Info = {
  userId: string | null;
  signedIn: boolean | null; // null: DB 연결 없음
  nickname: string | null;
  joined: boolean | null; // null: 모름
  seen: number;
  scraps: number;
  joinedNests: number;
  follow: boolean;
  dbMs: number | null; // null: 응답 없음
  nests: number | null;
  standalone: boolean;
  screen: string;
};

type Action = "seen" | "marks" | "all";

const ACTIONS: { id: Action; label: string; note: string }[] = [
  { id: "seen", label: "들어가 본 둥지 기록 지우기", note: "04 스토리 테두리가 다시 보라색이 돼요" },
  { id: "marks", label: "스크랩 · 참여 · 팔로우 기록 지우기", note: "둥지 보관함 조회 조건과 키무새 팔로우가 처음으로 돌아가요" },
  { id: "all", label: "모두 지우고 새 이용자로 시작", note: "로그아웃하고 닉네임 · 프로필 그림 기록까지 지워요. 다음에 들어가면 가입부터 해요" },
];

const DONE: Record<Action, string> = {
  seen: "들어가 본 기록을 지웠어요",
  marks: "스크랩 · 참여 · 팔로우 기록을 지웠어요",
  all: "새 이용자로 시작해요",
};

function removeMine() {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k?.startsWith(MINE_PREFIX)) keys.push(k);
    }
    keys.forEach((k) => storageRemove(k));
  } catch {
    // 저장소를 막아 둔 곳이면 지울 것도 없어요
  }
}

async function readInfo(): Promise<Info> {
  const standalone =
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const base: Info = {
    userId: null,
    signedIn: null,
    nickname: null,
    joined: null,
    seen: parseSeenCookie(seenCookieRaw(document.cookie)).length,
    scraps: readScraps().length,
    joinedNests: readJoined().length,
    follow: storageGet("kiwoot-follow-kimusae") === "1",
    dbMs: null,
    nests: null,
    standalone,
    screen: `${window.innerWidth}×${window.innerHeight}`,
  };
  const db = getSupabaseBrowser();
  if (!db) return base;
  try {
    const { data } = await db.auth.getSession();
    base.signedIn = !!data.session;
    base.userId = data.session?.user.id ?? null;
  } catch {
    // 로그인 상태를 못 읽으면 '모름'으로 둬요
  }
  const t0 = performance.now();
  try {
    const { count, error } = await db.from("nests").select("id", { count: "exact", head: true });
    if (!error) {
      base.dbMs = Math.round(performance.now() - t0);
      base.nests = count ?? null;
    }
  } catch {
    // 응답 없음
  }
  if (base.signedIn) {
    forgetJoinState();
    const j = await joinState();
    if (j) {
      base.joined = j.joined;
      base.nickname = j.nickname;
    }
  } else if (base.signedIn === false) {
    base.joined = false;
  }
  return base;
}

export function SettingsPanel({
  style,
  children,
}: {
  style: CSSProperties;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState<Info | null>(null);
  const [asking, setAsking] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);

  const refresh = useCallback(() => {
    readInfo().then(setInfo, () => setInfo(null));
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    setAsking(null);
    opener.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    sheet.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 1800);
    return () => window.clearTimeout(t);
  }, [notice]);

  async function run(action: Action) {
    setBusy(true);
    try {
      if (action === "seen" || action === "all") {
        try {
          document.cookie = seenClearLine();
        } catch {
          // 쿠키를 쓸 수 없는 곳
        }
      }
      if (action === "marks" || action === "all") MARK_KEYS.forEach((k) => storageRemove(k));
      if (action === "all") {
        ACCOUNT_KEYS.forEach((k) => storageRemove(k));
        removeMine();
        const db = getSupabaseBrowser();
        // 이 브라우저의 로그인만 끊어요(scope local). 다음에 둥지에 들어가면 새 익명 계정이 생겨요.
        if (db) await db.auth.signOut({ scope: "local" }).catch(() => undefined);
        forgetJoinState();
      }
      setNotice(DONE[action]);
    } finally {
      setAsking(null);
      setBusy(false);
      refresh();
    }
  }

  const deploy = deployLabel(
    process.env.KIWOOT_DEPLOY_ENV,
    process.env.KIWOOT_COMMIT,
    process.env.KIWOOT_BUILT_AT,
  );

  return (
    <>
      <button
        ref={opener}
        type="button"
        aria-label="설정"
        aria-haspopup="dialog"
        className="pointer-events-auto block cursor-pointer select-none [-webkit-touch-callout:none] [-webkit-tap-highlight-color:transparent]"
        style={style}
        onClick={() => {
          setInfo(null);
          setOpen(true);
          refresh();
        }}
      >
        <span aria-hidden>{children}</span>
      </button>
      {/* 아이콘 무리가 transform을 써서, 창과 안내는 body에 띄워야 화면 기준으로 놓여요 */}
      {open &&
        createPortal(
          <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/40" onClick={close}>
            <div
              ref={sheet}
              role="dialog"
              aria-modal="true"
              aria-labelledby="settings-title"
              tabIndex={-1}
              className="max-h-[86dvh] w-full max-w-[440px] overflow-y-auto rounded-t-[20px] bg-[#f4f1ff] px-[16px] pt-[8px] text-[#1b1a23] outline-none"
              style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 20px)" }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mx-auto mb-[8px] h-[5px] w-[40px] rounded-full bg-[#d6d1ea]" aria-hidden />
              <div className="flex h-[44px] items-center justify-between">
                <h2 id="settings-title" className="text-[20px] leading-[1.2] font-bold">
                  설정
                </h2>
                <button
                  type="button"
                  onClick={close}
                  className="h-[44px] px-[8px] text-[15px] text-[#6b6880]"
                >
                  닫기
                </button>
              </div>

              <Section title="내 정보">
                <Row label="로그인" value={loginText(info)} />
                <Row label="닉네임" value={info ? (info.nickname ?? "없음") : "…"} />
                <Row label="커뮤니티 가입" value={joinedText(info)} />
                <Row label="들어가 본 둥지" value={info ? `${info.seen}개` : "…"} />
                <Row
                  label="스크랩 · 참여"
                  value={info ? `${info.scraps}개 · ${info.joinedNests}개` : "…"}
                />
                <Row label="키무새 팔로우" value={info ? (info.follow ? "켬" : "끔") : "…"} />
                <p className="pt-[6px] text-[12px] leading-[1.4] text-[#8986a1]">
                  스크랩 · 참여 · 들어가 본 기록은 이 브라우저에만 남아요.
                </p>
              </Section>

              <Section title="서버 · 웹 앱">
                <Row label="배포" value={deploy} />
                <Row label="서버 지역" value="서울 (icn1)" />
                <Row label="DB 연결" value={dbText(info)} />
                <Row label="화면" value={info ? `${info.standalone ? "홈 화면 웹 앱" : "브라우저"} · ${info.screen}` : "…"} />
              </Section>

              <Section title="초기화">
                {ACTIONS.map((a) => (
                  <div key={a.id} className="border-b border-[#ebe7f7] py-[10px] last:border-b-0">
                    {asking === a.id ? (
                      <div className="flex items-center justify-between gap-[8px]">
                        <span className="text-[15px] leading-[1.3]">정말 지울까요?</span>
                        <span className="flex shrink-0 gap-[8px]">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => run(a.id)}
                            className="h-[36px] rounded-full bg-[#e8457a] px-[16px] text-[14px] font-bold text-white disabled:opacity-50"
                          >
                            지우기
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setAsking(null)}
                            className="h-[36px] rounded-full bg-[#ebe7f7] px-[16px] text-[14px] text-[#4b4862]"
                          >
                            취소
                          </button>
                        </span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setAsking(a.id)}
                        className="block w-full text-left"
                      >
                        <span className="block text-[15px] leading-[1.3] font-medium text-[#e8457a]">
                          {a.label}
                        </span>
                        <span className="mt-[2px] block text-[12px] leading-[1.4] text-[#8986a1]">
                          {a.note}
                        </span>
                      </button>
                    )}
                  </div>
                ))}
              </Section>

              <Section title="관리자">
                <Link
                  href="/operator"
                  className="flex items-center justify-between py-[10px] text-[15px] leading-[1.3] font-medium text-[#6c4cf5]"
                >
                  <span>
                    운영자 화면으로 들어가기
                    <span className="mt-[2px] block text-[12px] font-normal text-[#8986a1]">
                      운영자 암호를 넣어야 들어가요
                    </span>
                  </span>
                  <span aria-hidden>›</span>
                </Link>
              </Section>
            </div>
          </div>,
          document.body,
        )}
      {notice &&
        createPortal(
          <p
            role="status"
            className="pointer-events-none fixed left-1/2 z-30 -translate-x-1/2 rounded-full bg-black/70 px-[16px] py-[8px] text-[14px] leading-[1.2] whitespace-nowrap text-white"
            style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 220px)" }}
          >
            {notice}
          </p>,
          document.body,
        )}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-[12px]">
      <h3 className="mb-[6px] px-[4px] text-[13px] leading-[1.2] font-bold text-[#6b6880]">{title}</h3>
      <div className="rounded-[14px] bg-white px-[14px] py-[4px]">{children}</div>
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-[12px] border-b border-[#ebe7f7] py-[9px] last:border-b-0">
      <span className="shrink-0 text-[14px] leading-[1.3] text-[#6b6880]">{label}</span>
      <span className="text-right text-[14px] leading-[1.3] break-all">{value}</span>
    </div>
  );
}

function loginText(info: Info | null): string {
  if (!info) return "…";
  if (info.signedIn === null) return "DB 연결 없음";
  if (!info.signedIn) return "로그인 전";
  return `익명 로그인 · ${shortId(info.userId) ?? "?"}`;
}

function joinedText(info: Info | null): string {
  if (!info) return "…";
  if (info.joined === null) return "모름";
  return info.joined ? "가입함" : "가입 전";
}

function dbText(info: Info | null): string {
  if (!info) return "…";
  if (info.dbMs === null) return "연결 안 됨";
  return `연결됨 · ${info.dbMs}ms${info.nests !== null ? ` · 둥지 ${info.nests}개` : ""}`;
}
