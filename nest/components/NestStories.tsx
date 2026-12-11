import Link from "next/link";
import { cookies } from "next/headers";
import { CardTabs } from "@/components/community/CardTabs";
import { CountryLabel } from "@/components/community/Flags";
import { StoryAgo } from "@/components/StoryAgo";
import { StoryIconView } from "@/components/StoryIconView";
import { StoryRefresh, StoryRowMotion } from "@/components/StoryLive";
import { remainingText, serviceNow } from "@/lib/clock";
import { listNests, type NestCard } from "@/lib/nests";
import { parseSeen, SEEN_COOKIE } from "@/lib/seen";
import {
  agoLabel,
  bubbleBoxWidth,
  bubbleLines,
  openStories,
  storyRing,
  thumbnailSrc,
  type StoryRing,
} from "@/lib/stories";

// 04 커뮤니티 탭의 '키웃키웃' 카드(피그마 04 '키무새 둥지 줄'). 영웅문S# 커뮤니티 탭에서 우리가 바꾸는 곳은 이 카드뿐이에요.
// 규칙: 지금 들어갈 수 있는 열린 둥지만, 최근에 열린 10개까지(12/10 동동 요청, 석이 확인 필요. 닫힌 둥지는 08 둥지 보관함에서만).
// 안 들어가 본 둥지는 색 테두리 한 바퀴, 들어가 본 둥지는 연회색 테두리. 원 아래 OPEN 뱃지는 12/10에 뺐어요(모두 열린 둥지라).

// 피그마의 '자동' 줄 높이는 Noto Sans KR에서 글자 크기의 1.2배예요. 브라우저의 normal(약 1.45배)을
// 그대로 쓰면 줄마다 2~3px씩 커져서, 04 화면은 normal 대신 1.2를 적어요.
const LABEL_TEXT = "whitespace-nowrap text-[12px] font-bold leading-[1.2]";

// 보조 글자(안내 글 · '○시간 전')의 회색. 12/11 Claude 제안 · 석이 확인: 흰 바탕 대비 4.68:1이에요
// (전의 #8a8a8e는 3.44:1이라 작은 글자 기준 4.5:1에 못 미쳤어요).
const SUB_TEXT = "text-[#6f7389]";

// 스토리 줄: 피그마는 카드(402) 안 388px(오른쪽 2px 남김). 좁은 폰에서는 카드 폭을 따라 줄어요.
const ROW =
  "relative flex w-[calc(100%-2px)] shrink-0 items-end gap-[4px] overflow-x-auto overflow-y-clip pt-[8px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

// 스토리 줄 높이 162px = 위 여백 8 + 말풍선 묶음 49 + 원 68 + 틈 7 + 나라 줄 14 + 시간 줄 16.
// 스토리가 없는 줄(불러오는 중 · 못 불러옴 · 열린 둥지 없음)도 이 높이라 카드가 흔들리지 않아요.
// 12/11 전에는 145px이었어요(말풍선이 원의 위쪽을 덮던 때, 아래 Story의 말풍선 주석).
const ROW_HEIGHT = "h-[162px]";

// 카드 머리는 피그마 04 '폴더 탭'(12/6): 앞쪽 흰 탭 '키웃키웃'(지금 카드) | 뒤쪽 보라 탭 '키움증권 알리미'
// (영웅문S#에 원래 있던 카드). 머리와 탭 바꾸기는 components/community/CardTabs.tsx에 있어요(12/9 동동 요청으로 알리미 탭도 눌려요, 석이 확인 필요).
// 오른쪽에는 내 프로필 | 둥지 전체 알약이 있어요(12/8 A안, CardActions). 폭 406px 아래 폰에서는 알약을 오른쪽 끝에 붙이고
// 알리미 탭의 여백 · 글씨를 줄이고 알리미 그림을 빼서 글자가 덜 잘리게 해요(360px 폭에서는 끝이 '…'로 줄어요).
function CardShell({ children }: { children: React.ReactNode }) {
  return <CardTabs>{children}</CardTabs>;
}

// 스토리 줄 자리의 글(불러오지 못했을 때 · 둥지가 없을 때). 스토리 줄과 같은 높이예요.
function RowMessage({ children }: { children: React.ReactNode }) {
  return (
    <div
      className={`flex ${ROW_HEIGHT} w-full flex-col items-center justify-center gap-[6px] pr-[12px] text-center`}
    >
      {children}
    </div>
  );
}

// 둥지를 불러오는 동안: 같은 높이의 빈 줄(카드 높이가 흔들리지 않게)
export function KiwootCardFallback() {
  return (
    <CardShell>
      <div className={`${ROW} ${ROW_HEIGHT}`} />
    </CardShell>
  );
}

export async function KiwootCard() {
  const [res, jar] = await Promise.all([listNests(), cookies()]);
  if (!res.ok) {
    return (
      <CardShell>
        <RowMessage>
          <p className={`text-[13px] leading-[1.4] ${SUB_TEXT}`}>
            {res.reason === "no-config"
              ? "DB 연결 설정 전이에요."
              : "둥지를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요."}
          </p>
        </RowMessage>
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
  const open = openStories(nests, now);

  // 열린 둥지가 없을 때
  if (open.length === 0) {
    return (
      <CardShell>
        <RowMessage>
          <p className="text-[15px] font-bold leading-[1.2] tracking-[-0.3px] text-[#222]">
            지금 열린 둥지가 없어요
          </p>
          <p
            className={`text-[13px] leading-[1.4] tracking-[-0.26px] ${SUB_TEXT}`}
          >
            정부 발언이 나오면 여기에 둥지가 열려요
          </p>
          <Link
            href="/nests"
            className="mt-[4px] text-[13px] font-medium leading-[1.4] tracking-[-0.26px] text-[#6e5cff]"
          >
            지난 둥지 보기
          </Link>
        </RowMessage>
        <StoryRefresh />
      </CardShell>
    );
  }

  return (
    <CardShell>
      {/* 새 둥지가 열리면 10초 안에 맨 왼쪽에 '뿅' 생기고 나머지는 오른쪽으로 밀려요(12/8 석이, StoryLive.tsx) */}
      <StoryRefresh />
      <StoryRowMotion className={ROW}>
        {open.map((n) => (
          <Story key={n.id} nest={n} open now={now} seen={seen.has(n.id)} />
        ))}
      </StoryRowMotion>
    </CardShell>
  );
}

// 화면 읽기 프로그램이 읽는 글: 섹터 전부(말풍선은 줄여 보여요) · 열림과 남은 시간(화면에는
// 없어요) · 나라 · 열린 때. 들어가 봤는지는 브라우저에서 바뀔 수 있어 넣지 않아요.
function storyLabel(nest: NestCard, open: boolean, now: Date): string {
  const name =
    nest.sectorNames.length > 0 ? `${nest.sectorNames.join(", ")} 둥지` : "둥지";
  const left = open ? remainingText(nest.closesAt, now) : null;
  const state = open ? (left ? `열림, ${left} 남음` : "열림") : "닫힘";
  const place =
    nest.country === "KR"
      ? "한국"
      : nest.country === "US"
        ? "미국"
        : null;
  return [name, state, place, `${agoLabel(nest.openedAt, now)} 열림`]
    .filter(Boolean)
    .join(", ");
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
      aria-label={storyLabel(nest, open, now)}
      data-story={nest.id}
      className="relative isolate flex w-[86px] shrink-0 flex-col items-center"
    >
      {/* 말풍선: 섹터 이름. 폭은 피그마와 같은 계산(bubbleBoxWidth)으로 정하고, 띄어쓰기·가운뎃점은
          피그마와 같은 폭의 글꼴 조각(font-bubble)으로 그려요.
          꼬리와 자리(12/11 석이 요청, 발표자료의 말풍선 모양): 꼬리는 말풍선 가운데 아래의 작은 세모(12 × 7)이고,
          말풍선은 원을 덮지 않고 원 위에 떠요. 묶음 높이 49px = 두 줄 말풍선 42 + 꼬리 6(1px 겹침) + 원과의 틈 1.
          한 줄 말풍선은 아래에 붙어 꼬리 끝이 모두 같은 높이예요. 그림자는 말풍선과 꼬리를 한 묶음으로 하나만 둬요
          (drop-shadow는 같은 값의 box-shadow보다 더 퍼져서 흐림을 10 → 5px로 잡았어요).
          12/11 전에는 꼬리가 동그라미 두 개(/figma/04/bubble-tail.svg, 말풍선 왼쪽 아래)였고 말풍선이 원의 위쪽을 덮었어요. */}
      <div className="relative z-[2] flex h-[49px] shrink-0 flex-col items-center justify-end pb-px drop-shadow-[0px_2px_5px_rgba(0,0,0,0.12)]">
        {lines.length > 0 && (
          <>
            <div
              className="relative flex min-h-[28px] shrink-0 flex-col items-center justify-center overflow-clip rounded-[14px] bg-white px-[8px] py-[6px]"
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
            <svg
              width="12"
              height="7"
              viewBox="0 0 12 7"
              aria-hidden
              className="-mt-px block shrink-0"
            >
              <path d="M0 0h12L7.1 6.2a1.4 1.4 0 0 1-2.2 0z" fill="#fff" />
            </svg>
          </>
        )}
      </div>
      {/* 원 · 나라 · 열린 뒤 지난 시간 */}
      <div className="relative z-[1] flex shrink-0 flex-col items-center gap-[7px]">
        <StoryIcon
          id={nest.id}
          nestId={nest.id}
          thumbnailSvg={nest.thumbnailSvg}
          ring={storyRing(open, seen)}
        />
        <div className="relative flex shrink-0 flex-col items-center">
          {/* 나라 줄은 피그마처럼 국기 높이(14px)로 고정 */}
          <div className="flex h-[14px] shrink-0 items-center">
            {nest.country ? (
              <CountryLabel country={nest.country} />
            ) : (
              <span className={LABEL_TEXT} aria-hidden>
                {" "}
              </span>
            )}
          </div>
          {/* 열린 뒤 지난 시간은 브라우저에서 30초마다 다시 써요(12/11 석이 요청, StoryAgo). */}
          <StoryAgo
            openedAt={nest.openedAt}
            initial={agoLabel(nest.openedAt, now)}
            className={`whitespace-nowrap text-[12px] font-medium leading-[16px] tracking-[-0.24px] ${SUB_TEXT}`}
          />
        </div>
      </div>
    </Link>
  );
}

// 원 68px: 테두리(굵기 3) · 흰 여백 3 · 그림 56.
// id는 테두리 색 그라데이션의 이름이라 한 화면 안에서 겹치지 않게 줘요. nestId(둥지 번호)를 주면
// 브라우저가 '들어가 봄' 쿠키를 다시 읽어 테두리를 바꿔요(시스템 뒤로로 돌아왔을 때, MarkSeen.tsx).
export function StoryIcon({
  id,
  thumbnailSvg,
  ring,
  nestId,
}: {
  id: number;
  thumbnailSvg: string | null;
  ring: StoryRing;
  nestId?: number;
}) {
  return (
    <StoryIconView
      id={id}
      src={thumbnailSrc(thumbnailSvg)}
      ring={ring}
      nestId={nestId}
    />
  );
}
