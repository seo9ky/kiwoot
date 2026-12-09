import Link from "next/link";
import { CountryLabel } from "@/components/community/Flags";
import { Img } from "@/components/community/Img";
import { StoryIcon } from "@/components/NestStories";
import { MIN_CASES, type BoardStock, type NestBoardItem } from "@/lib/nests";
import { votePercent } from "@/lib/room";
import { sectorIcon } from "@/lib/sector-icons";
import { stockLogo } from "@/lib/stock-logos";
import type { StoryRing } from "@/lib/stories";
import type { TallyRow } from "@/lib/tally";

// 08 둥지 보관함의 카드 한 장(12/8 석이 요청, 설문 시안 '둥지 보관함'). 두 칸 × 두 줄 격자의 한 칸이에요.
// 짜임: 원 · '닫힌 둥지'(빨간 시계) · 나라 · 연 시각 → 제목(두 줄) → 참여자 · 모이 · 채팅 수 → 섹터 칩(둘 + '+N')
//       → 관련 종목 칸(시가총액 위 2종목, 종목마다 과거 시그널 · 투표 결과) → 하트 수.
// 스크랩(책갈피)은 카드 링크 밖의 버튼이라 NestBox가 카드 오른쪽 아래에 얹어요.
// 수는 모두 DB가 센 값이에요: 참여자 nest_people, 모이 nest_activity, 하트 nest_like_info, 투표 vote_tally.
// 닫힌 둥지의 채팅은 보이지 않아서(12/8 석이) 채팅 수도 보여 주지 않아요.
// 못 읽은 수는 빼요(지어낸 숫자 금지).

const BLUE = "#1c4fde";
const PINK = "#e22d72";
export const BOX_STOCKS = 2;

export function NestBoxCard({
  nest,
  when,
  ring,
  tally,
  likes,
  open = false,
}: {
  nest: NestBoardItem;
  open?: boolean; // 스크랩해 둔 열린 둥지(12/9). 투표 결과 자리에 '투표 진행 중'만 보여요.
  when: string; // 둥지가 열린 시각 "12/06 19:03"(서울)
  ring: StoryRing;
  tally: TallyRow[] | null; // 닫힌 둥지의 투표 결과(종목마다). 못 읽으면 null
  likes: number | null;
}) {
  const stocks = nest.topStocks.slice(0, BOX_STOCKS);
  const shownSectors = nest.sectorNames.slice(0, 2);
  const moreSectors = nest.sectorNames.length - shownSectors.length;
  const people = nest.people?.people ?? null;
  // 닫힌 둥지의 결과에 그 종목 줄이 없으면 표가 없는 것이에요(vote_tally_many는 표가 있는 줄만 줘요).
  const tallyOf = (id: string): TallyRow | null =>
    tally
      ? (tally.find((t) => t.stockId === id) ?? {
          stockId: id,
          mine: null,
          up: 0,
          down: 0,
          held: 0,
        })
      : null;

  return (
    <Link
      href={`/nest/${nest.id}`}
      aria-label={cardLabel(nest, when, people, likes, stocks, tallyOf, open)}
      className="flex h-full w-full flex-col rounded-[20px] bg-white px-[11px] pt-[12px] pb-[10px] tracking-[-0.02em]"
    >
      <div className="flex items-center gap-[8px]">
        {/* 04와 같은 원(68px)을 40px로 줄여 그려요 */}
        <div className="size-[40px] shrink-0">
          <div className="origin-top-left scale-[0.5882]">
            <StoryIcon
              id={nest.id + 200000}
              nestId={nest.id}
              thumbnailSvg={nest.thumbnailSvg}
              ring={ring}
            />
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-[2px]">
          {open ? (
            <span className="flex items-center gap-[4px] text-[11.5px] leading-[15px] font-semibold whitespace-nowrap text-[#6a42de]">
              <span aria-hidden className="size-[6px] shrink-0 rounded-full bg-[#6a42de]" />
              열린 둥지
            </span>
          ) : (
            <span className="flex items-center gap-[3px] text-[11.5px] leading-[15px] font-semibold whitespace-nowrap text-[#999]">
              <Img
                src="/figma/06/icon-clock.svg"
                width={12}
                height={12}
                className="size-[12px] shrink-0"
              />
              닫힌 둥지
            </span>
          )}
          <span className="flex min-w-0 items-center gap-[3px] text-[10.5px] leading-[14px] whitespace-nowrap text-[#aaa]">
            {nest.isDemo ? (
              <span className="font-bold text-[#8a8a8e]">시연용</span>
            ) : (
              <CountryLabel country={nest.country} />
            )}
            <span>· {when}</span>
          </span>
        </div>
      </div>

      <p className="mt-[9px] line-clamp-2 h-[38px] text-[14.5px] leading-[19px] font-bold tracking-[-0.03em] break-keep text-[#222]">
        {nest.title}
      </p>

      <div className="mt-[6px] flex items-center gap-[8px] text-[11px] leading-[14px] whitespace-nowrap text-[#777]">
        {people !== null && (
          <Count icon="/figma/06/icon-people.svg" n={people} />
        )}
        {nest.activity && (
          <Count icon="/figma/06/icon-moi.svg" n={nest.activity.feeds} />
        )}
      </div>

      <div className="mt-[7px] flex gap-[4px] overflow-hidden">
        {shownSectors.map((s) => (
          <span
            key={s}
            className="flex h-[22px] shrink-0 items-center gap-[2px] rounded-[11px] bg-[#f0ebfc] pr-[7px] pl-[5px] text-[11px] font-medium whitespace-nowrap text-[#5b3fd6]"
          >
            {sectorIcon(s) && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={sectorIcon(s)!}
                alt=""
                width={14}
                height={14}
                className="size-[14px] shrink-0"
              />
            )}
            {s}
          </span>
        ))}
        {moreSectors > 0 && (
          <span className="flex h-[22px] shrink-0 items-center rounded-[11px] bg-[#f0ebfc] px-[7px] text-[11px] font-medium text-[#8a76d6]">
            +{moreSectors}
          </span>
        )}
      </div>

      <div className="mt-[8px] flex flex-1 flex-col rounded-[12px] bg-[#f8f7fc] px-[8px] pt-[7px] pb-[3px]">
        <span className="text-[11.5px] leading-[16px] font-bold text-[#222]">
          관련 종목
          <span className="ml-[2px] text-[#6a42de]">
            {nest.stockCount.toLocaleString("ko-KR")}
          </span>
        </span>
        {stocks.length === 0 ? (
          <span className="py-[6px] text-[11px] text-[#999]">
            보여 줄 종목이 없어요
          </span>
        ) : (
          stocks.map((s, i) => (
            <StockBlock
              key={s.stockId}
              stock={s}
              tally={tallyOf(s.stockId)}
              open={open}
              first={i === 0}
            />
          ))
        )}
      </div>

      {/* 아래 줄: 하트 수(읽기만). 오른쪽 책갈피 자리는 NestBox의 스크랩 버튼이 차지해요. */}
      <div className="mt-[8px] flex h-[22px] items-center gap-[3px] px-[2px] text-[12px] text-[#666]">
        {likes !== null && (
          <>
            <svg aria-hidden viewBox="0 0 24 24" className="size-[18px]">
              <path
                d="M12 20.3s-7.6-4.6-8.9-9.6C2.3 7.5 4.3 4.6 7.4 4.6c1.9 0 3.5 1 4.6 2.6 1.1-1.6 2.7-2.6 4.6-2.6 3.1 0 5.1 2.9 4.3 6.1-1.3 5-8.9 9.6-8.9 9.6Z"
                fill={likes > 0 ? "#ff4d6d" : "none"}
                stroke={likes > 0 ? "#ff4d6d" : "#999"}
                strokeWidth="1.7"
                strokeLinejoin="round"
              />
            </svg>
            {likes.toLocaleString("ko-KR")}
          </>
        )}
      </div>
    </Link>
  );
}

function Count({ icon, n }: { icon: string; n: number }) {
  return (
    <span className="flex items-center gap-[3px]">
      <Img src={icon} width={12} height={12} className="size-[12px] shrink-0" />
      {n.toLocaleString("ko-KR")}
    </span>
  );
}

// 종목 하나: 로고 · 이름, 과거 시그널(하락 수 · 막대 · 상승 수), 투표 결과(내린다 % · 막대 · 오른다 %).
// 막대 굵기 4px, 숫자 8.5px(12/8 석이 요청으로 줄임). 사례 5건 미만은 막대 대신 '근거 부족'.
function StockBlock({
  stock,
  tally,
  first,
  open = false,
}: {
  stock: BoardStock;
  tally: TallyRow | null;
  first: boolean;
  open?: boolean;
}) {
  const logo = stockLogo(stock.stockId);
  const pct = tally ? votePercent(tally.up, tally.down) : null;
  return (
    <div
      className={`flex flex-col ${first ? "pt-[4px]" : "border-t border-[#eceaf3] pt-[6px]"} pb-[5px]`}
    >
      <span className="flex items-center gap-[5px] text-[12px] leading-[16px] font-semibold text-[#222]">
        <span className="flex size-[16px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#eceaf3] text-[8.5px] font-bold text-[#777] ring-1 ring-[#eee]">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="" className="size-full object-cover" />
          ) : (
            Array.from(stock.name)[0]
          )}
        </span>
        <span className="min-w-0 truncate">{stock.name}</span>
      </span>
      <Line label="과거 시그널">
        {stock.cases >= MIN_CASES ? (
          <>
            <Num color={stock.down > 0 ? BLUE : "#999"} align="right">
              {stock.down}
            </Num>
            <Bar
              parts={[
                [stock.down, BLUE],
                [stock.none, "#dcdce2"],
                [stock.up, PINK],
              ]}
            />
            <Num color={stock.up > 0 ? PINK : "#999"} align="left">
              {stock.up}
            </Num>
          </>
        ) : (
          <span className="text-[9px] text-[#999]">
            근거 부족 · {stock.cases}건
          </span>
        )}
      </Line>
      <Line label={open ? "투표 중" : "투표 결과"}>
        {open ? (
          <span className="text-[9px] text-[#999]">둥지에서 투표해요</span>
        ) : pct ? (
          <>
            <Num color={BLUE} align="right">
              {pct.down}%
            </Num>
            <Bar
              parts={[
                [pct.down, BLUE],
                [pct.up, PINK],
              ]}
            />
            <Num color={PINK} align="left">
              {pct.up}%
            </Num>
          </>
        ) : (
          <span className="text-[9px] text-[#999]">
            {tally ? "표 없음" : "불러오지 못함"}
          </span>
        )}
      </Line>
    </div>
  );
}

function Line({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <span className="mt-[3px] flex h-[12px] items-center gap-[3px] whitespace-nowrap">
      <span className="w-[40px] shrink-0 text-[9px] text-[#999]">{label}</span>
      {children}
    </span>
  );
}

function Num({
  color,
  align,
  children,
}: {
  color: string;
  align: "left" | "right";
  children: React.ReactNode;
}) {
  return (
    <span
      className="w-[21px] shrink-0 text-[8.5px] font-bold"
      style={{ color, textAlign: align }}
    >
      {children}
    </span>
  );
}

// 막대: 건수(또는 %)만큼 나눠요. 0인 칸은 그리지 않아요.
function Bar({ parts }: { parts: [number, string][] }) {
  return (
    <span className="flex h-[4px] min-w-0 flex-1 gap-[1.5px]">
      {parts
        .filter(([v]) => v > 0)
        .map(([v, c], i) => (
          <i
            key={i}
            className="block h-[4px] rounded-[2px]"
            style={{ flex: v, background: c }}
          />
        ))}
    </span>
  );
}

// 링크의 읽기 글: 제목, 나라, 시각, 수, 섹터, 종목마다 "○건 중 상승 ○ · 하락 ○ · 무반응 ○"와 투표 결과
function cardLabel(
  nest: NestBoardItem,
  when: string,
  people: number | null,
  likes: number | null,
  stocks: BoardStock[],
  tallyOf: (id: string) => TallyRow | null,
  open = false,
): string {
  const country =
    nest.country === "KR" ? "한국" : nest.country === "US" ? "미국" : null;
  const stockText = stocks.map((s) => {
    const sig =
      s.cases >= MIN_CASES
        ? `${s.cases}건 중 상승 ${s.up} · 하락 ${s.down} · 무반응 ${s.none}`
        : `${s.cases}건, 근거 부족`;
    const t = tallyOf(s.stockId);
    const pct = t ? votePercent(t.up, t.down) : null;
    if (open) return `${s.name} ${sig}, 투표 진행 중`;
    return `${s.name} ${sig}, 투표 결과 ${pct ? `내린다 ${pct.down}% · 오른다 ${pct.up}%` : "없음"}`;
  });
  return [
    `${open ? "열린" : "닫힌"} 둥지 ${nest.title}`,
    nest.isDemo ? "시연용" : country,
    `${when} 열림`,
    people !== null ? `참여 ${people}명` : null,
    nest.activity
      ? `모이 ${nest.activity.feeds}`
      : null,
    nest.sectorNames.length > 0 ? `섹터 ${nest.sectorNames.join(", ")}` : null,
    `관련 종목 ${nest.stockCount}`,
    ...stockText,
    likes !== null ? `하트 ${likes}` : null,
  ]
    .filter(Boolean)
    .join(", ");
}
