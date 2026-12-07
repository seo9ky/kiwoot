import Link from "next/link";
import { Img } from "./Img";

// 영웅문S# 앱의 틀(피그마 04 '헤더' · '탭' · '기존 · 한 줄 띠' · '기존 · 하단 메뉴' · '기존 · 글쓰기 버튼').
// 키웃키웃은 영웅문S# 안에 들어가는 서비스라서, 앱의 틀은 피그마 그대로 두고 누르는 기능은 연결하지 않아요(탭의 '주식'은 03으로, 머리 줄의 사람 아이콘은 프로필 홈으로 가요).
// 상태 표시줄(62px)과 홈 표시(34px)는 휴대폰이 그려 주는 자리라 그리지 않아요.

export function AppHeader() {
  return (
    <div className="flex h-[38px] w-full shrink-0 items-center justify-between overflow-clip pl-[15px] pr-[18.5px]">
      <span className="block size-[30px] shrink-0" aria-hidden>
        <Img src="/figma/04/icon-back.svg" width={30} height={30} className="block size-[30px]" />
      </span>
      <div className="flex shrink-0 items-center gap-[20px] overflow-clip">
        <div className="flex shrink-0 items-center overflow-clip rounded-[18px] border border-solid border-[#dfe0e5] bg-white p-[3px]">
          <span className="flex shrink-0 items-center overflow-clip rounded-[15px] bg-linear-to-r from-[#6e5cff] to-[#c643fe] px-[8px] py-[4px]">
            <span className="whitespace-nowrap text-[14px] font-bold leading-[20px] tracking-[-0.28px] text-white">
              일반
            </span>
          </span>
          <span className="flex shrink-0 items-center overflow-clip px-[8px] py-[4px]">
            <span className="whitespace-nowrap text-[14px] font-medium leading-[20px] tracking-[-0.28px] text-[#383b40]">
              간편
            </span>
          </span>
        </div>
        {/* 내 프로필(가입 7 프로필 홈, 12/7 석이 요청). 피그마 04 머리 줄에는 없는 아이콘이라 알림 아이콘과 같은 선으로 Claude가 그렸어요. */}
        <Link href="/profile" aria-label="내 프로필" className="-m-[7px] block shrink-0 p-[7px]">
          <Img src="/figma/04/icon-person.svg" width={29} height={29} className="block size-[29px]" />
        </Link>
        <Img src="/figma/04/icon-bell.svg" width={29} height={29} className="block size-[29px] shrink-0" />
        <Img src="/figma/04/icon-more.svg" width={15} height={30} className="block h-[30px] w-[15px] shrink-0" />
      </div>
    </div>
  );
}

export function AppTabs() {
  return (
    <nav
      aria-label="영웅문S# 탭"
      className="flex h-[64px] w-full shrink-0 items-center gap-[23px] overflow-clip whitespace-nowrap pl-[32px] pr-[24px] text-[26.5px] font-bold tracking-[-0.795px]"
    >
      <Link href="/heroes" className="flex h-[64px] shrink-0 items-center leading-[38px] text-[#bbb]">
        주식
      </Link>
      <span className="shrink-0 leading-[38px] text-[#222]" aria-current="page">
        커뮤니티
      </span>
      <span className="shrink-0 leading-[38px] text-[#bbb]">상품</span>
      <span className="shrink-0 leading-[38px] text-[#bbb]">혜택</span>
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
      <p className="relative shrink-0 whitespace-nowrap text-[14.5px] leading-[20px] tracking-[-0.29px] text-[#333]">
        <span className="font-bold">실시간 대화중</span>
        <span className="font-normal">! 의견 또는 질문 모두 환영해요</span>
      </p>
    </div>
  );
}

const MENU = ["관심종목", "현재가", "주문", "차트", "계좌", "종합"];

export function BottomMenu() {
  return (
    <div className="w-full shrink-0 bg-[#f6f6f8] pb-[env(safe-area-inset-bottom)]">
      <div className="flex h-[73px] w-full items-center gap-[16px] overflow-clip border-t-[0.5px] border-solid border-[#ccc] bg-white py-[7px] pl-[7px]">
        <div className="flex size-[59px] shrink-0 flex-col items-center justify-center gap-[3px] overflow-clip rounded-[4.5px] bg-[#b43a6b]">
          <Img src="/figma/04/icon-menu.svg" width={25} height={18} className="block h-[18.3px] w-[24.7px] shrink-0" />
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

// 피그마에서 글쓰기 버튼은 화면 왼쪽에서 364px, 한 줄 띠 위 13px에 떠 있어요.
export function WriteButton() {
  return (
    <span
      aria-hidden
      className="absolute bottom-[calc(120px+env(safe-area-inset-bottom))] right-[20px] flex size-[56px] items-center justify-center overflow-clip rounded-[28px] bg-[#222] shadow-[0px_4px_12px_0px_rgba(0,0,0,0.18)]"
    >
      <Img src="/figma/04/icon-write.svg" width={24} height={24} className="block size-[24px] shrink-0" />
    </span>
  );
}
