import { Img } from "./Img";

// 피그마 04 '나라 (국기 + 이름)'. 한국은 받은 그림, 미국은 피그마처럼 줄무늬로 그려요(14px).
function UsFlag14() {
  return (
    <span className="relative block size-[14px] shrink-0">
      <span className="absolute left-0 top-0 size-[14px] overflow-clip rounded-[7px] border-[0.875px] border-solid border-[#d6d9e0] bg-white">
        {[-0.88, 3.13, 7.14, 11.15].map((top) => (
          <span
            key={top}
            className="absolute left-[-0.88px] h-[2.036px] w-[14px] bg-[#d33b4a]"
            style={{ top }}
          />
        ))}
        <span className="absolute left-[-0.88px] top-[-0.88px] h-[6.045px] w-[6.682px] bg-[#33488f]" />
      </span>
    </span>
  );
}

// muted: 08 카드 머리처럼 회색 한 톤으로(12/10 오후, 제목보다 먼저 눈에 띄지 않게)
export function CountryLabel({ country, muted = false }: { country: "KR" | "US" | null; muted?: boolean }) {
  if (!country) return null;
  return (
    <span className="flex shrink-0 items-center gap-[3px]">
      {country === "KR" ? (
        <Img src="/figma/04/flag-kr-14.svg" width={14} height={14} className="block size-[14px] shrink-0" />
      ) : (
        <UsFlag14 />
      )}
      <span className={`whitespace-nowrap leading-[1.2] ${muted ? "text-[10.5px] font-medium text-[#888]" : "text-[12px] font-bold text-[#1a1a1f]"}`}>
        {country === "KR" ? "한국" : "미국"}
      </span>
    </span>
  );
}

// 피그마 '국기 배지/한국 (직사각형 · 종목 아이콘 옆)' 15×11
export function KrBadge({ className = "" }: { className?: string }) {
  return (
    <span className={`block h-[11px] w-[15px] rounded-[2.5px] bg-white ${className}`}>
      <Img
        src="/figma/04/flag-kr-badge.svg"
        width={12}
        height={8}
        className="absolute left-[1.5px] top-[1.5px] block h-[8px] w-[12px]"
      />
      <span className="absolute left-[1.5px] top-[1.5px] h-[8px] w-[12px] rounded-[1px] border-[0.4px] border-solid border-[#c9c9d2]" />
    </span>
  );
}
