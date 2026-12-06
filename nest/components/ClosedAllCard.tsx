import Link from "next/link";
import { Img } from "@/components/community/Img";
import { StoryIcon } from "@/components/NestStories";

// 08 닫힌 둥지 줄 맨 끝의 '전체 보기' 카드(피그마 '둥지 목록/전체 보기 카드', 186×338). 누르면 14.
// 원 세 개는 줄에 없는 오래된 닫힌 둥지부터(없으면 최근 것), 그 뒤는 '+남은 개수'.
export type ClosedThumb = { id: number; thumbnailSvg: string | null };

const THUMBS = 3;

export function ClosedAllCard({
  total,
  thumbs,
}: {
  total: number; // 닫힌 둥지 전체 개수(DB)
  thumbs: ClosedThumb[];
}) {
  const shown = thumbs.slice(0, THUMBS);
  const rest = total - shown.length;
  return (
    <div className="flex h-[338px] w-[186px] shrink-0 snap-start flex-col items-start overflow-clip rounded-[22px] bg-linear-to-b from-[#f0ebfc] via-white via-42% to-white px-[14px] pt-[18px] pb-[14px] tracking-[-0.02em]">
      <div className="flex items-center" aria-hidden>
        {shown.map((t) => (
          <div key={t.id} className="-mr-[12px] size-[48px] shrink-0">
            {/* 04와 같은 원(68px)을 48px로 줄여요. 테두리는 들어가 본 둥지처럼 연회색 */}
            <div className="origin-top-left scale-[0.7059]">
              <StoryIcon
                id={t.id + 200000}
                thumbnailSvg={t.thumbnailSvg}
                ring="read"
                ratio={0}
              />
            </div>
          </div>
        ))}
        {rest > 0 && (
          <span className="flex size-[48px] shrink-0 items-center justify-center rounded-[24px] border-3 border-white bg-[#001e5a] text-[13px] leading-[1.2] font-bold text-white">
            +{rest}
          </span>
        )}
      </div>
      <span className="h-[16px]" />
      <p className="text-[18px] leading-[26px] font-bold whitespace-nowrap text-[#222]">
        닫힌 둥지 전체
      </p>
      <p className="text-[13px] leading-[19px] text-[#666]">
        5일이 지난 둥지까지
        <br />
        모두{" "}
        <b className="font-bold text-[#6a42de]">
          {total.toLocaleString("ko-KR")}개
        </b>{" "}
        있어요
      </p>
      <span className="h-[14px]" />
      <div className="flex w-full flex-col gap-[6px]">
        <FindRow
          href="/nests/closed?find=sector"
          icon="/figma/14/icon-find-sector.svg"
          text="섹터로 찾기"
        />
        <FindRow
          href="/nests/closed?find=date"
          icon="/figma/14/icon-find-date.svg"
          text="날짜로 찾기"
        />
      </div>
      <span className="min-h-0 flex-1" />
      <Link
        href="/nests/closed"
        className="flex h-[44px] w-full shrink-0 items-center justify-center gap-[6px] rounded-[14px] bg-[#001e5a]"
      >
        <span className="text-[15px] leading-[1.2] font-bold whitespace-nowrap text-white">
          전체 보기
        </span>
        <Img
          src="/figma/14/icon-chevron-white.svg"
          width={9}
          height={15}
          className="h-[15px] w-[9px]"
        />
      </Link>
    </div>
  );
}

function FindRow({
  href,
  icon,
  text,
}: {
  href: string;
  icon: string;
  text: string;
}) {
  return (
    <Link
      href={href}
      className="flex h-[38px] w-full items-center gap-[8px] rounded-[12px] bg-[#f6f4fd] pr-[10px] pl-[12px]"
    >
      <Img src={icon} width={16} height={16} className="size-[16px] shrink-0" />
      <span className="min-w-0 flex-1 text-[13px] leading-[1.2] font-medium text-[#222]">
        {text}
      </span>
      <Img
        src="/figma/14/icon-chevron-7.svg"
        width={7}
        height={12}
        className="h-[12px] w-[7px] shrink-0"
      />
    </Link>
  );
}
