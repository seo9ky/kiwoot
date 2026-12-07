import Link from "next/link";
import { CountryLabel } from "@/components/community/Flags";
import { Img } from "@/components/community/Img";
import { StoryIcon } from "@/components/NestStories";
import { MIN_CASES, type BoardStock, type NestBoardItem } from "@/lib/nests";
import { signalBar } from "@/lib/room";
import { sectorIcon } from "@/lib/sector-icons";
import type { StoryRing } from "@/lib/stories";

// 08 둥지 목록 · 14 닫힌 둥지 전체의 카드 한 장(피그마 '둥지 목록/열린 둥지 카드' · '닫힌 둥지 줄').
// 08은 186×338, 14는 두 칸 격자에서 칸 폭(440px 화면에서 192)×316이에요. 좁은 화면에서 글이 넘치면 14 카드가 길어져요.
// 오른쪽 줄은 피그마대로 열린 둥지 '남은 시간 · 참여 인원 · 모이 · 채팅', 닫힌 둥지 '모이 · 채팅'이에요.
// 참여 인원은 nest_people(DB 변경 20번), 모이 · 채팅 수는 nest_activity(19번)에서 읽고, 없으면 그 줄만 빼요.
// 아래 줄: 열린 둥지 '● 투표 중'(투표 전에 남의 표를 보여 주지 않아 수는 빼요), 닫힌 둥지 '투표 마감 · N명 참여'.
// 같은 섹터의 둥지는 겉모습이 같아 보여서, 제목과 종목마다의 신호 문장은 링크의 읽기 글(aria-label)에 담아요.
// 섹터 칩 앞에는 피그마 섹터 그림(18px)을 둬요(12/7, 05 게시물과 같은 그림).

const BLUE = "#1c4fde";
const PINK = "#e22d72";

export function NestBoardCard({
  nest,
  open,
  ago,
  left,
  ring,
  grid = false,
}: {
  nest: NestBoardItem;
  open: boolean;
  ago: string; // 08은 열린 뒤 지난 시간, 14(grid)는 닫힌 뒤 지난 시간("1일 전")
  left: string | null; // 남은 시간("23시간 31분"), 열린 둥지만
  ring: StoryRing;
  grid?: boolean; // 14 닫힌 둥지 전체의 두 칸 격자
}) {
  const vote = voteText(nest, open);
  return (
    <Link
      href={`/nest/${nest.id}`}
      aria-label={cardLabel(nest, open, ago, left, grid, vote)}
      className={`flex ${grid ? "h-full min-h-[316px] w-full" : "h-[338px] w-[186px] snap-start"} shrink-0 flex-col items-center gap-[10px] overflow-clip rounded-[22px] bg-white px-[10px] pt-[14px] pb-[12px] tracking-[-0.02em]`}
    >
      <div className="flex w-full items-center gap-[8px]">
        <div className="flex shrink-0 flex-col items-center gap-[6px]">
          <div className="relative flex size-[64px] items-center justify-center">
            {/* 04와 같은 원(68px)을 60px로 줄여 그려요 */}
            <div className="size-[60px]">
              <div className="origin-top-left scale-[0.8824]">
                <StoryIcon
                  id={nest.id + 100000}
                  nestId={nest.id}
                  thumbnailSvg={nest.thumbnailSvg}
                  ring={ring}
                />
              </div>
            </div>
            {open && (
              <span className="absolute top-[51px] left-1/2 flex -translate-x-1/2 items-center rounded-[9px] border-2 border-white bg-linear-to-r from-[#6e5cff] to-[#ae35ea] px-[6px] py-px">
                <span className="text-[11px] leading-[15px] font-bold tracking-[0.22px] whitespace-nowrap text-white">
                  OPEN
                </span>
              </span>
            )}
          </div>
          <div className="flex flex-col items-center gap-px">
            <div className="flex h-[14px] items-center">
              {nest.isDemo ? (
                <span className="text-[12px] leading-[1.2] font-bold text-[#8a8a8e]">
                  시연용
                </span>
              ) : (
                <CountryLabel country={nest.country} />
              )}
            </div>
            <span className="text-[12px] leading-[16px] font-medium whitespace-nowrap text-[#666]">
              {ago}
            </span>
          </div>
        </div>
        <div className="flex min-w-0 flex-col items-start gap-[6px]">
          {open && left && (
            <CountLine icon="/figma/08/icon-clock.svg" text={left} />
          )}
          {open && nest.people && (
            <CountLine
              icon="/figma/08/icon-people.svg"
              text={nest.people.people.toLocaleString("ko-KR")}
            />
          )}
          {nest.activity && (
            <>
              <CountLine
                icon="/figma/08/icon-moi.svg"
                text={nest.activity.feeds.toLocaleString("ko-KR")}
              />
              <CountLine
                icon="/figma/08/icon-chat.svg"
                text={nest.activity.chats.toLocaleString("ko-KR")}
              />
            </>
          )}
        </div>
      </div>

      <div
        className={`flex w-full flex-wrap content-start gap-[4px] ${open ? "min-h-[52px]" : ""}`}
      >
        {nest.sectorNames.map((s) => (
          <span
            key={s}
            className="flex items-center gap-[4px] rounded-[14px] bg-[#f0ebfc] px-[10px] py-[3px] text-[12px] leading-[18px] font-medium whitespace-nowrap text-[#6a42de]"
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
          </span>
        ))}
      </div>

      {/* 피그마: 열린 둥지 카드는 둥근 14 · 위아래 9, 닫힌 둥지 줄(08 · 14)은 둥근 12 · 위아래 7 */}
      <div
        className={`flex min-h-0 w-full flex-1 flex-col justify-between bg-[#fafafc] px-[10px] ${open ? "rounded-[14px] py-[9px]" : "rounded-[12px] py-[7px]"}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-[6px] whitespace-nowrap">
          <span className="text-[13px] leading-[1.2] font-bold text-[#222]">
            과거 신호
          </span>
          <span className="flex gap-[3px] text-[11px] leading-[1.2] font-medium">
            <span style={{ color: BLUE }}>하락</span>
            <span className="text-[#666]">무반응</span>
            <span style={{ color: PINK }}>상승</span>
          </span>
        </div>
        {nest.topStocks.length === 0 ? (
          <span className="text-[12px] leading-[17px] text-[#999]">
            보여 줄 종목이 없어요
          </span>
        ) : (
          nest.topStocks.map((s) => <StockLine key={s.name} stock={s} />)
        )}
        {open ? (
          <span className="flex items-center gap-[4px] text-[12px] leading-[17px] font-medium tracking-[-0.24px] text-[#f04452]">
            <i className="size-[6px] rounded-full bg-[#f04452]" />
            투표 중
          </span>
        ) : (
          // 오른쪽 아래의 알(24px) 자리는 비워 두고, 길면 다음 줄로 내려요.
          <span className="flex min-w-0 flex-wrap items-center gap-x-[4px] pr-[30px] text-[12px] leading-[17px] tracking-[-0.24px]">
            <span className="font-medium whitespace-nowrap text-[#222]">
              투표 마감 ·
            </span>
            <span className="flex gap-[4px] whitespace-nowrap text-[#98989a]">
              {vote.kind === "people" ? (
                <>
                  <span>{vote.count.toLocaleString("ko-KR")}명</span>
                  <span>참여</span>
                </>
              ) : vote.kind === "votes" ? (
                `${vote.count.toLocaleString("ko-KR")}표`
              ) : (
                "불러오지 못함"
              )}
            </span>
          </span>
        )}
      </div>
    </Link>
  );
}

// 닫힌 둥지 아래 줄의 수: 결과에 센 표를 낸 사람 수(20번 뒤), 없으면 종목마다의 표를 더한 수(20번 전)
type VoteText =
  | { kind: "open" }
  | { kind: "people" | "votes"; count: number }
  | { kind: "unknown" };

function voteText(nest: NestBoardItem, open: boolean): VoteText {
  if (open) return { kind: "open" };
  const voters = nest.people?.voters;
  if (typeof voters === "number") return { kind: "people", count: voters };
  if (nest.votes !== null) return { kind: "votes", count: nest.votes };
  return { kind: "unknown" };
}

// 링크의 읽기 글: 제목, 나라, 섹터, 시간, 수, 종목마다 "○건 중 상승 ○ · 하락 ○ · 무반응 ○", 투표
function cardLabel(
  nest: NestBoardItem,
  open: boolean,
  ago: string,
  left: string | null,
  grid: boolean,
  vote: VoteText,
): string {
  const country =
    nest.country === "KR" ? "한국" : nest.country === "US" ? "미국" : null;
  const parts = [
    `${open ? "열린" : "닫힌"} 둥지 ${nest.title}`,
    nest.isDemo ? "시연용" : country,
    nest.sectorNames.length > 0 ? `섹터 ${nest.sectorNames.join(", ")}` : null,
    `${ago} ${grid && !open ? "닫힘" : "열림"}`,
    open && left ? `남은 시간 ${left}` : null,
    open && nest.people ? `참여 ${nest.people.people}명` : null,
    nest.activity
      ? `모이 ${nest.activity.feeds}, 채팅 ${nest.activity.chats}`
      : null,
    nest.topStocks.length > 0
      ? `과거 신호 ${nest.topStocks.map(stockSentence).join("; ")}`
      : "과거 신호 없음",
    vote.kind === "open"
      ? "투표 중"
      : vote.kind === "people"
        ? `투표 마감, ${vote.count}명 참여`
        : vote.kind === "votes"
          ? `투표 마감, ${vote.count}표`
          : "투표 마감",
  ];
  return parts.filter(Boolean).join(", ");
}

function stockSentence(s: BoardStock): string {
  return s.cases >= MIN_CASES
    ? `${s.name} ${s.cases}건 중 상승 ${s.up} · 하락 ${s.down} · 무반응 ${s.none}`
    : `${s.name} ${s.cases}건, 근거 부족`;
}

// 종목 이름 · 하락 수 · 막대(36px) · 상승 수. 사례가 5건 미만이면 '근거 부족'.
function StockLine({ stock }: { stock: BoardStock }) {
  const enough = stock.cases >= MIN_CASES;
  return (
    <span className="flex w-full items-center gap-[6px]">
      <span className="min-w-0 flex-1 truncate text-[12px] leading-[17px] font-medium text-[#222]">
        {stock.name}
      </span>
      {enough ? (
        <span className="flex shrink-0 items-center gap-[3px] text-[12px] leading-[1.2] font-bold">
          <span style={{ color: stock.down > 0 ? BLUE : "#999" }}>
            {stock.down}
          </span>
          <span className="flex h-[6px] w-[36px] gap-px overflow-clip rounded-[3px]">
            {signalBar(stock.down, stock.none, stock.up, 36, 1).map((p) => (
              <i
                key={p.kind}
                className="h-[6px]"
                style={{
                  width: p.width,
                  background:
                    p.kind === "down"
                      ? BLUE
                      : p.kind === "up"
                        ? PINK
                        : "#e2e2e2",
                }}
              />
            ))}
          </span>
          <span style={{ color: stock.up > 0 ? PINK : "#999" }}>
            {stock.up}
          </span>
        </span>
      ) : (
        <span className="shrink-0 text-[11px] leading-[17px] text-[#999]">
          근거 부족 · {stock.cases}건
        </span>
      )}
    </span>
  );
}

// 카드 오른쪽 줄 한 칸(아이콘 14 · 글 13px): 남은 시간 · 참여 인원 · 모이 · 채팅
function CountLine({ icon, text }: { icon: string; text: string }) {
  return (
    <span className="flex max-w-full items-center gap-[4px] text-[13px] leading-[18px] whitespace-nowrap text-[#666]">
      <Img src={icon} width={14} height={14} className="size-[14px] shrink-0" />
      <span className="min-w-0 truncate">{text}</span>
    </span>
  );
}
