import {
  DEMO_CHAT_ROOMS,
  DEMO_DISCUSSIONS,
  DEMO_PROFILES,
  DEMO_RISING,
  DEMO_TRADERS,
} from "@/lib/demo-community";
import { KrBadge } from "./Flags";
import { Img } from "./Img";

// 영웅문S# 커뮤니티 탭의 기존 영역(피그마 04의 키웃키웃 카드 아래). 바꾸지 않고 피그마 그대로 옮겼어요.
// 값은 모두 시연용(lib/demo-community.ts)이고, 누르는 기능은 연결하지 않아요.
// 피그마에서 바꾼 것: 영역 제목 옆 '시연용' 표시, 좁은 폰(440px보다 좁음)에서 넘치지 않게 줄어드는 칸.

const TITLE = "whitespace-nowrap text-[22px] font-bold leading-[1.2] tracking-[-0.44px] text-[#222]";
const CARD = "flex w-full shrink-0 flex-col items-start rounded-[26px] bg-white px-[25px] pb-[22px] pt-[28px]";
const NAME18 = "whitespace-nowrap text-[18px] font-medium leading-[1.2] tracking-[-0.36px] text-[#222]";
const SUB14 = "whitespace-nowrap text-[14px] font-normal leading-[1.2] tracking-[-0.28px]";

function Profile44({ kind }: { kind: "default" | "sample" }) {
  return kind === "sample" ? (
    <Img src="/figma/04/profile-sample-44.png" width={44} height={44} className="block size-[44px] shrink-0" />
  ) : (
    <Img src="/figma/04/profile-default-44.svg" width={44} height={44} className="block size-[44px] shrink-0" />
  );
}

function FollowButton() {
  return (
    <span className="flex h-[38px] w-[68px] shrink-0 items-center justify-center rounded-[19px] border border-solid border-[#3f8dfb] bg-white">
      <span className="whitespace-nowrap text-[15px] font-normal leading-[1.2] tracking-[-0.3px] text-[#3f8dfb]">
        팔로우
      </span>
    </span>
  );
}

// 시연용 값이라는 표시. 다른 화면의 '시연용' 태그(회색 바탕)와 같은 모양을 제목 옆에 맞게 줄였어요.
function DemoTag() {
  return (
    <span className="shrink-0 rounded-[6px] bg-[#eeeef2] px-[5px] py-px text-[11px] font-medium leading-[15px] tracking-[-0.22px] text-[#666]">
      시연용
    </span>
  );
}

function Title({ children }: { children: string }) {
  return (
    <div className="flex shrink-0 items-center gap-[6px]">
      <h2 className={TITLE}>{children}</h2>
      <DemoTag />
    </div>
  );
}

function SectionHead({ title, icon }: { title: string; icon: "refresh" | "chevron" }) {
  return (
    <div className="flex w-full shrink-0 items-center justify-between">
      <Title>{title}</Title>
      {icon === "refresh" ? (
        <Img src="/figma/04/icon-refresh.svg" width={24} height={24} className="block size-[24px] shrink-0" />
      ) : (
        <Img src="/figma/04/icon-chevron.svg" width={16} height={16} className="block size-[16px] shrink-0" />
      )}
    </div>
  );
}

function ChatRooms() {
  return (
    <section className={`${CARD} gap-[14px]`}>
      <SectionHead title="실시간 인기 채팅방" icon="refresh" />
      <div className="flex shrink-0 items-start gap-[7px]">
        <span className="flex h-[39px] shrink-0 items-center justify-center rounded-[19.5px] bg-[#333] px-[22px]">
          <span className="whitespace-nowrap text-[15px] font-medium leading-[1.2] tracking-[-0.3px] text-white">
            국내주식
          </span>
        </span>
        <span className="flex h-[39px] shrink-0 items-center justify-center rounded-[19.5px] bg-[#f8f8f8] px-[22px]">
          <span className="whitespace-nowrap text-[15px] font-medium leading-[1.2] tracking-[-0.3px] text-[#999]">
            해외주식
          </span>
        </span>
      </div>
      {DEMO_CHAT_ROOMS.map((r) => (
        <div key={r.name} className="flex w-full shrink-0 flex-col items-start gap-[10px]">
          <div className="flex w-full shrink-0 items-center gap-[10px]">
            <div className="relative size-[46px] shrink-0">
              {r.logo === "skhynix" ? (
                <div className="absolute left-0 top-0 size-[44px] overflow-clip rounded-[22px] border border-solid border-[#e6e6ec] bg-white">
                  <Img
                    src="/figma/04/logo-skhynix.png"
                    width={29}
                    height={24}
                    className="absolute left-[6.5px] top-[9.25px] h-[23.5px] w-[29px] max-w-none object-contain"
                  />
                </div>
              ) : (
                <Img
                  src="/figma/04/logo-samsung.png"
                  width={44}
                  height={44}
                  className="absolute left-0 top-0 block size-[44px]"
                />
              )}
              <KrBadge className="absolute left-[29px] top-[33px]" />
            </div>
            {/* 이름 칸(피그마 186px)은 좁은 폰에서 줄어들어요 */}
            <div className="flex min-w-0 flex-col items-start gap-[2px] whitespace-nowrap leading-[1.2]">
              <span className="w-[186px] max-w-full overflow-hidden text-ellipsis text-[17.5px] font-medium tracking-[-0.35px] text-[#222]">
                {r.name}
              </span>
              <span className="text-[14px] font-normal tracking-[-0.28px] text-[#b6b6b6]">{r.people}</span>
            </div>
            <div className="h-px min-w-px flex-[1_0_0]" />
            {/* 피그마에서 오른쪽 칸(100px)은 카드 안쪽 여백으로 11px 나가 있어요 */}
            <div className="mr-[-11px] flex shrink-0 flex-col items-end gap-[4px]">
              <span className="flex h-[29px] w-[100px] shrink-0 items-center justify-end rounded-[6px] bg-[#fee] px-[8px]">
                <span className="whitespace-nowrap text-[16px] font-medium leading-[1.2] tracking-[-0.32px] text-[#e22d72]">
                  {r.rate}
                </span>
              </span>
              <span className="whitespace-nowrap text-[14px] font-normal leading-[1.2] tracking-[-0.28px] text-[#666]">
                {r.price}
              </span>
            </div>
          </div>
          <div className="flex h-[46px] w-full shrink-0 items-center whitespace-nowrap rounded-[14px] bg-[#fafafc] pl-[20px] pr-[18px] text-[15px] font-normal leading-[1.2] tracking-[-0.3px]">
            <span className="w-[92px] shrink-0 overflow-hidden text-ellipsis text-[#999]">{r.nick}</span>
            <span className="min-w-0 overflow-hidden text-ellipsis text-[#3e3e3f]">{r.message}</span>
          </div>
        </div>
      ))}
      <div className="flex w-full shrink-0 items-center justify-center gap-[6px] pt-[4px]">
        <span className="whitespace-nowrap text-[16px] font-normal leading-[1.2] tracking-[-0.32px] text-[#999]">
          더보기
        </span>
        <Img src="/figma/04/icon-chevron-gray.svg" width={16} height={16} className="block size-[16px] shrink-0" />
      </div>
    </section>
  );
}

function Discussions() {
  return (
    <>
      <Title>지금 주목받고 있는 토론</Title>
      {/* 좌우로 미는 줄은 화면 오른쪽 끝까지(피그마 421px = 본문 402 + 오른쪽 여백 19) */}
      <div className="flex h-[360px] w-[calc(100%+19px)] shrink-0 items-start gap-[14px] overflow-x-auto overflow-y-clip [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {DEMO_DISCUSSIONS.map((d) => (
          <article
            key={d.title}
            className="flex h-[360px] w-[342px] shrink-0 flex-col items-start gap-[14px] rounded-[26px] bg-white px-[24px] pb-[22px] pt-[24px]"
          >
            <div className="flex w-full shrink-0 items-center gap-[10px]">
              <Profile44 kind={d.profile} />
              <div className="flex shrink-0 flex-col items-start gap-[2px] whitespace-nowrap leading-[1.2]">
                <span className={NAME18}>{d.author}</span>
                <span className="flex shrink-0 items-start gap-[5px] text-[14px] font-normal tracking-[-0.28px]">
                  <span className="text-[#b6b6b6]">{d.meta}</span>
                  <span className="text-[#3f8dfb]">{d.tag}</span>
                </span>
              </div>
              <div className="h-px min-w-px flex-[1_0_0]" />
              <span className="flex shrink-0 items-center justify-center rounded-[8px] bg-[#f1f1fd] px-[8px] py-[3px]">
                <span className="whitespace-nowrap text-[12px] font-bold leading-[1.2] tracking-[-0.24px] text-[#4a4fd9]">
                  인플루언서
                </span>
              </span>
            </div>
            <h3 className="w-full shrink-0 text-[19px] font-bold leading-[1.2] tracking-[-0.38px] text-[#111]">
              {d.title}
            </h3>
            <div className="w-full shrink-0 overflow-hidden text-ellipsis whitespace-pre-wrap text-[16px] font-normal tracking-[-0.32px] text-[#666]">
              {d.body.map((p, i) => (
                <p key={i} className="leading-[24px]">
                  {p}
                </p>
              ))}
            </div>
            <div className="min-h-px w-px flex-[1_0_0]" />
            <div className="flex w-full shrink-0 items-center gap-[6px]">
              <Img src="/figma/04/icon-heart.svg" width={20} height={20} className="block size-[20px] shrink-0" />
              <span className={`${SUB14} text-[#b6b6b6]`}>{d.likes}</span>
              <span className="h-px w-[12px] shrink-0" />
              <Img src="/figma/04/icon-comment.svg" width={20} height={20} className="block size-[20px] shrink-0" />
              <span className={`${SUB14} text-[#b6b6b6]`}>{d.comments}</span>
              <span className="h-px min-w-px flex-[1_0_0]" />
              <Img src="/figma/04/icon-bookmark.svg" width={20} height={20} className="block size-[20px] shrink-0" />
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

function Rising() {
  return (
    <section className={`${CARD} gap-[12px]`}>
      <SectionHead title="팔로워 급상승 TOP3" icon="chevron" />
      {DEMO_RISING.map((p) => (
        <div key={p.name} className="flex w-full shrink-0 items-center gap-[12px] py-[6px]">
          <span className="w-[14px] shrink-0 text-[17px] font-medium leading-[1.2] tracking-[-0.34px] text-[#444]">
            {p.rank}
          </span>
          <Profile44 kind={p.profile} />
          <div className="flex shrink-0 flex-col items-start gap-[2px] whitespace-nowrap leading-[1.2]">
            <span className={NAME18}>{p.name}</span>
            <span className={`${SUB14} text-[#999]`}>{p.followers}</span>
          </div>
          <div className="h-px min-w-px flex-[1_0_0]" />
          <FollowButton />
        </div>
      ))}
    </section>
  );
}

function Traders() {
  const row = "flex w-full shrink-0 items-center justify-between whitespace-nowrap leading-[1.2]";
  return (
    <section className={`${CARD} gap-[16px]`}>
      <SectionHead title="손익금 상위 트레이더" icon="chevron" />
      <div className="flex w-full shrink-0 items-start gap-[22px] overflow-x-auto overflow-y-clip [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {DEMO_TRADERS.map((t, i) => (
          <div key={t.name} className="contents">
            {i > 0 && <div className="h-[160px] w-px shrink-0 bg-[#eee]" />}
            <div className="flex w-[262px] shrink-0 flex-col items-start gap-[12px]">
              <div className="flex shrink-0 items-center gap-[10px]">
                <Profile44 kind="default" />
                <div className="flex shrink-0 flex-col items-start gap-[2px] whitespace-nowrap leading-[1.2]">
                  <span className={NAME18}>{t.name}</span>
                  <span className={`${SUB14} text-[#999]`}>{t.followers}</span>
                </div>
              </div>
              <div className={row}>
                <span className="text-[16px] font-normal tracking-[-0.32px] text-[#999]">손익금</span>
                <span className="text-[20px] font-bold tracking-[-0.4px] text-[#e22d72]">{t.pnl}</span>
              </div>
              <div className={`${row} text-[16px] font-normal tracking-[-0.32px]`}>
                <span className="text-[#999]">승률</span>
                <span className="text-[#666]">{t.win}</span>
              </div>
              <div className={`${row} text-[16px] font-normal tracking-[-0.32px]`}>
                <span className="text-[#999]">손익비</span>
                <span className="text-[#666]">{t.ratio}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function WeeklyProfiles() {
  return (
    <section className={`${CARD} gap-[18px]`}>
      <SectionHead title="주간 인기 프로필" icon="chevron" />
      <div className="flex w-full shrink-0 items-start gap-[12px] overflow-x-auto overflow-y-clip [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {DEMO_PROFILES.map((p) => (
          <div key={p.name} className="flex w-[150px] shrink-0 flex-col items-center gap-[12px]">
            <div className="flex size-[92px] shrink-0 items-center justify-center rounded-[46px] border border-solid border-[#222] bg-white">
              {p.profile === "sample" ? (
                <Img src="/figma/04/profile-sample-82.png" width={82} height={82} className="block size-[82px] shrink-0" />
              ) : (
                <Img src="/figma/04/profile-default-82.svg" width={82} height={82} className="block size-[82px] shrink-0" />
              )}
            </div>
            <span className="whitespace-nowrap text-[18px] font-bold leading-[1.2] tracking-[-0.36px] text-[#222]">
              {p.name}
            </span>
            <FollowButton />
          </div>
        ))}
      </div>
    </section>
  );
}

export function HostSections() {
  return (
    <>
      <ChatRooms />
      <Discussions />
      <Rising />
      <Traders />
      <WeeklyProfiles />
    </>
  );
}
