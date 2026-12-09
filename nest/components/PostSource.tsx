"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { loadNestSource } from "@/app/nest/[id]/source-actions";
import type { NestSource } from "@/lib/nests";
import { postTime } from "@/lib/room";

// 게시물의 '원문 보기'(12/9 동동 요청, 석이 확인 필요 · 준법 검토 필요).
// 누르면 바깥 사이트(X 등)로 나가지 않고, 둥지 위에 원문 화면이 겹쳐 떠요(주소는 그대로, 뒤로 누르면 둥지로).
// 짜임(동동이 준 기사 화면 캡처): 제목 · 올라온 시각 → 'AI 요약' 칸(두 줄만 보이고 '더 보기'로 모두) → 원문.
// 지키는 것(루트 CLAUDE.md 3절 8 · 9번):
// - 'AI 요약' 칸의 글은 화면에서 만들지 않아요. 둥지 리포트가 받아 둔 긴 요약(statements.summary, DB 변경 35번)을 그대로 옮기고,
//   없으면 둥지 게시물에 이미 있는 요약(nests.one_line · post_body)을 옮겨요.
// - 원문(statements.original_text)은 한 글자도 고치지 않아요. 줄바꿈 자리에서 문단으로 나눠 보여 주기만 해요.
// - 우리말로 옮긴 글(korean_text)은 'AI 번역' 표시를 붙여요. 원문과 같은 글이면 원문만 한 번 보여 주고,
//   다르면 그 아래 '원문 그대로 보기'를 눌러 원문을 펼쳐요(회색 칸은 12/9 동동 요청으로 뺌).
// - 해설 · 소제목 · 숫자를 새로 만들어 넣지 않아요. 맨 아래에 실제 게시물로 가는 링크를 늘 둬요(https 주소만).
// 남의 글을 화면에 옮겨 싣는 것의 쓰임은 준법 검토 필요예요.
type Load = {
  status: "idle" | "loading" | "ready" | "failed";
  data: NestSource | null;
};
type Ctx = { open: () => void };

const SourceCtx = createContext<Ctx | null>(null);

export function PostSourceProvider({
  nestId,
  url,
  title,
  summary,
  children,
}: {
  nestId: number;
  url: string | null;
  title: string;
  summary: string[];
  children: ReactNode;
}) {
  const [shown, setShown] = useState(false);
  const [load, setLoad] = useState<Load>({ status: "idle", data: null });

  const open = () => {
    setShown(true);
    if (load.status === "ready" || load.status === "loading") return;
    setLoad({ status: "loading", data: null });
    loadNestSource(nestId)
      .then((data) => setLoad({ status: data ? "ready" : "failed", data }))
      .catch(() => setLoad({ status: "failed", data: null }));
  };
  const onClosed = useCallback(() => setShown(false), []);

  return (
    <SourceCtx.Provider value={{ open }}>
      {children}
      {shown && (
        <SourceScreen
          title={title}
          summary={summary}
          url={url}
          load={load}
          onClosed={onClosed}
        />
      )}
    </SourceCtx.Provider>
  );
}

// 한글은 글자마다 줄이 바뀔 수 있어서 글자 사이에 단어 잇기 문자(U+2060)를, 띄어쓰기 자리에 줄 안 바뀌는 공백을 넣어
// "원 / 문"처럼 갈라지지 않고 늘 한 덩어리로 다음 줄에 가요.
const SOURCE_TEXT = Array.from("원문 보기 >")
  .map((c) => (c === " " ? "\u00a0" : c))
  .join("\u2060");

export function SourceToggle() {
  const ctx = useContext(SourceCtx);
  if (!ctx) return null;
  return (
    <button
      type="button"
      onClick={ctx.open}
      aria-haspopup="dialog"
      aria-label="원문 보기"
      className="relative text-[14px] leading-[19px] font-medium whitespace-nowrap text-[#6a42de] after:absolute after:inset-x-0 after:-inset-y-[12px] after:content-[''] active:opacity-70"
    >
      {SOURCE_TEXT}
    </button>
  );
}

// 줄바꿈 자리에서 문단으로만 나눠요(글자는 그대로).
const paragraphs = (text: string) =>
  text
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

// 어디에 올라온 글인지(statements.source). 모르는 값은 표시하지 않아요.
const SOURCE_NAME: Record<string, string> = {
  x: "X 게시물",
  policy_kr: "정책브리핑",
  policy_us: "GovInfo",
};

function SourceScreen({
  title,
  summary,
  url,
  load,
  onClosed,
}: {
  title: string;
  summary: string[];
  url: string | null;
  load: Load;
  onClosed: () => void;
}) {
  // 휴대폰의 뒤로 가기로도 닫혀요(둥지 화면은 그대로).
  const [pushed, setPushed] = useState(false);
  useEffect(() => {
    window.history.pushState(null, "", window.location.href);
    window.addEventListener("popstate", onClosed);
    const t = setTimeout(() => setPushed(true), 0);
    return () => {
      clearTimeout(t);
      window.removeEventListener("popstate", onClosed);
    };
  }, [onClosed]);
  const close = () => (pushed ? window.history.back() : onClosed());

  const { status, data } = load;
  // 한국 게시물은 '우리말로 옮긴 글'이 원문과 같은 글이라, 같으면 원문만 한 번 보여요(12/9 동동 요청).
  const squash = (t: string) => t.replace(/\s+/g, " ").trim();
  const korean =
    data?.korean && squash(data.korean) !== squash(data.original)
      ? data.korean
      : null;
  // 번역이 따로 있을 때 원문은 접어 두고, '원문 그대로 보기'를 누르면 펼쳐요.
  const [showOriginal, setShowOriginal] = useState(false);
  const link = data?.url ?? url;
  // 긴 요약이 있으면 그것을, 없으면(읽는 중 포함) 게시물의 요약을 보여요.
  const lines = data?.summary ? [data.summary] : summary;
  const meta = [
    data ? (SOURCE_NAME[data.source] ?? null) : null,
    data?.publishedAt ? postTime(data.publishedAt) : null,
  ].filter(Boolean);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="원문"
      className="fixed inset-0 z-[80] mx-auto flex max-w-[440px] flex-col bg-white pt-[calc(env(safe-area-inset-top)+8px)] tracking-[-0.02em]"
    >
      <div className="flex h-[44px] shrink-0 items-center px-[12px]">
        <button
          type="button"
          onClick={close}
          aria-label="뒤로"
          className="flex size-[44px] items-center justify-center active:opacity-60"
        >
          <svg
            viewBox="0 0 24 24"
            className="size-[24px]"
            fill="none"
            stroke="#222"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
      </div>

      <article className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-[24px] pt-[10px] pb-[calc(env(safe-area-inset-bottom)+32px)] max-[400px]:px-[18px]">
        <p className="flex items-center gap-[6px] text-[13px] leading-[18px] text-[#999]">
          <span className="rounded-[4px] bg-[#f4f1ff] px-[6px] py-[1px] font-medium text-[#6a42de]">
            원문
          </span>
          <span className="min-w-0 truncate">{meta.join(" · ")}</span>
        </p>
        <h1 className="mt-[10px] text-[23px] leading-[31px] font-bold break-keep text-[#222]">
          {title}
        </h1>

        {lines.length > 0 && (
          <section
            aria-label="AI 요약"
            className="mt-[20px] flex flex-col gap-[8px] rounded-[16px] border border-solid border-[#e6e1f7] bg-[#f8f6ff] px-[18px] py-[16px]"
          >
            <h2 className="flex items-center gap-[6px] text-[15px] leading-[20px] font-bold text-[#6a42de]">
              <svg viewBox="0 0 16 16" className="size-[15px]" aria-hidden>
                <path
                  d="M8 1l1.7 4.3L14 7l-4.3 1.7L8 13l-1.7-4.3L2 7l4.3-1.7z"
                  fill="currentColor"
                />
              </svg>
              AI 요약
            </h2>
            <SummaryText key={lines.join(" ")} lines={lines} />
          </section>
        )}

        {status === "loading" && (
          <p className="mt-[26px] text-[15px] leading-[22px] text-[#999]">
            원문을 불러오는 중…
          </p>
        )}
        {status === "failed" && (
          <p className="mt-[26px] text-[15px] leading-[22px] text-[#999]">
            원문을 불러오지 못했어요.
          </p>
        )}

        {status === "ready" && data && (
          <>
            {korean ? (
              <>
                <section
                  aria-label="우리말로 옮긴 글"
                  className="mt-[26px] flex flex-col gap-[14px]"
                >
                  <h2 className="flex items-center gap-[6px] text-[15px] leading-[20px] font-bold text-[#222]">
                    우리말로 옮긴 글
                    <span className="rounded-[4px] bg-[#f1f1f4] px-[5px] py-[1px] text-[11px] leading-[15px] font-medium text-[#777]">
                      AI 번역
                    </span>
                  </h2>
                  {paragraphs(korean).map((p, i) => (
                    <p
                      key={i}
                      className="text-[17px] leading-[29px] break-keep text-[#333]"
                    >
                      {p}
                    </p>
                  ))}
                </section>
                <button
                  type="button"
                  onClick={() => setShowOriginal(!showOriginal)}
                  aria-expanded={showOriginal}
                  aria-controls="source-original"
                  className="mt-[22px] flex items-center gap-[2px] self-start text-[14px] leading-[20px] font-medium text-[#777] active:opacity-60"
                >
                  {showOriginal ? "원문 그대로 접기" : "원문 그대로 보기"}
                  <svg
                    viewBox="0 0 16 16"
                    className={`size-[14px] ${showOriginal ? "rotate-180" : ""}`}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden
                  >
                    <path d="M4 6l4 4 4-4" />
                  </svg>
                </button>
                {showOriginal && (
                  <section
                    id="source-original"
                    aria-label="원문 그대로"
                    className="mt-[12px] flex flex-col gap-[12px]"
                  >
                    {paragraphs(data.original).map((p, i) => (
                      <p
                        key={i}
                        className="text-[15px] leading-[25px] break-words text-[#555]"
                      >
                        {p}
                      </p>
                    ))}
                  </section>
                )}
              </>
            ) : (
              <section
                aria-label="원문 그대로"
                className="mt-[26px] flex flex-col gap-[12px]"
              >
                {paragraphs(data.original).map((p, i) => (
                  <p
                    key={i}
                    className="text-[17px] leading-[29px] break-keep break-words text-[#333]"
                  >
                    {p}
                  </p>
                ))}
              </section>
            )}
          </>
        )}

        {link && status !== "loading" && (
          <a
            href={link}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-[28px] flex h-[52px] shrink-0 items-center justify-center rounded-[14px] border border-solid border-[#d9d2f3] text-[15px] font-medium text-[#6a42de] active:opacity-70"
          >
            실제 게시물 열기 &gt;
          </a>
        )}
        {status === "ready" && (
          <p className="mt-[14px] text-center text-[12px] leading-[17px] text-[#aaa]">
            원문은 고치지 않고 그대로 옮겼어요.
          </p>
        )}
      </article>
    </div>,
    document.body,
  );
}

// 'AI 요약' 칸의 글. 접힌 동안은 한 줄만 보이고, '더 보기'를 누르면 요약 전체가 줄마다 나와요.
// 요약이 한 줄 안에 다 들어가 더 보여 줄 글이 없으면 '더 보기'를 두지 않아요(눌러도 안 바뀌는 버튼이 되지 않게).
function SummaryText({ lines }: { lines: string[] }) {
  const [more, setMore] = useState(false);
  const [cut, setCut] = useState(false);
  const box = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const check = () => setCut(el.scrollWidth > el.clientWidth + 1);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  return (
    <>
      {more ? (
        <div
          id="source-summary"
          className="flex flex-col gap-[6px] text-[15px] leading-[24px] break-keep text-[#666]"
        >
          {lines.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>
      ) : (
        <p
          id="source-summary"
          ref={box}
          className="truncate text-[15px] leading-[24px] text-[#666]"
        >
          {lines.join(" ")}
        </p>
      )}
      {(cut || more) && (
        <button
          type="button"
          onClick={() => setMore(!more)}
          aria-expanded={more}
          aria-controls="source-summary"
          className="flex items-center gap-[2px] self-start text-[14px] leading-[20px] text-[#888] active:opacity-60"
        >
          {more ? "접기" : "더 보기"}
          <svg
            viewBox="0 0 16 16"
            className={`size-[14px] ${more ? "rotate-180" : ""}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <path d="M4 6l4 4 4-4" />
          </svg>
        </button>
      )}
    </>
  );
}
