"use client";
/* eslint-disable @next/next/no-img-element */

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { checkJoinNickname, joinCommunity, type NickCheck } from "@/app/join/actions";
import { PrivacyDoc, TermsDoc } from "@/components/join/docs";
import { rememberMyAvatar } from "@/lib/avatars";
import { forgetJoinState, joinState } from "@/lib/join";
import { saveNickname } from "@/lib/nickname";
import { NICKNAME_MAX, NICKNAME_TEXT } from "@/lib/nickname-text";
import { DEFAULT_AVATAR_SRC, faceSrc, PICKABLE_FACES } from "@/lib/room";
import { ensureSignedIn, getSupabaseBrowser } from "@/lib/supabase-browser";

// 커뮤니티 가입(12/7 석이 요청). 12/10 석이 요청으로 순서를 바꿨어요:
// 프로필(그림은 골라도 되고 안 골라도 됨) → 대표 계좌 → 커뮤니티 이용동의 → 이용약관 → 개인(신용)정보 동의서
// → '프로필을 등록하시겠습니까?' → 등록 완료(내 프로필 바로가기 · 키무새 인사). '확인'을 누르면 04 커뮤니티 탭으로 돌아가요.
// 동의서 두 화면은 끝까지 내려야 '동의'가 눌려요. 버튼 위는 흐리게 가려요(실제 앱 동의서 모양).
// 12/10 석이 요청: 화면마다 왼쪽 위 뒤로, 이용동의 필수 항목 셋은 하나씩 켜고 끄기(처음에는 모두 켜짐).
// 피그마와 다른 점(석이 요청): 위 진행 막대 없음, 그림은 새 얼굴 21장에서 고름, 동의는 버튼을 눌러야 넘어감,
// 동의서 로고 자리에 키움증권 로고, '가안 · 준법 검토 전' 표시 없음(동의 글은 준법 검토 전, docs/decisions.md).
// 가입 7 프로필 홈은 04 머리 줄의 사람 아이콘에서 들어가요(/profile, 12/7 석이가 정함).

type Step = "profile" | "account" | "agree" | "terms" | "privacy" | "done";
type Doc = "terms" | "privacy";
// 이용동의 화면의 필수 항목 셋(12/10 석이 요청: 하나씩 누르고 풀 수 있게, 처음에는 셋 다 동의한 채로 시작).
// 개인(신용)정보 두 항목은 같은 동의서(4-2)를 봐요.
type Item = "terms" | "privacyCollect" | "privacyProvide";
const ITEMS: { key: Item; doc: Doc; label: string }[] = [
  { key: "terms", doc: "terms", label: "커뮤니티 이용 동의" },
  { key: "privacyCollect", doc: "privacy", label: "개인(신용)정보 수집 · 이용 동의" },
  { key: "privacyProvide", doc: "privacy", label: "개인(신용)정보 제공 동의" },
];
const ITEMS_OF: Record<Doc, Item[]> = {
  terms: ["terms"],
  privacy: ["privacyCollect", "privacyProvide"],
};

const NAVY = "bg-[#001e5a]";
const BACK_TO = "/community";

function Shell({
  title,
  left,
  right,
  children,
  bottom,
  bodyRef,
  onScroll,
  fade,
}: {
  title?: string;
  left?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  bottom: ReactNode;
  bodyRef?: RefObject<HTMLDivElement | null>;
  onScroll?: () => void;
  /** 버튼 위를 흐리게 가려요(동의서 화면) */
  fade?: boolean;
}) {
  return (
    <main className="flex h-dvh w-full flex-col bg-white pt-[calc(env(safe-area-inset-top)+8px)]">
      <header className="relative flex h-[44px] shrink-0 items-center justify-center px-[56px]">
        <span className="absolute left-[8px] top-0">{left}</span>
        {title && (
          <h1 className="truncate text-[17px] font-bold leading-[1.2] text-[#222]">{title}</h1>
        )}
        <span className="absolute right-[8px] top-0">{right}</span>
      </header>
      <div className="relative min-h-0 flex-1">
        <div
          ref={bodyRef}
          onScroll={onScroll}
          className={`h-full overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${fade ? "pb-[40px]" : ""}`}
        >
          {children}
        </div>
        {fade && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[64px] bg-gradient-to-b from-white/0 via-white/70 to-white backdrop-blur-[3px] [mask-image:linear-gradient(to_bottom,transparent,black_60%)]"
          />
        )}
      </div>
      <div
        className={`shrink-0 px-[20px] pb-[calc(env(safe-area-inset-bottom)+12px)] pt-[8px] ${fade ? "" : "border-t border-[#f0f0f2]"}`}
      >
        {bottom}
      </div>
    </main>
  );
}

function IconButton({ label, src, onClick }: { label: string; src: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex size-[44px] items-center justify-center rounded-[12px]"
    >
      <img src={src} alt="" className="size-[24px]" />
    </button>
  );
}

function Primary({
  children,
  onClick,
  disabled,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`h-[56px] min-w-0 flex-1 rounded-[12px] text-[17px] font-bold text-white disabled:bg-[#a9adbf] ${NAVY}`}
    >
      {children}
    </button>
  );
}

function Secondary({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="h-[56px] w-[128px] shrink-0 rounded-[12px] bg-[#ececf0] text-[17px] font-bold text-[#222]"
    >
      {children}
    </button>
  );
}

function Title({ children, sub }: { children: ReactNode; sub: string }) {
  return (
    <div className="px-[24px] pt-[12px]">
      <h2 className="text-[22px] font-bold leading-[1.4] text-[#222]">{children}</h2>
      <p className="mt-[8px] text-[14px] leading-[1.45] text-[#777]">{sub}</p>
    </div>
  );
}

const CLOSE = "/figma/06/icon-close-24.svg";
const BACK = "/figma/03/icon-back.svg";

// ②-1 동의 화면(약관 · 동의서). 이용동의 화면에서 항목을 눌러 다시 볼 때도 같은 화면이에요.
// 끝까지 내려야 '동의'가 눌려요(12/10 석이 요청). 글이 짧아 내릴 것이 없으면 처음부터 눌려요. 이미 동의한 글도 그래요.
function DocScreen({
  doc,
  agreedBefore,
  onAgree,
  onDisagree,
  onBack,
  onClose,
}: {
  doc: Doc;
  agreedBefore: boolean;
  onAgree: () => void;
  onDisagree: () => void;
  onBack: () => void;
  onClose: () => void;
}) {
  const body = useRef<HTMLDivElement>(null);
  const [read, setRead] = useState(agreedBefore);
  const check = () => {
    const el = body.current;
    if (el && el.scrollTop + el.clientHeight >= el.scrollHeight - 12) setRead(true);
  };
  useEffect(() => {
    const t = requestAnimationFrame(check);
    return () => cancelAnimationFrame(t);
  }, []);
  return (
    <Shell
      title={doc === "terms" ? "커뮤니티 이용 동의" : "개인(신용)정보 수집 · 이용 동의"}
      left={<IconButton label="이전" src={BACK} onClick={onBack} />}
      right={<IconButton label="닫기" src={CLOSE} onClick={onClose} />}
      bodyRef={body}
      onScroll={read ? undefined : check}
      fade
      bottom={
        <div className="flex gap-[8px]">
          <Secondary onClick={onDisagree}>미동의</Secondary>
          <Primary onClick={onAgree} disabled={!read}>
            동의
          </Primary>
          {!read && <span className="sr-only">글을 끝까지 내리면 동의할 수 있어요.</span>}
        </div>
      }
    >
      {doc === "terms" ? <TermsDoc /> : <PrivacyDoc />}
    </Shell>
  );
}

type NickState =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "ok"; nickname: string }
  | { kind: "bad"; text: string };

function nickText(r: Extract<NickCheck, { ok: false }>): string {
  if (r.code === "nickname_taken") return "이미 쓰는 닉네임이에요. 다른 이름으로 바꿔 주세요.";
  if (r.code === "error") return "닉네임을 확인하지 못했어요. 잠시 뒤 다시 해 주세요.";
  return NICKNAME_TEXT[r.code];
}

export function JoinFlow() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("profile");
  // 필수 항목 체크(처음에는 셋 다 동의). 동의서를 끝까지 읽었는지(read)는 따로 둬요: 읽은 글은 다시 열 때 바로 '동의'가 눌려요.
  const [checked, setChecked] = useState<Record<Item, boolean>>({
    terms: true,
    privacyCollect: true,
    privacyProvide: true,
  });
  const [read, setRead] = useState<Record<Doc, boolean>>({ terms: false, privacy: false });
  const setDocChecked = (doc: Doc, on: boolean) =>
    setChecked((c) => {
      const next = { ...c };
      for (const k of ITEMS_OF[doc]) next[k] = on;
      return next;
    });
  const [viewing, setViewing] = useState<Doc | null>(null);
  const [nickname, setNickname] = useState("");
  const [lockedName, setLockedName] = useState<string | null>(null);
  const [nick, setNick] = useState<NickState>({ kind: "idle" });
  const [avatar, setAvatar] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ nickname: string; avatar: string | null } | null>(null);
  const seq = useRef(0);

  // 이미 가입했으면 04로 돌려보내고, 채팅 · 투표로 프로필만 있던 사람은 그 닉네임을 그대로 써요.
  useEffect(() => {
    let live = true;
    joinState().then((s) => {
      if (!live || !s) return;
      if (s.joined) {
        router.replace(BACK_TO);
        return;
      }
      if (s.nickname) {
        setLockedName(s.nickname);
        setNickname(s.nickname);
        setNick({ kind: "ok", nickname: s.nickname });
      }
    });
    return () => {
      live = false;
    };
  }, [router]);

  const leave = () => router.replace(BACK_TO);

  function onNickname(value: string) {
    setNickname(value);
    const mine = ++seq.current;
    if (!value.trim()) {
      setNick({ kind: "idle" });
      return;
    }
    setNick({ kind: "checking" });
    setTimeout(async () => {
      if (mine !== seq.current) return;
      const r = await checkJoinNickname(value).catch(
        () => ({ ok: false, code: "error" }) as const,
      );
      if (mine !== seq.current) return;
      setNick(r.ok ? { kind: "ok", nickname: r.nickname } : { kind: "bad", text: nickText(r) });
    }, 350);
  }

  async function register() {
    if (nick.kind !== "ok" || saving) return;
    setSaving(true);
    setError(null);
    try {
      const db = getSupabaseBrowser();
      const token = db ? await ensureSignedIn(db) : null;
      if (!token) {
        setError("지금은 등록할 수 없어요. 잠시 뒤 다시 해 주세요.");
        return;
      }
      const r = await joinCommunity({ accessToken: token, nickname: nick.nickname, avatar });
      if (!r.ok) {
        setError(
          r.code in NICKNAME_TEXT
            ? NICKNAME_TEXT[r.code as keyof typeof NICKNAME_TEXT]
            : "등록하지 못했어요. 잠시 뒤 다시 해 주세요.",
        );
        return;
      }
      saveNickname(r.nickname);
      rememberMyAvatar(r.nickname, r.avatar);
      forgetJoinState();
      setResult(r);
      setConfirm(false);
      setStep("done");
    } catch {
      setError("등록하지 못했어요. 잠시 뒤 다시 해 주세요.");
    } finally {
      setSaving(false);
    }
  }

  // 등록 확인 창(12/10, 실제 앱 '프로필을 등록하시겠습니까?' 모양). 동의서 두 번째 화면 위에 떠요.
  const confirmBox = confirm && (
    <div
      role="dialog"
      aria-modal
      aria-labelledby="join-confirm"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-[36px]"
    >
      <div className="w-full max-w-[368px] rounded-[24px] bg-white px-[24px] pb-[24px] pt-[30px]">
        <h2 id="join-confirm" className="text-[21px] font-bold leading-[1.35] text-[#222]">
          프로필을 등록하시겠습니까?
        </h2>
        <p className="mt-[12px] text-[16px] leading-[1.5] text-[#555]">
          [내 프로필]에서 프로필 그림을 바꿀 수 있어요. 닉네임은 바꿀 수 없어요.
        </p>
        {error && (
          <p role="alert" className="mt-[8px] text-[13px] leading-[1.4] text-[#e5336d]">
            {error}
          </p>
        )}
        <div className="mt-[28px] flex gap-[8px]">
          <button
            type="button"
            onClick={() => setConfirm(false)}
            className="h-[52px] w-[104px] shrink-0 rounded-[14px] bg-[#e5e6ea] text-[17px] font-bold text-[#222]"
          >
            취소
          </button>
          <button
            type="button"
            onClick={register}
            disabled={saving}
            className={`h-[52px] flex-1 rounded-[14px] text-[17px] font-bold text-white disabled:opacity-60 ${NAVY}`}
          >
            {saving ? "등록하는 중…" : "확인"}
          </button>
        </div>
      </div>
    </div>
  );

  const askConfirm = () => {
    setError(null);
    setConfirm(true);
  };

  // 이용동의 화면에서 연 동의 화면(viewing) · 이용동의 다음의 동의서 두 화면(terms → privacy)
  if (step === "terms" || step === "privacy" || viewing) {
    const doc: Doc = viewing ?? (step === "terms" ? "terms" : "privacy");
    return (
      <>
        <DocScreen
          key={`${doc}-${viewing ? "view" : "step"}`}
          doc={doc}
          agreedBefore={read[doc]}
          onBack={
            viewing
              ? () => setViewing(null)
              : () => setStep(doc === "terms" ? "agree" : "terms")
          }
          onClose={viewing ? () => setViewing(null) : leave}
          onDisagree={() => {
            setDocChecked(doc, false);
            if (viewing) setViewing(null);
            else setStep("agree");
          }}
          onAgree={() => {
            setDocChecked(doc, true);
            setRead((r) => ({ ...r, [doc]: true }));
            if (viewing) setViewing(null);
            else if (doc === "terms") setStep("privacy");
            else askConfirm();
          }}
        />
        {!viewing && confirmBox}
      </>
    );
  }

  if (step === "profile") {
    // 그림은 고르지 않아도 돼요(12/10 석이 요청). 그러면 기본 프로필 그림이에요.
    const ready = nick.kind === "ok";
    return (
      <Shell
        left={<IconButton label="이전" src={BACK} onClick={leave} />}
        right={<IconButton label="닫기" src={CLOSE} onClick={leave} />}
        bottom={
          <div className="flex">
            <Primary disabled={!ready} onClick={() => setStep("account")}>
              다음
            </Primary>
          </div>
        }
      >
        <Title sub="영웅문 커뮤니티와 둥지에서 함께 쓰는 프로필이에요.">
          커뮤니티 활동을 위해
          <br />
          프로필을 만들어 주세요.
        </Title>
        <div className="mt-[24px] flex justify-center">
          <img
            src={avatar ? faceSrc(avatar) : "/figma/06/avatar-hidden.svg"}
            alt={avatar ? "고른 프로필 그림" : "기본 프로필 그림"}
            className="size-[96px] rounded-full bg-[#e9e9ee] object-cover"
          />
        </div>

        <section className="mt-[24px] px-[24px]" aria-labelledby="pick-face">
          <h3 id="pick-face" className="text-[14px] leading-[1.4] text-[#555]">
            프로필 그림
          </h3>
          <div role="radiogroup" aria-labelledby="pick-face" className="mt-[10px] grid grid-cols-7 gap-[8px]">
            {PICKABLE_FACES.map((key, i) => {
              const on = key === avatar;
              return (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={`새 얼굴 ${i + 1}번`}
                  onClick={() => setAvatar(on ? null : key)}
                  className={`relative aspect-square w-full rounded-full ${on ? "ring-[3px] ring-[#2d82fb] ring-offset-2" : ""}`}
                >
                  <img src={faceSrc(key)} alt="" className="size-full rounded-full object-cover" />
                  {on && (
                    <span
                      aria-hidden
                      className="absolute -bottom-[2px] -right-[2px] flex size-[18px] items-center justify-center rounded-full bg-[#2d82fb] text-[11px] font-bold text-white"
                    >
                      ✓
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        <section className="mt-[28px] px-[24px] pb-[24px]">
          <label htmlFor="join-nick" className="text-[14px] leading-[1.4] text-[#555]">
            닉네임
          </label>
          <div
            className={`mt-[6px] flex items-center border-b ${nickname ? "border-[#222]" : "border-[#e2e2e2]"}`}
          >
            <input
              id="join-nick"
              value={nickname}
              readOnly={lockedName !== null}
              maxLength={NICKNAME_MAX + 8}
              onChange={(e) => onNickname(e.target.value)}
              placeholder="닉네임을 입력해 주세요"
              autoComplete="off"
              className="h-[48px] min-w-0 flex-1 bg-transparent px-[4px] text-[18px] font-bold text-[#222] outline-none placeholder:font-normal placeholder:text-[#bbb]"
            />
            {nickname && lockedName === null && (
              <button
                type="button"
                aria-label="닉네임 지우기"
                onClick={() => onNickname("")}
                className="flex size-[32px] items-center justify-center text-[16px] text-[#c4c4c8]"
              >
                ⊗
              </button>
            )}
          </div>
          <p aria-live="polite" className="mt-[8px] min-h-[18px] text-[13px] leading-[1.4]">
            {lockedName !== null ? (
              <span className="text-[#2d82fb]">처음 정한 닉네임을 그대로 써요.</span>
            ) : nick.kind === "ok" ? (
              <span className="text-[#2d82fb]">쓸 수 있는 닉네임이에요.</span>
            ) : nick.kind === "bad" ? (
              <span className="text-[#e5336d]">{nick.text}</span>
            ) : nick.kind === "checking" ? (
              <span className="text-[#999]">확인하는 중이에요…</span>
            ) : null}
          </p>
          <ul className="mt-[10px] flex flex-col gap-[4px] text-[13px] leading-[1.45] text-[#888]">
            <li>· 한글, 영문, 숫자, 띄어쓰기, _ . -로 {NICKNAME_MAX}자까지 쓸 수 있어요.</li>
            <li>· 닉네임은 영웅문 커뮤니티의 필명과 같이 쓰여요.</li>
            <li>· 닉네임은 처음 한 번 정하면 바꿀 수 없어요.</li>
          </ul>
        </section>
      </Shell>
    );
  }

  if (step === "account") {
    return (
      <Shell
        left={<IconButton label="이전" src={BACK} onClick={() => setStep("profile")} />}
        bottom={
          <div className="flex gap-[8px]">
            <Secondary onClick={() => setStep("profile")}>이전</Secondary>
            <Primary onClick={() => setStep("agree")}>확인</Primary>
          </div>
        }
      >
        <Title sub="커뮤니티에서 보여 줄 투자 정보와 활동 내역의 기준이 되는 계좌예요. 바꾸면 반영되는 데 1분쯤 걸려요.">
          대표 계좌를 선택해 주세요
        </Title>
        <div className="mt-[28px] px-[24px]">
          <p className="text-[14px] text-[#555]">계좌 선택</p>
          {/* 시연용: 실제 계좌를 읽지 않아요. 계좌 번호 자리만 둬요(피그마 가입 3). */}
          <div
            role="radio"
            aria-checked
            className="mt-[10px] flex items-center rounded-[12px] border-[1.5px] border-[#2d82fb] px-[20px] py-[16px]"
          >
            <div className="min-w-0 flex-1">
              <p className="text-[13px] text-[#777]">키움증권</p>
              <p className="mt-[2px] text-[17px] font-bold text-[#222]">
                위탁종합 계좌
              </p>
            </div>
            <span aria-hidden className="text-[22px] font-bold text-[#2d82fb]">
              ✓
            </span>
          </div>
        </div>
      </Shell>
    );
  }

  if (step === "agree") {
    // 필수 항목 셋을 하나씩 누르거나 풀 수 있어요(12/10 석이 요청). 처음에는 셋 다 동의한 채예요.
    // 줄 글자를 누르면 그 동의서를 보고, 맨 위 '전체 동의'는 셋을 한 번에 켜고 꺼요.
    // '다음'은 셋 다 동의했을 때만 눌리고, 동의서 두 화면(4-1 → 4-2)을 차례로 본 뒤 등록 확인이에요(12/10 석이 요청 순서 그대로).
    const all = ITEMS.every((it) => checked[it.key]);
    const toggle = (k: Item) => setChecked((c) => ({ ...c, [k]: !c[k] }));
    const setAll = (on: boolean) =>
      setChecked({ terms: on, privacyCollect: on, privacyProvide: on });
    return (
      <>
        <Shell
          left={<IconButton label="이전" src={BACK} onClick={() => setStep("account")} />}
          right={<IconButton label="닫기" src={CLOSE} onClick={leave} />}
          bottom={
            <div className="flex flex-col gap-[8px]">
              {!all && (
                <p role="status" className="text-center text-[13px] leading-[1.4] text-[#e5336d]">
                  필수 항목에 모두 동의해야 다음으로 넘어갈 수 있어요.
                </p>
              )}
              <div className="flex">
                <Primary disabled={!all} onClick={() => setStep("terms")}>
                  다음
                </Primary>
              </div>
            </div>
          }
        >
          <Title sub="커뮤니티에 참여하려면 필수 항목에 동의해야 해요.">커뮤니티 이용동의</Title>
          <div className="mx-[24px] mt-[28px] rounded-[16px] border border-[#e6e6ea] px-[16px] py-[6px]">
            <button
              type="button"
              role="checkbox"
              aria-checked={all}
              onClick={() => setAll(!all)}
              className="flex h-[48px] w-full items-center gap-[10px] border-b border-[#f0f0f2] text-left text-[15px] font-bold text-[#222]"
            >
              <CheckMark on={all} />
              전체 동의
            </button>
            <ul>
              {ITEMS.map((it) => (
                <li key={it.key} className="flex h-[44px] items-center gap-[10px] text-[14px]">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={checked[it.key]}
                    aria-label={`[필수] ${it.label}`}
                    onClick={() => toggle(it.key)}
                    className="flex size-[32px] shrink-0 items-center justify-center -ml-[6px]"
                  >
                    <CheckMark on={checked[it.key]} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewing(it.doc)}
                    aria-label={`${it.label} 보기`}
                    className="flex h-full min-w-0 flex-1 items-center gap-[6px] text-left"
                  >
                    <span className="text-[#e5336d]">[필수]</span>
                    <span className="min-w-0 flex-1 truncate text-[#222]">{it.label}</span>
                    <span aria-hidden className="text-[18px] text-[#aaa]">
                      ›
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </Shell>
        {confirmBox}
      </>
    );
  }

  // 가입 6 · 등록 완료 → '확인'은 04 커뮤니티 탭으로(12/7 석이 요청, 피그마는 둥지 채팅으로).
  // 12/10 석이 요청: 실제 앱처럼 그림 아래 '내 프로필 >' 바로가기, 그 아래 키무새 인사(정해 둔 문장).
  return (
    <Shell
      bottom={
        <div className="flex">
          <Primary onClick={leave}>확인</Primary>
        </div>
      }
    >
      <h2 className="mt-[72px] text-center text-[22px] font-bold leading-[1.4] text-[#222]">
        커뮤니티 프로필 등록이
        <br />
        완료되었어요.
      </h2>
      <div className="mt-[40px] flex flex-col items-center">
        {result && (
          <>
            <img
              src={result.avatar ? faceSrc(result.avatar) : DEFAULT_AVATAR_SRC}
              alt=""
              className="size-[104px] rounded-full object-cover ring-1 ring-[#e6e1f6]"
            />
            <p className="mt-[12px] text-[17px] font-bold text-[#222]">{result.nickname}</p>
          </>
        )}
        <button
          type="button"
          onClick={() => router.replace("/profile")}
          className="mt-[10px] flex h-[40px] items-center gap-[4px] px-[12px] text-[15px] text-[#444] active:opacity-60"
        >
          내 프로필
          <svg width="8" height="14" viewBox="0 0 8 14" fill="none" aria-hidden>
            <path d="m1 1 6 6-6 6" stroke="#444" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
      <KimusaeHello nickname={result?.nickname ?? null} />
    </Shell>
  );
}

// 동의 체크 표시(12/10): 켜면 파란 원 안 흰 ✓, 끄면 회색 테두리 원.
function CheckMark({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex size-[22px] shrink-0 items-center justify-center rounded-full text-[13px] font-bold ${on ? "bg-[#2d82fb] text-white" : "border-[1.5px] border-[#d0d0d6] text-transparent"}`}
    >
      ✓
    </span>
  );
}

// 키무새 인사(12/10 석이 요청). 키무새의 말은 정해 둔 문장으로만 해요(루트 CLAUDE.md 4절).
function KimusaeHello({ nickname }: { nickname: string | null }) {
  const lines = [
    nickname ? `${nickname}님, 둥지에 오신 걸 반가워요!` : "둥지에 오신 걸 반가워요!",
    "정부 발언이 나오면 둥지가 24시간 열려요.",
    "비슷한 발언 뒤 종목이 어떻게 움직였는지 건수로 보고, 투표와 채팅으로 함께해 주세요.",
  ];
  return (
    <section aria-label="키무새 인사" className="mx-[24px] mt-[36px] mb-[24px] rounded-[20px] bg-[#f4f1ff] px-[18px] pb-[18px] pt-[16px]">
      <div className="flex items-center gap-[8px]">
        <img src="/figma/06/kimusae.svg" alt="" className="size-[36px] rounded-full bg-white" />
        <span className="text-[15px] font-bold text-[#2d2b69]">키무새</span>
      </div>
      <div className="mt-[10px] flex flex-col items-start gap-[6px]">
        {lines.map((t) => (
          <p key={t} className="rounded-[14px] rounded-tl-[4px] bg-white px-[14px] py-[9px] text-[15px] leading-[1.45] text-[#222]">
            {t}
          </p>
        ))}
      </div>
    </section>
  );
}
