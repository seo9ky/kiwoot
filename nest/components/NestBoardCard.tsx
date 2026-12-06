import Link from "next/link";
import { CountryLabel } from "@/components/community/Flags";
import { Img } from "@/components/community/Img";
import { StoryIcon } from "@/components/NestStories";
import { MIN_CASES, type BoardStock, type NestBoardItem } from "@/lib/nests";
import { signalBar } from "@/lib/room";
import type { StoryRing } from "@/lib/stories";

// 08 둥지 목록의 카드 한 장(피그마 '둥지 목록/열린 둥지 카드' · '닫힌 둥지 줄', 186×338).
// 피그마의 참여 인원 · 모이 수 · 채팅 수는 셀 곳이 없어 넣지 않아요(지어낸 숫자 금지).
// 섹터 칩 아이콘은 섹터마다 그림이 없어 글자만이에요.

const BLUE = "#1c4fde";
const PINK = "#e22d72";

export function NestBoardCard({
  nest,
  open,
  ago,
  left,
  ring,
  ratio,
  grid = false,
}: {
  nest: NestBoardItem;
  open: boolean;
  ago: string;
  left: string | null; // 남은 시간("23시간 31분"), 열린 둥지만
  ring: StoryRing;
  ratio: number;
  grid?: boolean; // 14 닫힌 둥지 전체의 두 칸 격자(192×316)
}) {
  return (
    <Link
      href={`/nest/${nest.id}`}
      aria-label={`${nest.sectorNames.join(", ")} 둥지${open ? ", 열림" : ", 닫힘"} · ${nest.title}`}
      className={`flex ${grid ? "h-[316px] w-[192px]" : "h-[338px] w-[186px] snap-start"} shrink-0 flex-col items-center gap-[10px] overflow-clip rounded-[22px] bg-white px-[10px] pt-[14px] pb-[12px] tracking-[-0.02em]`}
    >
      <div className="flex w-full items-center gap-[8px]">
        <div className="flex shrink-0 flex-col items-center gap-[6px]">
          <div className="relative flex size-[64px] items-center justify-center">
            {/* 04와 같은 원(68px)을 60px로 줄여 그려요 */}
            <div className="size-[60px]">
              <div className="origin-top-left scale-[0.8824]">
                <StoryIcon
                  id={nest.id + 100000}
                  thumbnailSvg={nest.thumbnailSvg}
                  ring={ring}
                  ratio={ratio}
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
            <span className="flex items-center gap-[4px] text-[13px] leading-[18px] whitespace-nowrap text-[#666]">
              <Img
                src="/figma/08/icon-clock.svg"
                width={14}
                height={14}
                className="size-[14px] shrink-0"
              />
              {left}
            </span>
          )}
          {!open && (
            <span className="text-[13px] leading-[18px] whitespace-nowrap text-[#999]">
              닫힌 둥지
            </span>
          )}
          {/* 피그마의 참여 인원은 셀 곳이 없어 빼고, 모이 · 채팅 수만(DB nest_activity) */}
          {nest.activity && (
            <>
              <CountLine
                icon="/figma/08/icon-moi.svg"
                label="모이"
                value={nest.activity.feeds}
              />
              <CountLine
                icon="/figma/08/icon-chat.svg"
                label="채팅"
                value={nest.activity.chats}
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
            className="rounded-[14px] bg-[#f0ebfc] px-[10px] py-[3px] text-[12px] leading-[18px] font-medium whitespace-nowrap text-[#6a42de]"
          >
            {s}
          </span>
        ))}
      </div>

      <div
        className={`flex min-h-0 w-full flex-1 flex-col justify-between bg-[#fafafc] px-[10px] ${grid ? "rounded-[12px] py-[7px]" : "rounded-[14px] py-[9px]"}`}
      >
        <div className="flex items-center justify-between whitespace-nowrap">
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
          <span className="flex items-center gap-[4px] text-[12px] leading-[17px] font-medium text-[#f04452]">
            <i className="size-[6px] rounded-full bg-[#f04452]" />
            투표 중
          </span>
        ) : (
          <span className="flex items-center gap-[4px] text-[12px] leading-[17px] whitespace-nowrap">
            <span className="font-medium text-[#222]">투표 마감 ·</span>
            <span className="text-[#98989a]">
              {nest.votes === null
                ? "표를 불러오지 못했어요"
                : `${nest.votes.toLocaleString("ko-KR")}표`}
            </span>
          </span>
        )}
      </div>
    </Link>
  );
}

// 종목 이름 · 하락 수 · 막대(36px) · 상승 수. 사례가 5건 미만이면 '근거 부족'.
function StockLine({ stock }: { stock: BoardStock }) {
  const enough = stock.cases >= MIN_CASES;
  return (
    <span
      className="flex w-full items-center gap-[6px]"
      aria-label={
        enough
          ? `${stock.name} · ${stock.cases}건 중 상승 ${stock.up} · 하락 ${stock.down} · 무반응 ${stock.none}`
          : `${stock.name} · ${stock.cases}건 · 근거 부족`
      }
    >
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

// 카드 오른쪽의 모이 수 · 채팅 수 한 줄(아이콘 14 · 13px)
function CountLine({
  icon,
  label,
  value,
}: {
  icon: string;
  label: string;
  value: number;
}) {
  return (
    <span
      className="flex items-center gap-[4px] text-[13px] leading-[18px] whitespace-nowrap text-[#666]"
      aria-label={`${label} ${value.toLocaleString("ko-KR")}`}
    >
      <Img src={icon} width={14} height={14} className="size-[14px] shrink-0" />
      {value.toLocaleString("ko-KR")}
    </span>
  );
}
