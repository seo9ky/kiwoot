import { DemoBadge } from "@/components/Notice";
import { FollowButton } from "@/components/FollowButton";
import { postTime } from "@/lib/room";

// 05 '키무새 게시물'(피그마 05 발언 카드). 작성자 줄 → 제목 → 요약 → 출처 → 관련 섹터.
// 조회수는 DB에 없어서 넣지 않았어요(지어낸 숫자를 쓰지 않아요). 섹터 칩의 아이콘도 섹터마다 그림이 없어 글자만 둬요.
export function NestPost({
  title,
  oneLine,
  postBody,
  openedAt,
  sourceUrl,
  sectors,
  open,
  isDemo,
}: {
  title: string;
  oneLine: string | null;
  postBody: string | null;
  openedAt: string;
  sourceUrl: string | null;
  sectors: string[];
  open: boolean;
  isDemo: boolean;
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
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/figma/06/kimusae.svg"
          alt=""
          className="size-[40px] shrink-0 rounded-full"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
          <div className="flex items-center gap-[6px]">
            <span className="text-[16px] leading-[23px] font-bold text-[#222]">
              키무새
            </span>
            <span className="flex items-center gap-[3px] rounded-[4px] bg-[#eef6ff] py-px pr-[5px] pl-[6px]">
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
            {isDemo && <DemoBadge />}
          </div>
          <span className="text-[14px] leading-[18px] text-[#999]">
            {postTime(openedAt)}
            {!open && " · 닫힌 둥지"}
          </span>
        </div>
        <FollowButton />
      </div>

      <h1 className="text-[22px] leading-[30px] font-bold text-[#222]">
        {title}
      </h1>

      {bullets.map((b, i) => (
        <p key={i} className="flex text-[16px] leading-[24px] text-[#222]">
          <span className="w-[14px] shrink-0">•</span>
          <span className="min-w-0 break-words">{b}</span>
        </p>
      ))}

      {sourceUrl && (
        <a
          href={sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="relative self-start text-[14px] leading-[19px] font-medium text-[#6a42de] after:absolute after:inset-x-0 after:-inset-y-[12px] after:content-['']"
        >
          출처 · 원문 보기 &gt;
        </a>
      )}

      {sectors.length > 0 && (
        <ul className="flex flex-wrap gap-[6px]">
          {sectors.map((s) => (
            <li
              key={s}
              className="rounded-[14px] bg-[#f0ebfc] px-[10px] py-[5px] text-[14px] leading-[19px] font-medium text-[#6a42de]"
            >
              {s}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
