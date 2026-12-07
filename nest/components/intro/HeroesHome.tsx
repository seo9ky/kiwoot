import Link from "next/link";
import type { ReactNode } from "react";
import { BottomMenu } from "@/components/community/HostChrome";
import { KrBadge } from "@/components/community/Flags";
import { Img } from "@/components/community/Img";

// 피그마 03 · 영웅문S# 앱 홈 · 주식 탭. 키웃키웃이 들어가기 전의 영웅문S# 화면이라 피그마 그대로 옮겼어요.
// 값(계좌, 종목, 등락률, 지수, 상장 종목, 랭킹)은 모두 피그마의 시연용 값이고 누르는 기능은 없어요.
// 누를 수 있는 것은 뒤로(01 홈 화면)와 '커뮤니티' 탭(04)뿐이에요.
// 상태 표시줄과 홈 표시는 휴대폰이 그려 주는 자리라 그리지 않아요.

const A = "/figma/03";
const TITLE = "whitespace-nowrap text-[22px] font-bold leading-[26px] tracking-[-0.44px] text-[#222]";
const CARD = "flex w-full shrink-0 flex-col items-start rounded-[26px] bg-white px-[25px]";

function DemoTag() {
  return (
    <span className="shrink-0 rounded-[6px] bg-[#eeeef2] px-[5px] py-px text-[11px] font-medium leading-[15px] tracking-[-0.22px] text-[#666]">
      시연용
    </span>
  );
}

function Title({ children, demo = false }: { children: string; demo?: boolean }) {
  return (
    <div className="flex shrink-0 items-center gap-[6px]">
      <h2 className={TITLE}>{children}</h2>
      {demo && <DemoTag />}
    </div>
  );
}

function Chip({ children, on = false }: { children: string; on?: boolean }) {
  return (
    <span
      className={`flex h-[39px] shrink-0 items-center justify-center rounded-[19.5px] text-[15px] font-medium leading-[1.2] tracking-[-0.3px] whitespace-nowrap ${
        on ? "bg-[#333] px-[22px] text-white" : "border border-solid border-[#e2e2e2] bg-white px-[20.5px] text-[#666]"
      }`}
    >
      {children}
    </span>
  );
}

function More() {
  return (
    <div className="flex w-full shrink-0 items-center justify-center gap-[6px] pt-[4px]">
      <span className="text-[16px] leading-[1.2] tracking-[-0.32px] whitespace-nowrap text-[#999]">더보기</span>
      <Img src={`${A}/icon-more-chevron.svg`} width={16} height={16} className="block size-[16px]" />
    </div>
  );
}

// 종목 그림: 받은 로고(원으로 자른 그림) · 흰 바탕 원 안 그림 · 글자 원
type Logo = { kind: "img"; src: string } | { kind: "inset"; src: string } | { kind: "text"; text: string };

function StockLogo({ logo, flag }: { logo: Logo; flag: boolean }) {
  return (
    <span className="relative block size-[44px] shrink-0">
      {logo.kind === "img" && (
        <Img src={logo.src} width={44} height={44} className="absolute top-0 left-0 block size-[44px]" />
      )}
      {logo.kind === "inset" && (
        <span className="absolute top-0 left-0 block size-[44px] overflow-clip rounded-[22px] border border-solid border-[#e6e6ec] bg-white">
          <Img
            src={logo.src}
            className="absolute top-[9.25px] left-[6.5px] block h-[23.5px] w-[29px] object-contain"
          />
        </span>
      )}
      {logo.kind === "text" && (
        <span className="absolute top-0 left-0 flex size-[44px] items-center justify-center rounded-[22px] bg-[#eef0f6] text-[15px] font-bold leading-[1.2] tracking-[-0.3px] text-[#7a8194]">
          {logo.text}
        </span>
      )}
      {flag && <KrBadge className="absolute top-[33px] left-[29px]" />}
    </span>
  );
}

type Stock = { rank?: number; name: string; logo: Logo; flag: boolean; rate: string; up: boolean; price: string };

function StockRow({ s }: { s: Stock }) {
  return (
    <div className="flex w-full shrink-0 items-center gap-[6px] py-[6px]">
      {s.rank !== undefined && (
        <span className="w-[18px] shrink-0 text-center text-[17px] font-medium leading-[1.2] tracking-[-0.34px] text-[#222]">
          {s.rank}
        </span>
      )}
      <StockLogo logo={s.logo} flag={s.flag} />
      <span className="min-w-0 truncate text-[17.5px] font-medium leading-[21px] tracking-[-0.35px] text-[#222]">
        {s.name}
      </span>
      <span className="h-px min-w-px flex-1" />
      <span className="flex shrink-0 flex-col items-end gap-[4px]">
        <span
          className={`flex h-[29px] w-[100px] items-center justify-end rounded-[6px] px-[8px] text-[16px] font-medium leading-[1.2] tracking-[-0.32px] ${
            s.up ? "bg-[#fee] text-[#e22d72]" : "bg-[#f5f5f5] text-[#333]"
          }`}
        >
          {s.rate}
        </span>
        <span className="text-[14px] leading-[1.2] tracking-[-0.28px] whitespace-nowrap text-[#666]">{s.price}</span>
      </span>
    </div>
  );
}

const SAMSUNG: Logo = { kind: "img", src: `${A}/logo-samsung.png` };
const HYNIX: Logo = { kind: "inset", src: `${A}/logo-skhynix.png` };

// 피그마 03 '지금 이 순간' · '즐겨보는 종목'의 값 그대로(시연용)
const NOW: Stock[] = [
  { rank: 1, name: "삼성전자", logo: SAMSUNG, flag: true, rate: "+2.24%", up: true, price: "205,500원" },
  { rank: 2, name: "SK하이닉스", logo: HYNIX, flag: true, rate: "+3.81%", up: true, price: "1,388,000원" },
  { rank: 3, name: "엑스게이트", logo: { kind: "img", src: `${A}/logo-xgate.png` }, flag: true, rate: "0.00%", up: false, price: "25,850원" },
  { rank: 4, name: "LG씨엔에스", logo: { kind: "text", text: "LG" }, flag: false, rate: "0.00%", up: false, price: "90,800원" },
  { rank: 5, name: "아이씨티케이", logo: { kind: "text", text: "아" }, flag: false, rate: "0.00%", up: false, price: "36,000원" },
];

function Viewing({ count }: { count: string }) {
  return (
    <div className="flex h-[46px] w-full shrink-0 items-center rounded-[14px] bg-[#fafafc] px-[20px]">
      <span className="text-[15px] leading-[1.2] tracking-[-0.3px] whitespace-nowrap text-[#333]">
        {"🔥 "}
        <span className="text-[#6a42de]">{count}</span>
        {" 조회중"}
      </span>
    </div>
  );
}

const LISTED = [
  { name: "신영스팩12호", date: "26/12/03", diff: "▼ -528 (-22.00)%" },
  { name: "유캐스트", date: "26/11/30", diff: "▼ -2,200 (-15.66)%" },
  { name: "엠비디", date: "26/11/24", diff: "▼ -2,160 (-36.42)%" },
];

function Shortcut({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex shrink-0 flex-col items-center gap-[8px]">
      <span className="relative block size-[40px] shrink-0">{children}</span>
      <span className="text-[15px] leading-[1.2] tracking-[-0.3px] whitespace-nowrap text-[#666]">{label}</span>
    </div>
  );
}

function Service({ title, desc, isNew = false, children }: { title: string; desc: string; isNew?: boolean; children: ReactNode }) {
  return (
    <div className="flex w-full shrink-0 items-center gap-[14px] py-[18px]">
      <span className="relative block size-[34px] shrink-0">{children}</span>
      <span className="flex min-w-0 flex-1 flex-col items-start gap-[4px]">
        <span className="flex items-center gap-[8px]">
          <span className="text-[19px] font-medium leading-[1.2] tracking-[-0.38px] whitespace-nowrap text-[#111]">{title}</span>
          {isNew && (
            <span className="flex size-[18px] items-center justify-center rounded-[9px] bg-[#e22d72] text-[11px] font-bold leading-[1.2] text-white">
              N
            </span>
          )}
        </span>
        <span className="block w-full truncate text-[15px] leading-[1.2] tracking-[-0.3px] text-[#999]">{desc}</span>
      </span>
    </div>
  );
}

function Header() {
  return (
    <div className="flex h-[38px] w-full shrink-0 items-center justify-between overflow-clip pr-[18.5px] pl-[15px]">
      <Link
        href="/"
        aria-label="휴대폰 홈 화면으로"
        className="-m-[7px] flex size-[44px] shrink-0 items-center justify-center"
      >
        <Img src={`${A}/icon-back.svg`} width={30} height={30} className="block size-[30px]" />
      </Link>
      <div aria-hidden className="flex shrink-0 items-center gap-[20px] overflow-clip">
        <div className="flex shrink-0 items-center overflow-clip rounded-[18px] border border-solid border-[#dfe0e5] bg-white p-[3px]">
          <span className="flex items-center rounded-[15px] bg-linear-to-r from-[#6e5cff] to-[#c643fe] px-[8px] py-[4px] text-[14px] font-bold leading-[20px] tracking-[-0.28px] text-white">
            일반
          </span>
          <span className="flex items-center px-[8px] py-[4px] text-[14px] font-medium leading-[20px] tracking-[-0.28px] text-[#383b40]">
            간편
          </span>
        </div>
        <Img src={`${A}/icon-bell.svg`} width={29} height={29} className="block size-[29px] shrink-0" />
        <Img src={`${A}/icon-more.svg`} width={15} height={30} className="block h-[30px] w-[15px] shrink-0" />
      </div>
    </div>
  );
}

function Tabs() {
  return (
    <nav
      aria-label="영웅문S# 탭"
      className="flex h-[64px] w-full shrink-0 items-center gap-[23px] overflow-clip pr-[24px] pl-[32px] text-[26.5px] font-bold tracking-[-0.795px] whitespace-nowrap"
    >
      <span className="shrink-0 leading-[38px] text-[#222]" aria-current="page">
        주식
      </span>
      <Link href="/community" className="flex h-[64px] shrink-0 items-center leading-[38px] text-[#bbb]">
        커뮤니티
      </Link>
      <span className="shrink-0 leading-[38px] text-[#bbb]">상품</span>
      <span className="shrink-0 leading-[38px] text-[#bbb]">혜택</span>
    </nav>
  );
}

function Body() {
  return (
    <div className="flex w-full flex-col items-center gap-[15px] px-[19px] pt-[9px] pb-[28px]">
      {/* 검색창(누를 수 없음) */}
      <div className="flex h-[58px] w-full shrink-0 items-center justify-between rounded-[29px] border-[0.5px] border-solid border-[#e7e6e8] bg-white pr-[22px] pl-[32px] drop-shadow-[0px_3px_5px_rgba(107,66,222,0.1)]">
        <span className="truncate text-[18px] leading-[1.2] tracking-[-0.36px] text-[#bbb]">메뉴·종목(초성) 검색 가능</span>
        <Img src={`${A}/icon-search.svg`} width={29} height={29} className="block size-[28.8px] shrink-0" />
      </div>

      <div className="flex h-[55px] w-full shrink-0 items-center justify-between gap-[8px] pt-[11px] pl-[5px]">
        <div className="flex h-[44px] w-[84px] shrink-0 items-center justify-between rounded-[22px] bg-[#e3ddf2] px-[5px]">
          <span className="flex size-[34px] items-center justify-center rounded-[17px] bg-white">
            <Img src={`${A}/flag-kr.svg`} width={24} height={24} className="block size-[24px]" />
          </span>
          <span className="flex size-[34px] items-center justify-center rounded-[17px]">
            <span className="relative block size-[24px] overflow-clip rounded-[12px] border-[1.5px] border-solid border-[#d6d9e0] bg-white opacity-50 mix-blend-luminosity">
              {[-1.5, 5.37, 12.25, 19.12].map((top) => (
                <span key={top} className="absolute left-[-1.5px] h-[3.491px] w-[24px] bg-[#d33b4a]" style={{ top }} />
              ))}
              <span className="absolute top-[-1.5px] left-[-1.5px] h-[10.364px] w-[11.455px] bg-[#33488f]" />
            </span>
          </span>
        </div>
        {/* 이벤트 배너: 석이가 넣은 캡처에서 자른 그림(피그마와 같은 자리를 잘라 보여요) */}
        <span className="relative block h-[43px] w-[229px] min-w-0 shrink overflow-hidden mix-blend-darken">
          <Img
            src={`${A}/event-banner-src.jpg`}
            alt="휴면고객 최대 2만 1천원"
            className="absolute block h-[2223.26%] w-[192.14%] max-w-none"
            style={{ left: "-83.84%", top: "-600%" }}
          />
        </span>
      </div>

      {/* 내계좌(가짜 번호 · 0원, 시연용) */}
      <div className={`${CARD} gap-[9px] pt-[27px] pb-[21px]`}>
        <div className="flex w-full items-center gap-[10px]">
          <span className="flex items-center justify-center rounded-[12px] bg-[#f0ebfc] px-[13.5px] py-px text-[15px] font-medium leading-[22px] tracking-[-0.3px] text-[#6a42de]">
            내계좌
          </span>
          <span className="truncate text-[17px] font-medium leading-[1.2] tracking-[-0.34px] text-[#222]">1234-5678 [위탁종합]</span>
          <Img src={`${A}/icon-account-chevron.svg`} width={24} height={19} className="block h-[19.2px] w-[24.2px] shrink-0" />
          <span className="h-px min-w-px flex-1" />
          <Img src={`${A}/icon-copy.svg`} width={24} height={20} className="block h-[20px] w-[24px] shrink-0" />
          <Img src={`${A}/icon-eye.svg`} width={22} height={22} className="block size-[22px] shrink-0" />
        </div>
        <span className="h-px w-full bg-[#e2e2e2]" />
        <div className="flex h-[37px] w-full items-center justify-between pt-[11px] whitespace-nowrap">
          <span className="text-[16.5px] leading-[20px] tracking-[-0.33px] text-[#999]">국내주식 평가금액</span>
          <span className="text-[19px] font-bold leading-[23px] tracking-[-0.38px] text-[#222]">0원</span>
        </div>
        <div className="flex w-full items-center justify-between whitespace-nowrap">
          <span className="text-[16.5px] leading-[20px] tracking-[-0.33px] text-[#999]">총 평가손익</span>
          <span className="text-[19px] font-bold leading-[23px] tracking-[-0.38px] text-[#222]">0원</span>
        </div>
        <div className="flex w-full items-center justify-center gap-[6px] pt-[10px]">
          <span className="text-[16px] leading-[1.2] tracking-[-0.32px] text-[#999]">펼치기</span>
          <Img src={`${A}/icon-expand.svg`} width={21} height={21} className="block size-[20.8px]" />
        </div>
      </div>

      <div className={`${CARD} gap-[11px] pt-[28px] pb-[22px]`}>
        <div className="flex w-full items-center justify-between pb-[10px]">
          <Title demo>지금 이 순간</Title>
          <Img src={`${A}/icon-refresh.svg`} width={24} height={24} className="block size-[24px]" />
        </div>
        <div className="flex h-[47px] w-full items-start gap-[7px] overflow-x-auto overflow-y-clip pb-[8px] [scrollbar-width:none]">
          <Chip on>실시간조회</Chip>
          <Chip>키움매수</Chip>
          <Chip>등락률상위</Chip>
          <Chip>등락률하위</Chip>
        </div>
        {NOW.map((s) => (
          <StockRow key={s.name} s={s} />
        ))}
        <More />
      </div>

      <div className={`${CARD} gap-[14px] pt-[28px] pb-[22px]`}>
        <Title demo>즐겨보는 종목</Title>
        <div className="flex gap-[7px]">
          <Chip on>최근조회</Chip>
          <Chip>관심종목</Chip>
        </div>
        <StockRow s={{ name: "삼성전자", logo: SAMSUNG, flag: true, rate: "+2.24%", up: true, price: "205,500원" }} />
        <Viewing count="10,268명" />
        <StockRow s={{ name: "SK하이닉스", logo: HYNIX, flag: true, rate: "+3.81%", up: true, price: "1,388,000원" }} />
        <Viewing count="8,872명" />
        <StockRow
          s={{ name: "키움증권", logo: { kind: "img", src: `${A}/logo-kiwoom.png` }, flag: false, rate: "+0.62%", up: true, price: "242,500원" }}
        />
        <More />
      </div>

      <div className={`${CARD} gap-[14px] pt-[28px] pb-[22px]`}>
        <div className="flex w-full items-center justify-between">
          <div className="flex items-center gap-[6px]">
            <Title demo>오늘의 시장</Title>
            <Img src={`${A}/icon-info.svg`} width={16} height={16} className="block size-[16px]" />
          </div>
          <Img src={`${A}/icon-refresh.svg`} width={24} height={24} className="block size-[24px]" />
        </div>
        <div className="flex w-full items-start gap-[10px] leading-[1.2] whitespace-nowrap">
          {[
            { name: "코스피", value: "5,518.27", on: true },
            { name: "코스닥", value: "756.13", on: false },
          ].map((x) => (
            <div
              key={x.name}
              className={`flex min-w-0 flex-1 flex-col items-start gap-[4px] rounded-[14px] border-solid bg-white px-[16px] py-[14px] ${
                x.on ? "border-[1.5px] border-[#5661ff]" : "border border-[#e2e2e2]"
              }`}
            >
              <span className="text-[15px] font-bold tracking-[-0.3px] text-[#111]">{x.name}</span>
              <span className="flex items-end gap-[6px]">
                <span className="text-[18px] font-bold tracking-[-0.36px] text-[#666]">{x.value}</span>
                <span className="text-[14px] tracking-[-0.28px] text-[#333]">0.00%</span>
              </span>
            </div>
          ))}
        </div>
        <div className="flex w-full flex-col gap-[8px] rounded-[14px] bg-[#fafafc] px-[12px] py-[14px] text-[15px] leading-[1.2] tracking-[-0.3px] whitespace-nowrap">
          {[
            [["상승", "0종목", "#e22d72"], ["보합", "0종목", "#333"], ["하락", "0종목", "#1c4fde"]],
            [["개인", "+6,220", "#e22d72"], ["외국인", "-3,836", "#1c4fde"], ["기관", "-1,919", "#1c4fde"]],
          ].map((row, i) => (
            <div key={i} className="flex w-full">
              {row.map(([k, v, color]) => (
                <span key={k} className="flex min-w-0 flex-1 items-center gap-[10px]">
                  <span className="text-[#999]">{k}</span>
                  <span style={{ color }}>{v}</span>
                </span>
              ))}
            </div>
          ))}
        </div>
        <div className="flex h-[56px] w-full items-center justify-center gap-[6px] rounded-[16px] bg-[#f2f6ff]">
          <span className="text-[17px] font-medium leading-[1.2] tracking-[-0.34px] text-[#3f8dfb]">AI시황 보기</span>
          <Img src={`${A}/icon-ai.svg`} width={18} height={18} className="block size-[18px]" />
        </div>
      </div>

      <div className={`${CARD} gap-[20px] pt-[28px] pb-[22px]`}>
        <Title>서비스 바로가기</Title>
        <div className="flex w-full items-start justify-between px-[10px] pt-[4px]">
          <Shortcut label="호가">
            <span className="absolute top-[6px] left-[6px] h-[12px] w-[28px] rounded-[4px] bg-[#ff5e7e]" />
            <span className="absolute top-[22px] left-[6px] h-[12px] w-[28px] rounded-[4px] bg-[#4f8dff]" />
          </Shortcut>
          <Shortcut label="종목차트">
            <span className="absolute top-[10px] left-[8px] h-[24px] w-[2px] rounded-[1px] bg-[#39a9f0]" />
            <span className="absolute top-[14px] left-[5px] h-[16px] w-[8px] rounded-[3px] bg-[#39a9f0]" />
            <span className="absolute top-[4px] left-[19px] h-[30px] w-[2px] rounded-[1px] bg-[#ff4f81]" />
            <span className="absolute top-[9px] left-[16px] h-[20px] w-[8px] rounded-[3px] bg-[#ff4f81]" />
            <span className="absolute top-[12px] left-[30px] h-[22px] w-[2px] rounded-[1px] bg-[#39a9f0]" />
            <span className="absolute top-[16px] left-[27px] h-[14px] w-[8px] rounded-[3px] bg-[#39a9f0]" />
          </Shortcut>
          <Shortcut label="잔고">
            <span className="absolute top-[5px] left-[5px] flex size-[30px] items-center justify-center rounded-[15px] bg-[#39a9f0] text-[15px] font-bold leading-[1.2] text-white">
              ₩
            </span>
          </Shortcut>
          <Shortcut label="실현손익">
            <span className="absolute top-[5px] left-[9px] h-[8px] w-[20px] rounded-[3px] bg-[#4ccb8a]" />
            <span className="absolute top-[10px] left-[4px] h-[24px] w-[32px] rounded-[6px] bg-[#9b7bff]" />
            <span className="absolute top-[17px] left-[25px] size-[9px] rounded-[4.5px] bg-[#6a42de]" />
          </Shortcut>
        </div>
        <div className="flex h-[54px] w-full items-center justify-center gap-[8px] rounded-[16px] bg-[#f5f5f5]">
          <span className="text-[17px] font-bold leading-[1.2] tracking-[-0.34px] text-[#666]">메뉴 편집하기</span>
          <Img src={`${A}/icon-edit.svg`} width={18} height={18} className="block size-[18px]" />
        </div>
      </div>

      <div className={`${CARD} gap-[12px] pt-[28px] pb-[22px]`}>
        <div className="flex w-full items-center justify-between">
          <Title demo>신규 상장 종목</Title>
          <Img src={`${A}/icon-info.svg`} width={16} height={16} className="block size-[16px]" />
        </div>
        {LISTED.map((x) => (
          <div key={x.name} className="flex w-full flex-col items-start gap-[10px] rounded-[20px] bg-[#fafafc] px-[20px] py-[18px]">
            <div className="flex w-full items-center gap-[8px]">
              <span className="flex size-[30px] shrink-0 items-center justify-center rounded-[15px] bg-[#2d69b6] text-[8px] font-bold leading-[1.2] tracking-[-0.16px] text-white">
                코스닥
              </span>
              <span className="truncate text-[19px] font-bold leading-[1.2] tracking-[-0.38px] text-[#111]">{x.name}</span>
              <span className="h-px min-w-px flex-1" />
              <Img src={`${A}/icon-bell-24.svg`} width={24} height={24} className="block size-[24px] shrink-0" />
            </div>
            <div className="flex items-center gap-[8px] whitespace-nowrap">
              <span className="rounded-[10px] bg-[#f0ebfc] px-[8px] py-[2px] text-[14px] leading-[1.2] tracking-[-0.28px] text-[#6a42de]">{x.date}</span>
              <span className="text-[15px] leading-[1.2] tracking-[-0.3px] text-[#999]">상장일 대비 ·</span>
              <span className="text-[15px] leading-[1.2] tracking-[-0.3px] text-[#1c4fde]">{x.diff}</span>
            </div>
          </div>
        ))}
      </div>

      <div className={`${CARD} gap-[16px] pt-[28px] pb-[22px]`}>
        <div className="flex w-full items-center gap-[10px]">
          <h2 className={TITLE}>랭킹</h2>
          <span className="h-[18px] w-px shrink-0 bg-[#e2e2e2]" />
          <span className="text-[22px] font-bold leading-[26px] tracking-[-0.44px] whitespace-nowrap text-[#b7b7b7]">주주알림</span>
          <span className="h-px min-w-px flex-1" />
          <span className="truncate text-[14px] leading-[1.2] tracking-[-0.28px] text-[#999]">1234-5678 [위탁종합]</span>
          <Img src={`${A}/icon-account-small.svg`} width={16} height={16} className="block size-[16px] shrink-0" />
        </div>
        <div className="flex h-[168px] w-full gap-[12px] overflow-x-auto overflow-y-clip [scrollbar-width:none]">
          {["MY랭킹", "국내정규전"].map((t) => (
            <div key={t} className="flex h-[168px] w-[222px] shrink-0 flex-col justify-between rounded-[20px] bg-[#fafafc] px-[22px] py-[20px]">
              <span className="flex items-center gap-[6px]">
                <span className="text-[17px] font-medium leading-[1.2] tracking-[-0.34px] text-[#6a42de]">{t}</span>
                <Img src={`${A}/icon-chevron-16.svg`} width={16} height={16} className="block size-[16px]" />
              </span>
              <span className="flex w-full flex-col items-end gap-[6px] leading-[1.2] whitespace-nowrap">
                <span className="text-[22px] font-bold tracking-[-0.44px] text-[#222]">-위</span>
                <span className="text-[15px] tracking-[-0.3px] text-[#999]">12/03 기준</span>
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className={`${CARD} pt-[28px] pb-[8px]`}>
        <Title>서비스 둘러보기</Title>
        <Service title="주식더모으기" desc="매수 타이밍 고민 없이 분산투자 해보세요">
          <span className="absolute top-px left-px flex size-[32px] items-center justify-center rounded-[16px] bg-[#ffd9e6] text-[15px] font-bold leading-[1.2] text-[#ff5e8a]">
            ₩
          </span>
        </Service>
        <span className="h-px w-full bg-[#eee]" />
        <Service title="원스크린 주문" desc="차트, 잔고, ETF 정보를 한 화면에서" isNew>
          <span className="absolute top-[2px] left-[5px] h-[30px] w-[24px] rounded-[5px] bg-[#e3e6ee]" />
          <span className="absolute top-[9px] left-[10px] h-[12px] w-[4px] rounded-[2px] bg-[#ff4f81]" />
          <span className="absolute top-[13px] left-[16px] h-[9px] w-[4px] rounded-[2px] bg-[#39a9f0]" />
          <span className="absolute top-[8px] left-[22px] h-[12px] w-[4px] rounded-[2px] bg-[#ff4f81]" />
        </Service>
        <span className="h-px w-full bg-[#eee]" />
        <Service title="배당키움" desc="내 배당금 확인 & 원하는 배당주 찾기">
          <span className="absolute top-[2px] left-[2px] size-[26px] rounded-[6px] bg-[#e3e6ee]" />
          <span className="absolute top-[17px] left-[17px] flex size-[16px] items-center justify-center rounded-[8px] bg-[#1fb57a] text-[9px] font-bold leading-[1.2] text-white">
            ₩
          </span>
        </Service>
      </div>

      <div className="flex h-[56px] w-full items-center justify-center gap-[6px]">
        <span className="text-[16px] leading-[1.2] tracking-[-0.32px] text-[#999]">홈 화면 편집</span>
        <Img src={`${A}/icon-home-edit.svg`} width={18} height={18} className="block size-[18px]" />
      </div>
    </div>
  );
}

// 피그마 03 '기존 · 한 줄 띠'
function Band() {
  return (
    <div className="relative flex h-[34px] w-full shrink-0 items-center gap-[14px] overflow-clip bg-white pr-[10px] pl-[7px]">
      <div className="absolute inset-0 rounded-t-[10px] border-t border-solid border-[#f0f0f3] bg-[#fafafc]" />
      <div className="relative flex shrink-0 items-center gap-px overflow-clip rounded-[12px] border border-solid border-[#da56c1] bg-white py-px pr-px pl-[3px]">
        <span className="text-[10px] font-medium leading-[14px] tracking-[-0.2px] whitespace-nowrap text-[#da56c1]">지수</span>
        <span className="flex items-center rounded-[10px] bg-linear-to-r from-[#bc51de] to-[#e557b7] px-[4.5px] py-[3px] text-[10px] font-bold leading-[14px] tracking-[-0.2px] text-white">
          채팅
        </span>
      </div>
      <p className="relative min-w-0 truncate text-[14.5px] leading-[20px] tracking-[-0.29px] text-[#333]">
        혼자 머리 싸매지 말고, 주주들이랑 뇌피셜 <b className="font-bold">공유</b>ㄱㄱ
      </p>
    </div>
  );
}

export function HeroesHome() {
  return (
    <main className="relative flex h-dvh w-full flex-col overflow-hidden bg-[#f4f1ff] pt-[calc(env(safe-area-inset-top)+8px)]">
      <Header />
      <Tabs />
      <div className="min-h-0 flex-1 overflow-x-clip overflow-y-auto">
        <Body />
      </div>
      <Band />
      <BottomMenu />
      {/* 왼쪽 가장자리 손잡이(원본 화면에 있는 것) */}
      <Img
        src={`${A}/edge-handle.svg`}
        width={11}
        height={57}
        className="pointer-events-none absolute left-0 block h-[57px] w-[11px]"
        style={{ top: "calc(84px + env(safe-area-inset-top))" }}
      />
    </main>
  );
}
