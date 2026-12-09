// 영웅문S# '상품' · '혜택' 탭(12/9 동동 요청, 석이 확인 필요). 피그마에 없는 화면이에요.
// 실제 앱 화면의 첫 화면 짜임만 코드로 그렸어요. 모양만 있고, 누를 수 있는 곳은 탭 · 머리 줄 · 상품의 '연금 | 중개형ISA'(굵은 글씨만 옮겨 가요)뿐이에요.
// 아이콘은 단순한 도형으로 그렸어요. 상품의 폴더 아이콘만 동동이 준 캡처에서 자른 그림이에요(12/9, 석이가 써도 된다고 함).
// 포인트 숫자는 시연용 값이에요('시연용' 표시).

import { AssetTabs } from "./HostControls";
import { Img } from "./Img";

const CARD = "w-full shrink-0 rounded-[26px] bg-white";
const TITLE = "whitespace-nowrap text-[20px] font-bold leading-[1.2] tracking-[-0.4px] text-[#222]";

function DemoTag() {
  return (
    <span className="shrink-0 rounded-[6px] bg-[#eeeef2] px-[5px] py-px text-[11px] font-medium leading-[15px] tracking-[-0.22px] text-[#666]">
      시연용
    </span>
  );
}

function Chevron({ color = "#666" }: { color?: string }) {
  return (
    <svg width="9" height="16" viewBox="0 0 9 16" fill="none" aria-hidden className="shrink-0">
      <path d="m1 1 7 7-7 7" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Coin({ size = 20 }: { size?: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full bg-[#ffb81c] font-bold leading-none text-white"
      style={{ width: size, height: size, fontSize: size * 0.6 }}
      aria-hidden
    >
      P
    </span>
  );
}

// ── 혜택 ─────────────────────────────────────────────────────
const MISSIONS = [
  { name: "출석체크", point: "3~20P", icon: "stamp" },
  { name: "오늘 뜨는 ETF 테마", point: "5P", icon: "flame" },
  { name: "키움비중 상위종목", point: "10P", icon: "medal" },
  { name: "야구 게임 미션하기", point: "30P", icon: "game" },
] as const;

function MissionIcon({ icon }: { icon: (typeof MISSIONS)[number]["icon"] }) {
  return (
    <svg width="44" height="44" viewBox="0 0 44 44" fill="none" aria-hidden>
      {icon === "stamp" && (
        <>
          <circle cx="24" cy="12" r="7" fill="#7db4ff" />
          <path d="M21 17h6l2 10h-10l2-10Z" fill="#7db4ff" />
          <rect x="9" y="27" width="26" height="6" rx="3" fill="#2f7df6" transform="rotate(-12 22 30)" />
        </>
      )}
      {icon === "flame" && (
        <>
          <path d="M22 5c2 7 10 9 10 19a10 10 0 0 1-20 0c0-5 3-7 4-11 2 2 3 3 3 5 2-4 2-8 3-13Z" fill="#ff5252" />
          <path d="M22 22c1 3 5 4 5 8a5 5 0 0 1-10 0c0-3 3-4 5-8Z" fill="#ffc94d" />
        </>
      )}
      {icon === "medal" && (
        <>
          <path d="M14 6h16l-4 12h-8L14 6Z" fill="#ff5a5a" />
          <circle cx="22" cy="27" r="11" fill="#ffc93c" />
          <path d="m16 29 4-4 3 3 5-5" stroke="#ff6b4a" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {icon === "game" && (
        <>
          {/* 실제 앱의 캐릭터 그림 자리. 공식 캐릭터는 그리지 않고 공과 방망이로 대신했어요. */}
          <circle cx="17" cy="26" r="10" fill="#f1f1f5" stroke="#d8d8e0" strokeWidth="1.5" />
          <path d="M11 20c3 3 3 9 0 12M23 20c-3 3-3 9 0 12" stroke="#ff6b6b" strokeWidth="1.4" strokeLinecap="round" />
          <rect x="29" y="6" width="6" height="26" rx="3" fill="#c98b4e" transform="rotate(24 32 19)" />
        </>
      )}
    </svg>
  );
}

export function BenefitsBody() {
  return (
    <>
      {/* 포인트 */}
      <section className="flex w-full shrink-0 overflow-clip rounded-[26px] bg-[#ffc233]">
        <div className="flex min-w-0 flex-1 flex-col rounded-[26px] bg-white px-[24px] py-[22px]">
          <div className="flex items-center gap-[10px] pb-[18px]">
            <Coin size={26} />
            <span className="min-w-0 truncate text-[18px] leading-[1.2] tracking-[-0.36px] text-[#444]">
              포인트 동의가 필요해요
            </span>
          </div>
          <div className="flex items-center justify-between gap-[8px] border-t border-solid border-[#ececf0] pt-[18px]">
            <span className="flex min-w-0 items-center gap-[6px]">
              <span className="truncate text-[17px] leading-[1.2] tracking-[-0.34px] text-[#999]">획득 가능 포인트</span>
              <DemoTag />
            </span>
            <span className="shrink-0 text-[20px] font-bold leading-[1.2] tracking-[-0.4px] text-[#222]">13,080P</span>
          </div>
        </div>
        <span className="flex w-[42px] shrink-0 items-center justify-center" aria-hidden>
          <Chevron color="#fff" />
        </span>
      </section>

      {/* 미션 */}
      <section className={`${CARD} flex flex-col gap-[16px] px-[24px] pb-[24px] pt-[28px]`}>
        <div className="flex items-center justify-between">
          <h2 className={TITLE}>키움미션하고 포인트 받아요</h2>
          <Chevron />
        </div>
        <div className="flex gap-[8px]" aria-hidden>
          <span className="flex h-[38px] items-center rounded-[19px] bg-[#333] px-[18px] text-[15px] font-bold tracking-[-0.3px] text-white">
            #일일
          </span>
          <span className="flex h-[38px] items-center rounded-[19px] border border-solid border-[#dcdce2] bg-white px-[18px] text-[15px] tracking-[-0.3px] text-[#666]">
            #주간
          </span>
        </div>
        <ul className="grid grid-cols-2 gap-[4px] overflow-clip rounded-[22px]">
          {MISSIONS.map((m) => (
            <li key={m.name} className="flex h-[170px] flex-col items-center justify-center gap-[10px] bg-[#fafafc] px-[6px]">
              <MissionIcon icon={m.icon} />
              <span className="max-w-full truncate pt-[6px] text-[16px] leading-[1.2] tracking-[-0.32px] text-[#333]">
                {m.name}
              </span>
              <span className="flex items-center gap-[6px] text-[17px] font-medium leading-[1.2] text-[#222]">
                <Coin size={18} />
                {m.point}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

// ── 상품 ─────────────────────────────────────────────────────
const PRODUCTS = [
  { name: "발행어음", icon: "note" },
  { name: "중개형 ISA", icon: "isa" },
  { name: "국내채권", icon: "bond" },
  { name: "연금", icon: "pension" },
  { name: "해외채권", icon: "bondUs" },
] as const;

// 상품 종류 아이콘. 실제 앱 화면의 모양(집 · 카드 · 증서 · 돈주머니)을 보고 코드로 그린 도형이에요(12/9 동동 요청, 석이 확인 필요).
function ProductIcon({ icon }: { icon: (typeof PRODUCTS)[number]["icon"] }) {
  const won = (x: number, y: number, fill: string, size = 9) => (
    <text x={x} y={y} textAnchor="middle" fontSize={size} fontWeight="700" fill={fill}>
      ₩
    </text>
  );
  return (
    <svg aria-hidden viewBox="0 0 44 40" className="block h-[40px] w-[44px]">
      {icon === "note" && (
        <>
          <path d="M3 15 18 4l15 11v3H3z" fill="#8ff0d6" />
          <circle cx="18" cy="12" r="2.4" fill="#fff" />
          <path d="M7 19h4v11H7zM16 19h4v11h-4zM25 19h4v11h-4z" fill="#8ff0d6" />
          <rect x="3" y="30" width="30" height="4" rx="1" fill="#8ff0d6" />
          <rect x="22" y="23" width="19" height="13" rx="2" fill="#3fa98a" />
          {won(31.5, 33, "#fff")}
        </>
      )}
      {icon === "isa" && (
        <>
          <rect x="3" y="8" width="38" height="26" rx="3" fill="#7a4df5" />
          <path d="M3 11a3 3 0 0 1 3-3h32a3 3 0 0 1 3 3v2H3z" fill="#b79cff" />
          <rect x="3" y="31" width="38" height="3" rx="1.5" fill="#5f35d6" />
          <text x="22" y="27" textAnchor="middle" fontSize="10" fontWeight="700" fill="#fff">
            ISA
          </text>
        </>
      )}
      {(icon === "bond" || icon === "bondUs") && (
        <>
          <rect x="3" y="6" width="36" height="25" rx="4" fill={icon === "bond" ? "#2f7df6" : "#3fb37f"} />
          <rect x="6" y="9" width="30" height="19" rx="2.5" fill={icon === "bond" ? "#5fb4ff" : "#8fe0b6"} />
          <rect x="10" y="14" width="13" height="2.4" rx="1.2" fill="#fff" />
          <rect x="10" y="19" width="8" height="2.4" rx="1.2" fill="#fff" />
          <path d="M26 27h8v10l-4-3-4 3z" fill={icon === "bond" ? "#39a9f0" : "#2f9a68"} />
          <circle cx="30" cy="24" r="6.5" fill={icon === "bond" ? "#1c4fde" : "#1f8a57"} />
        </>
      )}
      {icon === "pension" && (
        <>
          <path d="M14 5h16l-3 7H17z" fill="#f0465a" />
          <path d="M22 11c11 0 16 9 16 16 0 6-5 9-16 9S6 33 6 27c0-7 5-16 16-16z" fill="#f0465a" />
          <rect x="15" y="10" width="14" height="3.4" rx="1.7" fill="#c9283c" />
          {won(22, 29, "#fff", 12)}
        </>
      )}
    </svg>
  );
}

// 로그인해야 보이는 칸을 흐리게 가린 자리(실제 앱 모양). 값이 없어서 회색 막대로만 그려요.
function BlurRows({ rows }: { rows: number }) {
  return (
    <div className="flex flex-col gap-[22px] opacity-70 blur-[5px]" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-[14px]">
          <span className={`size-[38px] shrink-0 rounded-full ${i % 2 ? "bg-[#bcd3ff]" : "bg-[#ffd9b0]"}`} />
          <span className="h-[14px] w-[84px] rounded-[7px] bg-[#d9d9e0]" />
          <span className="h-px flex-1" />
          <span className="flex flex-col items-end gap-[8px]">
            <span className="h-[14px] w-[92px] rounded-[7px] bg-[#cfcfd8]" />
            <span className="h-[10px] w-[56px] rounded-[5px] bg-[#ffc9d6]" />
          </span>
        </div>
      ))}
    </div>
  );
}

export function ProductsBody() {
  return (
    <>
      {/* 내 자산 */}
      <section className={`${CARD} relative flex flex-col gap-[26px] px-[28px] pb-[30px] pt-[26px]`}>
        <div className="flex items-center justify-between">
          <AssetTabs />
        </div>
        <BlurRows rows={2} />
        <span className="absolute left-1/2 top-[58%] flex h-[44px] -translate-x-1/2 -translate-y-1/2 items-center gap-[8px] whitespace-nowrap rounded-[10px] border border-solid border-[#8a8a94] bg-white px-[18px] text-[16px] font-medium tracking-[-0.32px] text-[#222]">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
            <circle cx="7" cy="7" r="5" stroke="#222" strokeWidth="1.6" />
            <path d="m11 11 3.5 3.5" stroke="#222" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          내 자산 조회하기
        </span>
      </section>

      {/* 상품 종류 */}
      <section className={`${CARD} overflow-clip py-[26px] pl-[20px]`}>
        <ul className="flex gap-[6px] overflow-x-auto pr-[20px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {PRODUCTS.map((p) => (
            <li key={p.name} className="flex w-[78px] shrink-0 flex-col items-center gap-[10px]">
              <ProductIcon icon={p.icon} />
              <span className="whitespace-nowrap text-[15px] leading-[1.2] tracking-[-0.3px] text-[#555]">{p.name}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* 맞춤 상품 */}
      <section className={`${CARD} relative flex flex-col gap-[26px] px-[28px] pb-[24px] pt-[30px]`}>
        <div className="flex flex-col gap-[10px] opacity-70 blur-[5px]" aria-hidden>
          <span className="h-[20px] w-[220px] max-w-full rounded-[10px] bg-[#c9c9d2]" />
          <span className="h-[12px] w-[90px] rounded-[6px] bg-[#dedee5]" />
          <span className="mt-[10px] h-[36px] w-[104px] rounded-[18px] bg-[#9a9aa6]" />
        </div>
        <BlurRows rows={2} />
        {/* 실제 앱의 아이콘. 동동이 준 캡처에서 자른 그림이에요(12/9, 석이가 써도 된다고 함, 쓰임은 준법 검토 필요). */}
        <span className="absolute left-1/2 top-[38%] flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-[8px]" aria-hidden>
          <Img src="/figma/products/icon-folder.png" width={96} height={96} className="block size-[96px]" />
          <span className="h-[5px] w-[68px] rounded-full bg-[#d9c8ff] opacity-70" />
        </span>
        <span className="flex h-[58px] w-full items-center justify-center rounded-[16px] bg-[#23225c] text-[18px] font-bold tracking-[-0.36px] text-white">
          나한테 딱맞는 상품보기
        </span>
      </section>
    </>
  );
}
