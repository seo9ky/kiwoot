import Link from "next/link";
import { BandChat } from "./BandChat";
import { BellButton, MoreMenu } from "./HostControls";
import { ModePill } from "./HostMenuScreens";
import { Img } from "./Img";

// 영웅문S# 앱의 틀(피그마 04 '헤더' · '탭' · '기존 · 한 줄 띠' · '기존 · 하단 메뉴' · '기존 · 글쓰기 버튼').
// 키웃키웃은 영웅문S# 안에 들어가는 서비스라서, 앱의 틀은 피그마 그대로 두고 누르는 기능은 연결하지 않아요(탭의 '주식'은 03으로 가요. 내 프로필은 12/8부터 키웃키웃 카드 머리의 알약에 있어요).
// 머리 줄 왼쪽 뒤로는 03 주식 탭처럼 01 휴대폰 홈(/)으로 가요(12/10 석이 요청, 커뮤니티 · 상품 · 혜택이 같이 씀).
// 머리 줄의 종만 누르면 알림 끔 표시(빗금)가 켜지고 꺼져요(12/8 동동 요청, 석이 확인. 실제 알림은 없어요, HostControls.tsx).
// 상태 표시줄(62px)과 홈 표시(34px)는 휴대폰이 그려 주는 자리라 그리지 않아요.

export function AppHeader() {
  return (
    <div className="flex h-[44px] w-full shrink-0 items-center justify-between pl-[15px] pr-[18.5px]">
      <Link
        href="/"
        aria-label="휴대폰 홈 화면으로"
        className="-m-[7px] flex size-[44px] shrink-0 items-center justify-center"
      >
        <Img
          src="/figma/04/icon-back.svg"
          width={30}
          height={30}
          className="block size-[30px]"
        />
      </Link>
      <div className="flex shrink-0 items-center gap-[20px]">
        <ModePill />
        <BellButton />
        <MoreMenu />
      </div>
    </div>
  );
}

// 탭 넷은 서로 오가요: 주식(03 /heroes) · 커뮤니티(04 /community) · 상품(/products) · 혜택(/benefits).
// 상품 · 혜택은 12/9 동동 요청으로 더한 화면이에요(HostTabs.tsx).
const TABS = [
  { key: "heroes", name: "주식", href: "/heroes" },
  { key: "community", name: "커뮤니티", href: "/community" },
  { key: "products", name: "상품", href: "/products" },
  { key: "benefits", name: "혜택", href: "/benefits" },
] as const;

export function AppTabs({
  active = "community",
}: {
  active?: (typeof TABS)[number]["key"];
}) {
  return (
    <nav
      aria-label="영웅문S# 탭"
      className="flex h-[64px] w-full shrink-0 items-center gap-[23px] overflow-clip whitespace-nowrap pl-[32px] pr-[24px] text-[26.5px] font-bold tracking-[-0.795px]"
    >
      {TABS.map((t) =>
        t.key === active ? (
          <span
            key={t.key}
            className="shrink-0 leading-[38px] text-[#222]"
            aria-current="page"
          >
            {t.name}
          </span>
        ) : (
          <Link
            key={t.key}
            href={t.href}
            className="flex h-[64px] shrink-0 items-center leading-[38px] text-[#bbb]"
          >
            {t.name}
          </Link>
        ),
      )}
    </nav>
  );
}

export function BottomBand() {
  return (
    <div className="relative flex h-[34px] w-full shrink-0 items-center gap-[14px] overflow-clip bg-white pl-[7px] pr-[10px]">
      <div className="absolute inset-0 rounded-tl-[10px] rounded-tr-[10px] border-t border-solid border-[#f0f0f3] bg-[#fafafc]" />
      <div className="relative flex shrink-0 items-center gap-px overflow-clip rounded-[12px] border border-solid border-[#da56c1] bg-white py-px pl-[3px] pr-px">
        <span className="whitespace-nowrap text-[10px] font-medium leading-[14px] tracking-[-0.2px] text-[#da56c1]">
          지수
        </span>
        <span className="flex shrink-0 items-center overflow-clip rounded-[10px] bg-linear-to-r from-[#bc51de] to-[#e557b7] px-[4.5px] py-[3px]">
          <span className="whitespace-nowrap text-[10px] font-bold leading-[14px] tracking-[-0.2px] text-white">
            채팅
          </span>
        </span>
      </div>
      {/* 종목방의 새 글이 3초마다 흘러요(12/10 동동 요청). 못 읽으면 원래 문구 그대로예요. */}
      <BandChat
        fallback={
          <p className="relative shrink-0 whitespace-nowrap text-[14.5px] leading-[20px] tracking-[-0.29px] text-[#333]">
            <span className="font-bold">실시간 대화중</span>
            <span className="font-normal">! 의견 또는 질문 모두 환영해요</span>
          </p>
        }
      />
    </div>
  );
}

const MENU = ["관심종목", "현재가", "주문", "차트", "계좌", "종합"];

export function BottomMenu() {
  return (
    <div className="w-full shrink-0 bg-[#f6f6f8] pb-[env(safe-area-inset-bottom)]">
      <div className="flex h-[73px] w-full items-center gap-[16px] overflow-clip border-t-[0.5px] border-solid border-[#ccc] bg-white py-[7px] pl-[7px]">
        <div className="flex size-[59px] shrink-0 flex-col items-center justify-center gap-[3px] overflow-clip rounded-[4.5px] bg-[#b43a6b]">
          <Img
            src="/figma/04/icon-menu.svg"
            width={25}
            height={18}
            className="block h-[18.3px] w-[24.7px] shrink-0"
          />
          <span className="whitespace-nowrap text-[12.5px] font-bold leading-[15px] tracking-[1.5px] text-white">
            메뉴
          </span>
        </div>
        {/* 440px보다 좁은 폰에서는 메뉴 글자 줄을 좌우로 밀어요(끝 글자가 잘린 채 멈추지 않게) */}
        <div className="flex min-w-0 items-center gap-[26px] overflow-x-auto overflow-y-clip whitespace-nowrap pr-[6px] text-[16px] font-normal leading-[20px] tracking-[-0.32px] text-[#999] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {MENU.map((m) => (
            <span key={m} className="shrink-0">
              {m}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

// 글쓰기(펜) 버튼: 누르면 영웅문S# 토론 글쓰기 화면이 열려요(12/9 동동 요청, HostWrite.tsx).
export { WriteButton } from "./HostWrite";
