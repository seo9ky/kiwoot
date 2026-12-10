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
import { SANCTION_NAME, toSanctionKind } from "@/lib/chat-text";
import { forgetJoinState, joinState } from "@/lib/join";
import { readJoined, readScraps } from "@/lib/marks";
import { storageGet, storageRemove } from "@/lib/safe-storage";
import { parseSeenCookie, seenClearLine, seenCookieRaw } from "@/lib/seen";
import {
  ACCOUNT_KEYS,
  deployLabel,
  MARK_KEYS,
  MINE_PREFIX,
  sanctionUntilText,
  shortId,
} from "@/lib/settings";
import { getSupabaseBrowser } from "@/lib/supabase-browser";

// 01 '설정' 아이콘을 누르면 뜨는 설정 창(12/8 석이 요청. 전에는 1초 길게 누르면 '들어가 봄'만 지웠어요).
// 내 정보 · 둥지 지킴이 제재 · 이 브라우저의 기록 지우기 · 운영자 화면 · 서버와 웹 앱 정보를 둬요.
// 홈 화면 웹 앱은 사파리와 쿠키 · 저장소를 따로 쓰고 주소창이 없어서, 웹 앱 안에서 지우는 길이 여기예요.
// 기록 지우기는 이 브라우저의 기록뿐이고 DB는 건드리지 않아요. 지우기 · 해제는 두 번 눌러요.
// 12/10 석이 요청: 모양을 다듬고(내 정보 카드 · 숫자 세 칸 · 앱 정보는 접어 둠), '둥지 지킴이 제재'를 더했어요.
// 제재 해제는 리허설 · 시연 중 발표자 계정이 걸렸을 때 이어 가려는 점검용이에요(가안). DB `lift_my_sanctions()`(DB 변경 45번)가
// 로그인한 본인의 지금 걸린 조치만 끝내고, 위반 기록은 그대로라 다음 위반은 횟수를 이어서 세요.

type MySanction = { id: number; kind: string; nestId: number; endsAt: string; reason: string };

type Info = {
  userId: string | null;
  signedIn: boolean | null; // null: DB 연결 없음
  nickname: string | null;
  joined: boolean | null; // null: 모름
  seen: number;
  scraps: number;
  joinedNests: number;
  follow: boolean;
  sanctions: MySanction[] | null; // null: 못 읽음
  dbMs: number | null; // null: 응답 없음
  nests: number | null;
  standalone: boolean;
  screen: string;
};

type Action = "seen" | "marks" | "all";
type Asking = Action | "lift";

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
    sanctions: null,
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
    // 내 조치는 본인만 읽을 수 있어요(sanctions의 '본인만 읽기' 정책). 지금 걸려 있는 것만.
    try {
      const { data, error } = await db
        .from("sanctions")
        .select("id, kind, nest_id, ends_at, reason")
        .gt("ends_at", new Date().toISOString())
        .order("ends_at", { ascending: false })
        .limit(20);
      if (!error) {
        base.sanctions = ((data ?? []) as { id: number; kind: string; nest_id: number; ends_at: string; reason: string }[]).map(
          (s) => ({ id: s.id, kind: s.kind, nestId: s.nest_id, endsAt: s.ends_at, reason: s.reason }),
        );
      }
    } catch {
      // 못 읽으면 null
    }
  } else if (base.signedIn === false) {
    base.joined = false;
    base.sanctions = [];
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
  const [asking, setAsking] = useState<Asking | null>(null);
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

  async function lift() {
    setBusy(true);
    try {
      const db = getSupabaseBrowser();
      if (!db) {
        setNotice("DB 연결 설정 전이에요");
        return;
      }
      const { data, error } = await db.rpc("lift_my_sanctions");
      if (error) {
        // PGRST202: 함수가 아직 없어요(DB 변경 45번 전)
        setNotice(error.code === "PGRST202" ? "아직 해제할 수 없어요(DB 준비 전)" : "해제하지 못했어요");
        return;
      }
      const res = data as { ok?: boolean; lifted?: number } | null;
      setNotice(res?.ok ? `제재 ${res.lifted ?? 0}건을 해제했어요` : "로그인 전이라 해제할 제재가 없어요");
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
          <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/45 backdrop-blur-[2px]" onClick={close}>
            <div
              ref={sheet}
              role="dialog"
              aria-modal="true"
              aria-labelledby="settings-title"
              tabIndex={-1}
              className="max-h-[88dvh] w-full max-w-[440px] overflow-y-auto rounded-t-[28px] bg-[#f5f5f9] px-[18px] pt-[10px] text-[#1b1a23] shadow-[0_-8px_30px_rgba(40,20,90,0.18)] outline-none"
              style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 24px)" }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mx-auto h-[5px] w-[38px] rounded-full bg-[#d9d8e2]" aria-hidden />
              <div className="flex h-[52px] items-center justify-between pt-[4px]">
                <h2 id="settings-title" className="text-[22px] leading-[1.2] font-bold tracking-[-0.44px]">
                  설정
                </h2>
                <button
                  type="button"
                  onClick={close}
                  aria-label="닫기"
                  className="flex size-[34px] items-center justify-center rounded-full bg-[#e9e8f0] text-[#6b6880] active:opacity-70"
                >
                  <svg aria-hidden viewBox="0 0 16 16" className="size-[14px]" fill="none">
                    <path d="M3.5 3.5l9 9m0-9l-9 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                </button>
              </div>

              <ProfileCard info={info} />

              <Section title="둥지 지킴이 제재">
                <SanctionBox
                  info={info}
                  asking={asking === "lift"}
                  busy={busy}
                  onAsk={() => setAsking("lift")}
                  onCancel={() => setAsking(null)}
                  onLift={lift}
                />
              </Section>

              <Section title="초기화">
                {ACTIONS.map((a) => (
                  <div key={a.id} className="border-b border-[#f0eff5] last:border-b-0">
                    {asking === a.id ? (
                      <Confirm
                        text="정말 지울까요?"
                        okLabel="지우기"
                        busy={busy}
                        onOk={() => run(a.id)}
                        onCancel={() => setAsking(null)}
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setAsking(a.id)}
                        className="flex w-full items-center gap-[12px] py-[13px] text-left active:opacity-70"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15px] leading-[1.3] font-medium text-[#222]">{a.label}</span>
                          <span className="mt-[3px] block text-[12.5px] leading-[1.4] text-[#8f8ca3]">{a.note}</span>
                        </span>
                        <Chevron />
                      </button>
                    )}
                  </div>
                ))}
              </Section>

              <Section title="관리자">
                <Link href="/operator" className="flex items-center gap-[12px] py-[13px] active:opacity-70">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] leading-[1.3] font-medium text-[#222]">운영자 화면</span>
                    <span className="mt-[3px] block text-[12.5px] leading-[1.4] text-[#8f8ca3]">운영자 암호를 넣어야 들어가요</span>
                  </span>
                  <Chevron />
                </Link>
              </Section>

              <details className="group mt-[14px] rounded-[18px] bg-white px-[16px]">
                <summary className="flex cursor-pointer list-none items-center justify-between py-[13px] text-[15px] font-medium text-[#222] [&::-webkit-details-marker]:hidden">
                  앱 정보
                  <span className="transition-transform duration-200 group-open:rotate-90 motion-reduce:transition-none">
                    <Chevron />
                  </span>
                </summary>
                <div className="pb-[6px]">
                  <Row label="배포" value={deploy} />
                  <Row label="서버 지역" value="서울 (icn1)" />
                  <Row label="DB 연결" value={dbText(info)} />
                  <Row
                    label="화면"
                    value={info ? `${info.standalone ? "홈 화면 웹 앱" : "브라우저"} · ${info.screen}` : "…"}
                  />
                </div>
              </details>
            </div>
          </div>,
          document.body,
        )}
      {notice &&
        createPortal(
          <p
            role="status"
            className="pointer-events-none fixed left-1/2 z-30 -translate-x-1/2 rounded-full bg-[#1b1a23]/85 px-[18px] py-[10px] text-[14px] leading-[1.2] whitespace-nowrap text-white"
            style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 220px)" }}
          >
            {notice}
          </p>,
          document.body,
        )}
    </>
  );
}

// 내 정보 카드: 이름 첫 글자 원 · 닉네임 · 로그인 · 가입 배지, 아래 숫자 세 칸과 키무새 팔로우
function ProfileCard({ info }: { info: Info | null }) {
  const name = info?.nickname ?? null;
  const joined = info?.joined;
  return (
    <section className="mt-[6px] rounded-[20px] bg-white px-[16px] pt-[16px] pb-[14px]">
      <div className="flex items-center gap-[12px]">
        <span
          aria-hidden
          className="flex size-[48px] shrink-0 items-center justify-center rounded-full bg-linear-to-br from-[#8c6bff] to-[#5a35d6] text-[20px] font-bold text-white"
        >
          {name ? [...name][0] : "?"}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-[6px]">
            <span className="truncate text-[17px] leading-[1.3] font-bold">{info ? (name ?? "닉네임 없음") : "…"}</span>
            {joined !== null && joined !== undefined && (
              <span
                className={`shrink-0 rounded-full px-[8px] py-[2px] text-[11.5px] leading-[1.3] font-medium ${
                  joined ? "bg-[#efeaff] text-[#6a42de]" : "bg-[#f0eff5] text-[#8f8ca3]"
                }`}
              >
                {joined ? "가입함" : "가입 전"}
              </span>
            )}
          </span>
          <span className="mt-[2px] block truncate text-[13px] leading-[1.3] text-[#8f8ca3]">{loginText(info)}</span>
        </span>
      </div>
      <div className="mt-[14px] grid grid-cols-3 gap-[8px]">
        <Stat label="들어가 본 둥지" value={info?.seen} />
        <Stat label="스크랩" value={info?.scraps} />
        <Stat label="참여한 둥지" value={info?.joinedNests} />
      </div>
      <p className="mt-[10px] flex items-center justify-between text-[12.5px] leading-[1.4] text-[#8f8ca3]">
        <span>키무새 팔로우 {info ? (info.follow ? "켬" : "끔") : "…"}</span>
        <span>기록은 이 브라우저에만 남아요</span>
      </p>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: number | undefined }) {
  return (
    <div className="flex flex-col items-center gap-[3px] rounded-[14px] bg-[#f7f6fb] py-[10px]">
      <span className="text-[18px] leading-[1.2] font-bold">{value ?? "…"}</span>
      <span className="text-[11.5px] leading-[1.2] text-[#8f8ca3]">{label}</span>
    </div>
  );
}

function SanctionBox({
  info,
  asking,
  busy,
  onAsk,
  onCancel,
  onLift,
}: {
  info: Info | null;
  asking: boolean;
  busy: boolean;
  onAsk: () => void;
  onCancel: () => void;
  onLift: () => void;
}) {
  if (!info) return <p className="py-[14px] text-[14px] text-[#8f8ca3]">불러오는 중…</p>;
  const list = info.sanctions;
  if (list === null) return <p className="py-[14px] text-[14px] text-[#8f8ca3]">제재를 불러오지 못했어요</p>;
  if (list.length === 0)
    return (
      <p className="flex items-center gap-[8px] py-[14px] text-[14px] leading-[1.3] text-[#4b4862]">
        <span aria-hidden className="flex size-[20px] items-center justify-center rounded-full bg-[#e6f6ee] text-[#1f9d63]">
          <svg viewBox="0 0 16 16" className="size-[12px]" fill="none">
            <path d="M3.5 8.5l3 3 6-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        지금 걸린 제재가 없어요
      </p>
    );
  return (
    <div className="py-[6px]">
      <ul className="flex flex-col">
        {list.map((s) => (
          <li key={s.id} className="flex items-start gap-[10px] border-b border-[#f0eff5] py-[10px] last:border-b-0">
            <span className="mt-[1px] shrink-0 rounded-full bg-[#fdecef] px-[9px] py-[3px] text-[12px] leading-[1.3] font-bold text-[#d6335c]">
              {SANCTION_NAME[toSanctionKind(s.kind)]}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] leading-[1.35] text-[#222]">
                {s.kind === "week" || s.kind === "suspend" || s.kind === "ban" ? "모든 둥지" : `${s.nestId}번 둥지`} ·{" "}
                {sanctionUntilText(s.kind, s.endsAt)}
              </span>
              <span className="mt-[2px] block truncate text-[12.5px] leading-[1.4] text-[#8f8ca3]">{s.reason}</span>
            </span>
          </li>
        ))}
      </ul>
      {asking ? (
        <Confirm
          text="모두 해제할까요? 위반 기록은 그대로 남아요"
          okLabel="해제"
          busy={busy}
          onOk={onLift}
          onCancel={onCancel}
        />
      ) : (
        <button
          type="button"
          onClick={onAsk}
          className="mt-[6px] mb-[8px] h-[44px] w-full rounded-[14px] bg-[#6a42de] text-[15px] font-bold text-white active:opacity-80"
        >
          제재 모두 해제
        </button>
      )}
    </div>
  );
}

function Confirm({
  text,
  okLabel,
  busy,
  onOk,
  onCancel,
}: {
  text: string;
  okLabel: string;
  busy: boolean;
  onOk: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-[10px] py-[11px]">
      <span className="min-w-0 text-[14px] leading-[1.35] text-[#222]">{text}</span>
      <span className="flex shrink-0 gap-[6px]">
        <button
          type="button"
          disabled={busy}
          onClick={onOk}
          className="h-[34px] rounded-full bg-[#e8457a] px-[14px] text-[13.5px] font-bold text-white disabled:opacity-50"
        >
          {okLabel}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="h-[34px] rounded-full bg-[#f0eff5] px-[14px] text-[13.5px] text-[#4b4862]"
        >
          취소
        </button>
      </span>
    </div>
  );
}

function Chevron() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="size-[16px] shrink-0 text-[#b9b7c7]" fill="none">
      <path d="M6 3.5L10.5 8 6 12.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-[18px]">
      <h3 className="mb-[8px] px-[4px] text-[13px] leading-[1.2] font-bold text-[#8f8ca3]">{title}</h3>
      <div className="rounded-[18px] bg-white px-[16px]">{children}</div>
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-[12px] border-t border-[#f0eff5] py-[10px]">
      <span className="shrink-0 text-[14px] leading-[1.3] text-[#8f8ca3]">{label}</span>
      <span className="text-right text-[14px] leading-[1.3] break-all text-[#222]">{value}</span>
    </div>
  );
}

function loginText(info: Info | null): string {
  if (!info) return "…";
  if (info.signedIn === null) return "DB 연결 없음";
  if (!info.signedIn) return "로그인 전";
  return `익명 로그인 · ${shortId(info.userId) ?? "?"}`;
}

function dbText(info: Info | null): string {
  if (!info) return "…";
  if (info.dbMs === null) return "연결 안 됨";
  return `연결됨 · ${info.dbMs}ms${info.nests !== null ? ` · 둥지 ${info.nests}개` : ""}`;
}
