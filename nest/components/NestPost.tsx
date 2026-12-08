import Link from "next/link";
import { DemoBadge } from "@/components/Notice";
import { FollowButton } from "@/components/FollowButton";
import { PostActions } from "@/components/PostActions";
import { postTime } from "@/lib/room";
import { sectorIcon } from "@/lib/sector-icons";

// 제목 앞에는 발언한 정부의 나라를 붙여요: '한국, …' · '미국, …'(12/7 석이 요청). 나라를 모르면(시연용 둥지) 붙이지 않아요.
const COUNTRY_NAME = { KR: "한국", US: "미국" } as const;

// 05 '키무새 게시물'(피그마 05 발언 카드). 작성자 줄 → 제목 → 요약 → 출처 → 관련 섹터.
// 조회수는 DB에 없어서 넣지 않았어요(지어낸 숫자를 쓰지 않아요). 섹터 칩 앞에는 피그마 섹터 그림(18px)을 둬요(12/7).
export function NestPost({
  nestId,
  title,
  oneLine,
  postBody,
  openedAt,
  sourceUrl,
  sectors,
  open,
  isDemo,
  country,
}: {
  nestId: number;
  title: string;
  oneLine: string | null;
  postBody: string | null;
  openedAt: string;
  sourceUrl: string | null;
  sectors: string[];
  open: boolean;
  isDemo: boolean;
  country: "KR" | "US" | null;
}) {
  const bullets = [
    ...(oneLine ? [oneLine] : []),
    ...(postBody ?? "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean),
  ];

  return (
    <article className="flex flex-col gap-[8px] rounded-[26px] bg-white px-[25px] py-[20px] tracking-[-0.02em] max-[400px]:px-[16px]">
      <div className="flex items-center gap-[10px]">
        {/* 키무새 그림과 이름을 누르면 키무새 프로필(/kimusae)로 가요. 읽기 도구에는 이름 링크 하나만 읽혀요. */}
        <Link
          href="/kimusae"
          aria-hidden
          tabIndex={-1}
          className="shrink-0 rounded-full active:opacity-70"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/figma/06/kimusae.svg"
            alt=""
            className="size-[40px] rounded-full"
          />
        </Link>
        <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
          <div className="flex items-center gap-[6px]">
            <Link
              href="/kimusae"
              aria-label="키무새 프로필 보기"
              className="relative text-[16px] leading-[23px] font-bold text-[#222] after:absolute after:-inset-x-[4px] after:-inset-y-[8px] after:content-[''] active:opacity-70"
            >
              키무새
            </Link>
            <OfficialBadge />
            {isDemo && <DemoBadge />}
          </div>
          <span className="text-[14px] leading-[18px] text-[#999]">
            {postTime(openedAt)}
            {!open && " · 닫힌 둥지"}
          </span>
        </div>
        <FollowButton />
      </div>

      {/* 'AI 요약' 표시는 '원문 보기' 링크처럼 제목 마지막 낱말 뒤에 이어 붙고, 넘치면 통째로 다음 줄로 가요(12/7 석이 요청).
          영웅문S# 'AI says' 카드의 회색 느낌표 모양을 작게 줄였어요.
          제목과의 틈(약 16px)은 여백이 아니라 넓힌 띄어쓰기라서, 다음 줄로 내려가면 앞 줄 끝에 남고 들여쓰기가 생기지 않아요. */}
      <h1 className="text-[20px] leading-[28px] font-bold break-keep text-[#222]">
        {country ? `${COUNTRY_NAME[country]}, ${title}` : title}
        <span className="[word-spacing:11px]"> </span>
        <span className="inline-flex translate-y-[-1px] items-center gap-[2px] align-middle text-[11px] leading-[14px] font-normal tracking-normal whitespace-nowrap text-[#999]">
          <svg
            aria-hidden
            viewBox="0 0 16 16"
            className="size-[11px]"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          >
            <circle cx="8" cy="8" r="6.6" />
            <path d="M8 4.6v4.2" />
            <circle cx="8" cy="11.3" r="0.5" fill="currentColor" />
          </svg>
          AI 요약
        </span>
      </h1>

      {bullets.map((b, i) => (
        <p key={i} className="flex text-[16px] leading-[24px] text-[#222]">
          <span className="w-[14px] shrink-0">•</span>
          <span className="min-w-0 break-words">
            {b}
            {sourceUrl && i === bullets.length - 1 && (
              <>
                {" "}
                <SourceLink href={sourceUrl} />
              </>
            )}
          </span>
        </p>
      ))}

      {sourceUrl && bullets.length === 0 && <SourceLink href={sourceUrl} />}

      {sectors.length > 0 && (
        <ul className="flex flex-wrap gap-[6px]">
          {sectors.map((s) => (
            <li
              key={s}
              className="flex items-center gap-[4px] rounded-[14px] bg-[#f0ebfc] px-[10px] py-[5px] text-[14px] leading-[19px] font-medium text-[#6a42de]"
            >
              {sectorIcon(s) && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={sectorIcon(s)!}
                  alt=""
                  width={18}
                  height={18}
                  className="size-[18px] shrink-0"
                />
              )}
              {s}
            </li>
          ))}
        </ul>
      )}

      <PostActions nestId={nestId} open={open} />
    </article>
  );
}

// 키무새 이름 옆 '공식' 배지. 게시물 작성자 줄과 키무새 프로필이 같이 써요.
export function OfficialBadge() {
  return (
    <span className="flex shrink-0 items-center gap-[3px] rounded-[4px] bg-[#eef6ff] py-px pr-[5px] pl-[6px]">
      <span className="text-[12px] leading-[17px] font-medium text-[#2d82fb]">
        공식
      </span>
      <svg viewBox="0 0 10 10" className="size-[10px]" aria-hidden>
        <circle cx="5" cy="5" r="5" fill="#2d82fb" />
        <path
          d="M3 5.1 4.4 6.4 7 3.8"
          fill="none"
          stroke="#fff"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

// 출처 링크는 문장 뒤에 이어 붙어요. 한글은 글자마다 줄이 바뀔 수 있어서
// 글자 사이에 단어 잇기 문자(U+2060)를, 띄어쓰기 자리에 줄 안 바뀌는 공백을 넣어
// 링크가 "원 / 문"처럼 갈라지지 않고 늘 한 덩어리로 다음 줄에 가요.
const SOURCE_TEXT = Array.from("원문 보기 >")
  .map((c) => (c === " " ? "\u00a0" : c))
  .join("\u2060");

function SourceLink({ href }: { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="원문 보기"
      className="relative text-[14px] leading-[19px] font-medium whitespace-nowrap text-[#6a42de] after:absolute after:inset-x-0 after:-inset-y-[12px] after:content-['']"
    >
      {SOURCE_TEXT}
    </a>
  );
}
