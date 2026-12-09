import {
  DEMO_DISCUSSIONS,
  DEMO_PROFILES,
  DEMO_RISING,
  DEMO_TRADERS,
} from "@/lib/demo-community";
import { DiscussionActions, FollowToggle, RefreshButton } from "./HostControls";
import { ListLink, type HostListKind } from "./HostLists";
import { ChatRoomsBody } from "./HostRoomList";
import { Img } from "./Img";

// 영웅문S# 커뮤니티 탭의 기존 영역(피그마 04의 키웃키웃 카드 아래). 바꾸지 않고 피그마 그대로 옮겼어요.
// 값은 모두 시연용(lib/demo-community.ts)이에요. 누르면 반응하는 곳은 아래뿐이에요(12/8 동동 요청, 석이 확인, HostControls.tsx):
// 인기 채팅방의 새로고침(아이콘이 한 바퀴 돎) · 국내주식 · 해외주식 탭 · 방(그 종목의 채팅방이 열림) · 더보기(채팅방 목록이 열림)(12/9, HostRoomList.tsx) · 토론 카드의 하트와 스크랩(눌렀다는 표시) · 팔로우 버튼(팔로잉으로 바뀜, 12/9) · 팔로워 급상승 · 트레이더 · 주간 인기 프로필 제목 줄의 화살표(목록 화면이 열림, 12/9, HostLists.tsx).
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

function SectionHead({ title, icon }: { title: string; icon: "refresh" | HostListKind }) {
  return (
    <div className="flex w-full shrink-0 items-center justify-between">
      <Title>{title}</Title>
      {icon === "refresh" ? (
        <RefreshButton />
      ) : (
        <ListLink kind={icon} />
      )}
    </div>
  );
}

function ChatRooms() {
  return (
    <section className={`${CARD} gap-[14px]`}>
      <SectionHead title="실시간 인기 채팅방" icon="refresh" />
      <ChatRoomsBody />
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
            <DiscussionActions likes={d.likes} comments={d.comments} post={d} />
          </article>
        ))}
      </div>
    </>
  );
}

function Rising() {
  return (
    <section className={`${CARD} gap-[12px]`}>
      <SectionHead title="팔로워 급상승 TOP3" icon="rising" />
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
          <FollowToggle name={p.name} />
        </div>
      ))}
    </section>
  );
}

function Traders() {
  const row = "flex w-full shrink-0 items-center justify-between whitespace-nowrap leading-[1.2]";
  return (
    <section className={`${CARD} gap-[16px]`}>
      <SectionHead title="손익금 상위 트레이더" icon="traders" />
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
      <SectionHead title="주간 인기 프로필" icon="profiles" />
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
            <FollowToggle name={p.name} />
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
