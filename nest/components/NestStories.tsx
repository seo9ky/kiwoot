import Link from "next/link";
import { DemoBadge } from "@/components/Notice";
import { agoText, isOpen, koreanTime, remainingRatio, remainingText } from "@/lib/clock";
import { MIN_CASES, type NestCard } from "@/lib/nests";

// 04 커뮤니티 탭의 조각들. 색과 크기는 피그마 04(키웃키웃 카드)를 따랐어요.
const GRADIENT = "bg-gradient-to-r from-[#6e5cff] to-[#ae35ea]";

// 나라 표시: 국기 + 이름. 한국 국기는 피그마에서 받은 그림, 미국은 피그마처럼 줄무늬로 그려요.
export function Country({ country }: { country: NestCard["country"] }) {
  if (!country) return null;
  return (
    <span className="flex items-center gap-[3px] text-[12px] font-bold text-[#1a1a1f]">
      {country === "KR" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/figma/flag-kr.svg" alt="" width={14} height={14} />
      ) : (
        <span
          aria-hidden
          className="relative size-[14px] overflow-hidden rounded-full border border-[#d6d9e0] bg-white"
        >
          {[0, 4, 8].map((top) => (
            <span
              key={top}
              className="absolute left-0 h-[2px] w-full bg-[#d33b4a]"
              style={{ top: top + 1 }}
            />
          ))}
          <span className="absolute left-0 top-0 h-[6px] w-[6.5px] bg-[#33488f]" />
        </span>
      )}
      {country === "KR" ? "한국" : "미국"}
    </span>
  );
}

// 스토리 링: 열린 둥지는 남은 시간만큼 보라색 호, 닫힌 둥지는 회색 테두리.
function Ring({ ratio, open }: { ratio: number; open: boolean }) {
  const r = 32;
  const len = 2 * Math.PI * r;
  return (
    <svg width={68} height={68} viewBox="0 0 68 68" className="absolute inset-0 -rotate-90">
      <defs>
        <linearGradient id="nest-ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#6e5cff" />
          <stop offset="100%" stopColor="#c643fe" />
        </linearGradient>
      </defs>
      <circle cx={34} cy={34} r={r} fill="none" stroke={open ? "#e6e1ff" : "#dcdce3"} strokeWidth={3} />
      {open && (
        <circle
          cx={34}
          cy={34}
          r={r}
          fill="none"
          stroke="url(#nest-ring)"
          strokeWidth={3}
          strokeLinecap="round"
          strokeDasharray={`${len * ratio} ${len}`}
        />
      )}
    </svg>
  );
}

function sectorLabel(names: string[]): string {
  if (names.length === 0) return "섹터 없음";
  return names.slice(0, 2).join(" · ") + (names.length > 2 ? ` 외 ${names.length - 2}` : "");
}

// 스토리 한 개: 말풍선(섹터) · 링 · 나라 · 열린 지 얼마나
function Story({ nest }: { nest: NestCard }) {
  const open = isOpen(nest.closesAt, nest.closedAt);
  const ratio = open ? remainingRatio(nest.openedAt, nest.closesAt) : 0;
  return (
    <Link
      href={`/nest/${nest.id}`}
      className="flex w-[86px] shrink-0 flex-col items-center"
      aria-label={`${nest.title} 둥지${open ? " (열림)" : " (닫힘)"}`}
    >
      <span className="z-[2] mb-[-6px] flex min-h-[28px] min-w-[52px] max-w-[84px] items-center justify-center rounded-[14px] bg-white px-2 py-[6px] text-center text-[11px] leading-[15px] font-medium tracking-[-0.33px] text-[#222] shadow-[0_2px_10px_rgba(0,0,0,0.12)]">
        <span className="line-clamp-2">{sectorLabel(nest.sectorNames)}</span>
      </span>
      <span className="relative mt-[6px] size-[68px]">
        <Ring ratio={ratio} open={open} />
        <span
          className={`absolute left-[6px] top-[6px] flex size-[56px] items-center justify-center rounded-full px-1 text-center text-[11px] leading-[13px] font-bold ${
            open ? "bg-[#f1eeff] text-[#5b4bd9]" : "bg-[#f2f2f5] text-[#8a8a8e]"
          }`}
        >
          <span className="line-clamp-2">{nest.sectorNames[0] ?? "둥지"}</span>
        </span>
        {open && (
          <span
            className={`absolute left-1/2 top-[54px] -translate-x-1/2 rounded-[9px] border-2 border-white px-[6px] py-px text-[11px] leading-[15px] font-bold tracking-[0.22px] text-white ${GRADIENT}`}
          >
            OPEN
          </span>
        )}
      </span>
      <span className="mt-[9px] flex flex-col items-center">
        <Country country={nest.country} />
        <span className="text-[12px] leading-4 font-medium tracking-[-0.24px] text-[#8a8a8e]">
          {agoText(nest.openedAt)}
        </span>
      </span>
    </Link>
  );
}

// 피그마 04 '키무새 둥지 줄': 로고, 목록 단추, 스토리 줄(열린 둥지 | 닫힌 둥지)
export function StoryCard({ open, closed }: { open: NestCard[]; closed: NestCard[] }) {
  return (
    <section className="flex flex-col gap-[6px] rounded-[24px] bg-white py-[18px] pl-3">
      <div className="flex min-h-[28px] items-center justify-between pl-3 pr-5">
        <h2>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/figma/kiwoot-logo.svg" alt="키웃키웃" width={74} height={18} />
        </h2>
        <a href="#nest-list" aria-label="둥지 목록으로">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/figma/icon-list.svg" alt="" width={24} height={24} />
        </a>
      </div>
      {open.length + closed.length === 0 ? (
        <p className="px-3 py-4 text-sm text-[#8a8a8e]">아직 열린 둥지가 없어요.</p>
      ) : (
        <div className="flex items-end gap-1 overflow-x-auto pb-1 pr-3 pt-2 [scrollbar-width:none]">
          {open.map((n) => (
            <Story key={n.id} nest={n} />
          ))}
          {open.length > 0 && closed.length > 0 && (
            <span aria-hidden className="mb-[38px] h-[30px] w-[2px] shrink-0 rounded-[1px] bg-[#e0e0e8]" />
          )}
          {closed.map((n) => (
            <Story key={n.id} nest={n} />
          ))}
        </div>
      )}
    </section>
  );
}

// 새로 더한 카드(피그마에 없음): 열린 둥지를 한눈에. 섹터, 남은 시간, 근거 있는 종목 수.
export function OpenNestCard({ nest }: { nest: NestCard }) {
  const ratio = remainingRatio(nest.openedAt, nest.closesAt);
  const left = remainingText(nest.closesAt);
  return (
    <Link
      href={`/nest/${nest.id}`}
      className="flex flex-col gap-3 rounded-[26px] bg-white px-6 pb-5 pt-6 active:bg-[#faf9ff]"
    >
      <div className="flex items-center gap-2">
        <Country country={nest.country} />
        <span className="text-[13px] text-[#b6b6b6]">· {agoText(nest.openedAt)} 열림</span>
        {nest.isDemo && <DemoBadge />}
        <span className="flex-1" />
        <span className={`rounded-[9px] px-[6px] py-px text-[11px] leading-[15px] font-bold text-white ${GRADIENT}`}>
          OPEN
        </span>
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="text-[19px] leading-[26px] font-bold tracking-[-0.38px] text-[#111]">
          {nest.title}
        </h3>
        {nest.oneLine && (
          <p className="line-clamp-2 text-[15px] leading-[22px] tracking-[-0.3px] text-[#666]">
            {nest.oneLine}
          </p>
        )}
      </div>
      {nest.sectorNames.length > 0 && (
        <ul className="flex flex-wrap gap-[6px]">
          {nest.sectorNames.map((s) => (
            <li
              key={s}
              className="rounded-[8px] bg-[#f1f1fd] px-2 py-[3px] text-[12px] font-bold tracking-[-0.24px] text-[#4a4fd9]"
            >
              {s}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-col gap-[6px]">
        <div className="h-[6px] overflow-hidden rounded-full bg-[#eeebff]">
          <div className={`h-full rounded-full ${GRADIENT}`} style={{ width: `${ratio * 100}%` }} />
        </div>
        <div className="flex justify-between text-[13px] tracking-[-0.26px] text-[#8a8a8e]">
          <span>닫히기까지 {left ?? "곧"}</span>
          <span>
            과거 사례 {MIN_CASES}건 이상 종목{" "}
            <b className="font-bold text-[#222]">{nest.enoughStocks}</b>개
          </span>
        </div>
      </div>
      <span className="self-end text-[14px] font-bold text-[#5b4bd9]">둥지 들어가기 ›</span>
    </Link>
  );
}

// 닫힌 둥지: 한 줄씩. 읽기 전용 둥지(07)로 이어져요.
export function ClosedNestList({ items }: { items: NestCard[] }) {
  return (
    <ul className="flex flex-col rounded-[26px] bg-white px-6 py-2">
      {items.map((n, i) => (
        <li key={n.id} className={i > 0 ? "border-t border-[#f0f0f3]" : ""}>
          <Link href={`/nest/${n.id}`} className="flex items-center gap-3 py-4">
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="flex items-center gap-2">
                {n.isDemo && <DemoBadge />}
                <span className="truncate text-[16px] font-medium tracking-[-0.32px] text-[#222]">
                  {n.title}
                </span>
              </span>
              <span className="flex items-center gap-2 text-[13px] text-[#b6b6b6]">
                <Country country={n.country} />
                <span>{koreanTime(n.closedAt ?? n.closesAt)}에 닫힘</span>
              </span>
            </span>
            <span aria-hidden className="text-[18px] text-[#c6c6cc]">
              ›
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
