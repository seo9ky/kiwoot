import Link from "next/link";
import { cookies } from "next/headers";
import { CountryLabel } from "@/components/community/Flags";
import { Img } from "@/components/community/Img";
import { serviceNow } from "@/lib/clock";
import { listNests, type NestCard } from "@/lib/nests";
import { parseSeen, SEEN_COOKIE } from "@/lib/seen";
import {
  agoLabel,
  bubbleBoxWidth,
  bubbleLines,
  remainingRatio,
  RING_R,
  ringArc,
  splitStories,
  storyRing,
  thumbnailSrc,
  type StoryRing,
} from "@/lib/stories";

// 04 커뮤니티 탭의 '키웃키웃' 카드(피그마 04 '키무새 둥지 줄'). 영웅문S# 커뮤니티 탭에서 우리가 바꾸는 곳은 이 카드뿐이에요.
// 규칙(피그마 04 메모): 열린 둥지 전부 | 최근 5일 안에 닫힌 둥지. 안 들어가 본 둥지는 색 테두리,
// 들어가 본 둥지는 연회색 테두리. 열린 둥지는 남은 시간만큼 색이 차고 OPEN 뱃지가 붙어요.

// 피그마의 '자동' 줄 높이는 Noto Sans KR에서 글자 크기의 1.2배예요. 브라우저의 normal(약 1.45배)을
// 그대로 쓰면 줄마다 2~3px씩 커져서, 04 화면은 normal 대신 1.2를 적어요.
const LABEL_TEXT = "whitespace-nowrap text-[12px] font-bold leading-[1.2]";

const ROW =
  "relative flex w-[388px] shrink-0 items-end gap-[4px] overflow-x-auto overflow-y-clip pt-[8px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

// 카드 머리는 피그마 04 '폴더 탭'(12/6): 앞쪽 흰 탭 '키웃키웃'(지금 카드) | 뒤쪽 보라 탭 '키움증권 알리미'
// (영웅문S#에 원래 있던 카드). 알리미 탭은 앱의 화면이라 우리는 모양만 두고 누를 곳은 없어요.
function CardShell({ children }: { children: React.ReactNode }) {
  return (
    <section
      aria-label="키웃키웃 둥지"
      className="flex w-full shrink-0 flex-col items-start"
    >
      <div className="relative h-[50px] w-full shrink-0">
        <div className="absolute left-[124px] top-[8px] flex h-[42px] items-center gap-[6px] overflow-clip rounded-t-[18px] bg-[#e6e1f6] pl-[44px] pr-[20px]">
          <Img
            src="/figma/04/icon-alrimi.svg"
            width={22}
            height={22}
            className="block size-[22px] shrink-0"
          />
          <span className="shrink-0 whitespace-nowrap text-[15px] font-medium leading-[1.2] text-[#8a86a3]">
            키움증권 알리미
          </span>
        </div>
        {/* 앞 탭과 몸통을 잇는 오목한 모서리 */}
        <Img
          src="/figma/04/tab-curve.svg"
          width={16}
          height={16}
          className="absolute left-[148px] top-[34px] block size-[16px]"
        />
        <h2 className="absolute left-0 top-0 flex h-[50px] w-[148px] items-center justify-center overflow-clip rounded-tl-[24px] rounded-tr-[20px] bg-white pt-[8px]">
          <Img
            src="/figma/04/kiwoot-logo.svg"
            alt="키웃키웃"
            width={74}
            height={18}
            className="block h-[18.398px] w-[73.541px]"
          />
        </h2>
        {/* 목록 아이콘: 08 둥지 목록으로 가요 */}
        <Link
          href="/nests"
          aria-label="둥지 목록"
          className="absolute left-[358px] top-[17px] flex items-center overflow-clip"
        >
          <Img
            src="/figma/04/icon-list.svg"
            width={24}
            height={24}
            className="block size-[24px]"
          />
        </Link>
      </div>
      <div className="flex w-full shrink-0 flex-col items-start gap-[6px] overflow-clip rounded-b-[24px] rounded-tr-[24px] bg-white pb-[18px] pl-[12px] pt-[10px]">
        {children}
      </div>
    </section>
  );
}

// 둥지를 불러오는 동안: 같은 높이의 빈 줄(카드 높이가 흔들리지 않게)
export function KiwootCardFallback() {
  return (
    <CardShell>
      <div className={`${ROW} h-[145px]`} />
    </CardShell>
  );
}

export async function KiwootCard() {
  const [res, jar] = await Promise.all([listNests(), cookies()]);
  if (!res.ok) {
    return (
      <CardShell>
        <p className="flex h-[145px] items-center px-[12px] text-[13px] text-[#8a8a8e]">
          {res.reason === "no-config"
            ? "DB 연결 설정 전이에요."
            : "둥지를 불러오지 못했어요."}
        </p>
      </CardShell>
    );
  }

  const now = serviceNow();
  const seen = new Set(parseSeen(jar.get(SEEN_COOKIE)?.value));
  return <KiwootCardView nests={res.data} now={now} seen={seen} />;
}

// 그리기만 하는 부분(데이터는 위에서 받아요)
export function KiwootCardView({
  nests,
  now,
  seen,
}: {
  nests: NestCard[];
  now: Date;
  seen: Set<number>;
}) {
  const { open, closed } = splitStories(nests, now);

  if (open.length + closed.length === 0) {
    return (
      <CardShell>
        <p className="flex h-[145px] items-center px-[12px] text-[13px] text-[#8a8a8e]">
          아직 열린 둥지가 없어요.
        </p>
      </CardShell>
    );
  }

  return (
    <CardShell>
      <div className={ROW}>
        {open.map((n) => (
          <Story key={n.id} nest={n} open now={now} seen={seen.has(n.id)} />
        ))}
        {open.length > 0 && closed.length > 0 && <Divider />}
        {closed.map((n) => (
          <Story
            key={n.id}
            nest={n}
            open={false}
            now={now}
            seen={seen.has(n.id)}
          />
        ))}
      </div>
    </CardShell>
  );
}

// 열린 둥지 | 닫힌 둥지 사이 세로선(원 가운데 높이)
function Divider() {
  return (
    <div className="flex flex-row items-end self-stretch" aria-hidden>
      <div className="relative h-full w-[2px] shrink-0">
        <div className="absolute bottom-[56px] left-0 h-[30px] w-[2px] rounded-[1px] bg-[#e0e0e8]" />
      </div>
    </div>
  );
}

function Story({
  nest,
  open,
  now,
  seen,
}: {
  nest: NestCard;
  open: boolean;
  now: Date;
  seen: boolean;
}) {
  const lines = bubbleLines(nest.sectorNames);
  return (
    <Link
      href={`/nest/${nest.id}`}
      aria-label={`${nest.sectorNames.join(", ")} 둥지${open ? ", 열림" : ", 닫힘"}`}
      className="relative isolate flex w-[86px] shrink-0 flex-col items-center"
    >
      {/* 말풍선: 섹터 이름. 폭은 피그마와 같은 계산(bubbleBoxWidth)으로 정하고, 띄어쓰기·가운뎃점은
          피그마와 같은 폭의 글꼴 조각(font-bubble)으로 그려요. */}
      <div className="relative z-[2] mb-[-19px] flex min-h-[51px] shrink-0 flex-col items-start justify-center">
        {lines.length > 0 && (
          <>
            <div
              className="relative mb-[-4px] flex min-h-[28px] shrink-0 flex-col items-center justify-center overflow-clip rounded-[14px] bg-white px-[8px] py-[6px] shadow-[0px_2px_10px_0px_rgba(0,0,0,0.12)]"
              style={{ minWidth: bubbleBoxWidth(lines) }}
            >
              <div className="relative shrink-0 whitespace-nowrap text-center font-bubble text-[11px] font-medium tracking-[-0.33px] text-[#222]">
                {lines.map((l) => (
                  <p key={l} className="leading-[15px]">
                    {l}
                  </p>
                ))}
              </div>
            </div>
            <div className="relative h-[13px] w-[30px] shrink-0">
              <div className="absolute inset-[-61.54%_-16.67%_-92.31%_0]">
                <Img
                  src="/figma/04/bubble-tail.svg"
                  width={35}
                  height={33}
                  className="block size-full max-w-none"
                />
              </div>
            </div>
          </>
        )}
      </div>
      {/* 원 · 나라 · 열린 뒤 지난 시간 */}
      <div className="relative z-[1] flex shrink-0 flex-col items-center gap-[7px]">
        <StoryIcon
          id={nest.id}
          thumbnailSvg={nest.thumbnailSvg}
          ring={storyRing(open, seen)}
          ratio={open ? remainingRatio(nest, now) : 0}
        />
        <div className="relative flex shrink-0 flex-col items-center">
          {/* 나라 줄은 피그마처럼 국기 높이(14px)로 고정 */}
          <div className="flex h-[14px] shrink-0 items-center">
            {nest.isDemo ? (
              <span className={`${LABEL_TEXT} text-[#8a8a8e]`}>시연용</span>
            ) : nest.country ? (
              <CountryLabel country={nest.country} />
            ) : (
              <span className={LABEL_TEXT} aria-hidden>
                {"\u00a0"}
              </span>
            )}
          </div>
          <span className="whitespace-nowrap text-[12px] font-medium leading-[16px] tracking-[-0.24px] text-[#8a8a8e]">
            {agoLabel(nest.openedAt, now)}
          </span>
        </div>
        {/* 피그마의 흰 테두리는 상자 바깥에 그려져요. CSS 테두리는 상자 안이라 2px 올려(54 → 52) 같은 자리에 둬요. */}
        {open && (
          <span className="absolute left-1/2 top-[52px] flex -translate-x-1/2 items-center overflow-clip rounded-[9px] border-2 border-solid border-white bg-linear-to-r from-[#6e5cff] to-[#ae35ea] px-[6px] py-px">
            <span className="whitespace-nowrap text-[11px] font-bold leading-[15px] tracking-[0.22px] text-white">
              OPEN
            </span>
          </span>
        )}
      </div>
    </Link>
  );
}

// 원 68px: 테두리(굵기 3) · 흰 여백 3 · 그림 56
export function StoryIcon({
  id,
  thumbnailSvg,
  ring,
  ratio,
}: {
  id: number;
  thumbnailSvg: string | null;
  ring: StoryRing;
  ratio: number;
}) {
  const thumb = thumbnailSrc(thumbnailSvg);
  const grad = `kw-ring-${id}`;
  const arc = ringArc(ratio);
  const stroke = { fill: "none", strokeWidth: 3 } as const;
  return (
    <div className="relative size-[68px] shrink-0">
      <svg
        width={68}
        height={68}
        viewBox="0 0 68 68"
        className="absolute inset-0 block"
        aria-hidden
      >
        <defs>
          <linearGradient
            id={grad}
            x1="0"
            y1="34"
            x2="68"
            y2="34"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#6E5CFF" />
            <stop offset="1" stopColor="#C643FE" />
          </linearGradient>
        </defs>
        {ring === "read" && (
          <circle cx={34} cy={34} r={RING_R} stroke="#E0E0E8" {...stroke} />
        )}
        {ring === "closed-unread" && (
          <circle
            cx={34}
            cy={34}
            r={RING_R}
            stroke={`url(#${grad})`}
            {...stroke}
          />
        )}
        {ring === "open-unread" && (
          <>
            <circle cx={34} cy={34} r={RING_R} stroke="#E2E2E2" {...stroke} />
            {arc.kind === "full" && (
              <circle
                cx={34}
                cy={34}
                r={RING_R}
                stroke={`url(#${grad})`}
                {...stroke}
              />
            )}
            {arc.kind === "arc" && (
              <path
                d={arc.d}
                stroke={`url(#${grad})`}
                strokeLinecap="butt"
                {...stroke}
              />
            )}
          </>
        )}
      </svg>
      {/* 피그마 '썸네일': 56px 원. 그림이 없으면 회색 원이에요. */}
      <div className="absolute left-[6px] top-[6px] size-[56px] overflow-clip rounded-[28px] bg-[#ebedf4]">
        {thumb && (
          <Img
            src={thumb}
            width={56}
            height={56}
            className="pointer-events-none absolute inset-0 size-full max-w-none rounded-[28px] object-cover"
          />
        )}
      </div>
    </div>
  );
}
