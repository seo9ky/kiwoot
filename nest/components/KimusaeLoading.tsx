import type { CSSProperties, ReactNode } from "react";
import { Img } from "@/components/community/Img";

// 화면을 불러오는 동안 보여 주는 키무새 로딩 화면(12/10 석이 요청: 작은 글자만 보이던 것을 바꿈).
// 키무새는 02 로딩 화면의 '둥지에 앉은 키무새' 조각(public/figma/02/kimusae-*.svg, 피그마 그대로)을 겹쳐 그려요.
// 새 캐릭터 그림을 만들지 않고, 상황마다 곁에 두는 소품(종목 칩 · 카드 · 원문 종이 · 말풍선 · 프로필 카드)만 도형으로 그려요.
// 문구는 정해 둔 문장이에요(키무새의 말은 정해 둔 틀로만, 루트 CLAUDE.md 4절). 숫자는 넣지 않아요.
// 움직임을 줄인 기기에서는 멈춘 그림이에요(globals.css의 .kimu-anim).
// 0.35초 안에 끝나는 전환에는 보이지 않아요(.kimu-appear, 12/10 석이: 금방 바뀌는 곳에 로딩 화면이 번쩍이지 않게).
export type LoadingScene = "nest" | "box" | "source" | "chat" | "profile" | "plain";

const TEXT: Record<LoadingScene, string> = {
  nest: "키무새가 둥지를 펼치고 있어요",
  box: "키무새가 지난 둥지를 꺼내고 있어요",
  source: "키무새가 원문을 펼치고 있어요",
  chat: "키무새가 채팅을 모으고 있어요",
  profile: "키무새가 프로필을 가져오고 있어요",
  plain: "키무새가 준비하고 있어요",
};

// 둥지에 앉은 키무새(240×240 칸, 조각 6개를 피그마 위치 그대로). 머리 · 날개만 따로 움직여요.
const PARTS: [string, string, string?][] = [
  ["kimusae-nest-back", "77.08% 17.5% 13.75% 17.5%"],
  ["kimusae-tail", "44.97% 54.78% 17.43% 11.18%"],
  ["kimusae-body", "42.17% 27.01% 5.5% 24.51%"],
  ["kimusae-wing", "50.83% 50.12% 15.42% 32.01%", "wing"],
  ["kimusae-head", "15% 11.1% 43.33% 37.5%", "head"],
  ["kimusae-nest-front", "78.37% 11.82% 1.67% 11.82%"],
];

const anim = (name: string, d: number, delay = 0, origin?: string): CSSProperties =>
  ({
    animationName: name,
    "--kimu-d": `${d}s`,
    "--kimu-delay": `${delay}s`,
    transformOrigin: origin,
  }) as CSSProperties;

function Bird() {
  return (
    <div className="kimu-anim absolute inset-0" style={anim("kimu-bob", 1.8)}>
      {PARTS.map(([name, inset, part]) => (
        <span
          key={name}
          className={`absolute block ${part ? "kimu-anim" : ""}`}
          style={{
            inset,
            ...(part === "head" ? anim("kimu-head", 2.4, 0.2, "50% 85%") : {}),
            ...(part === "wing" ? anim("kimu-wing", 0.9, 0, "70% 15%") : {}),
          }}
        >
          <Img src={`/figma/02/${name}.svg`} className="block size-full max-w-none" />
        </span>
      ))}
    </div>
  );
}

const PURPLE = "#6a42de";
const LAVENDER = "#e6defd";

// 상황마다 곁에 두는 소품(오른쪽 위). 모두 도형이에요.
function Props({ scene }: { scene: LoadingScene }) {
  if (scene === "nest")
    // 섹터 알약 셋이 차례로 떠올라요(둥지가 열리며 섹터가 나오는 모습).
    return (
      <div className="absolute top-[6%] right-0 flex w-[38%] flex-col items-end gap-[6px]">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="kimu-anim block h-[16px] rounded-full"
            style={{
              width: `${[70, 92, 58][i]}%`,
              background: i === 1 ? PURPLE : LAVENDER,
              ...anim("kimu-rise", 2.4, i * 0.35),
            }}
          />
        ))}
      </div>
    );
  if (scene === "box")
    // 카드 두 장을 번갈아 넘겨요(보관함에서 지난 둥지를 꺼내는 모습).
    return (
      <div className="absolute top-[4%] right-[2%] h-[46%] w-[36%]">
        {[0, 1].map((i) => (
          <span
            key={i}
            className="kimu-anim absolute block rounded-[10px] border-[1.5px] bg-white shadow-[0_4px_12px_rgba(106,66,222,0.12)]"
            style={{
              inset: i === 0 ? "14% 0 0 14%" : "0 14% 14% 0",
              borderColor: i === 0 ? LAVENDER : PURPLE,
              ...anim("kimu-flip", 2.2, i * 1.1, "50% 100%"),
            }}
          >
            <span className="absolute top-[18%] left-[14%] block h-[10%] w-[60%] rounded-full" style={{ background: LAVENDER }} />
            <span className="absolute top-[40%] left-[14%] block h-[8%] w-[44%] rounded-full bg-[#eee]" />
            <span className="absolute top-[58%] left-[14%] block h-[8%] w-[52%] rounded-full bg-[#eee]" />
          </span>
        ))}
      </div>
    );
  if (scene === "source")
    // 종이 위에 글줄이 차례로 채워져요(원문을 펼치는 모습).
    return (
      <div className="absolute top-[2%] right-[2%] flex h-[50%] w-[34%] flex-col gap-[9%] rounded-[8px] border-[1.5px] border-[#e1dbf5] bg-white px-[12%] pt-[16%] shadow-[0_4px_12px_rgba(106,66,222,0.12)]">
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className="kimu-anim block h-[7%] min-h-[4px] origin-left rounded-full"
            style={{
              width: `${[100, 84, 100, 62][i]}%`,
              background: i === 0 ? PURPLE : "#d9d2f3",
              ...anim("kimu-grow", 2.6, i * 0.3),
            }}
          />
        ))}
      </div>
    );
  if (scene === "chat")
    // 말풍선이 차례로 떠요(채팅이 모이는 모습).
    return (
      <div className="absolute top-0 right-0 flex w-[42%] flex-col items-end gap-[6px]">
        {[0, 1].map((i) => (
          <span
            key={i}
            className="kimu-anim flex h-[22px] items-center justify-center gap-[3px] rounded-[11px] px-[10px]"
            style={{
              background: i === 0 ? LAVENDER : PURPLE,
              borderBottomRightRadius: i === 0 ? 11 : 3,
              borderBottomLeftRadius: i === 0 ? 3 : 11,
              alignSelf: i === 0 ? "flex-start" : "flex-end",
              ...anim("kimu-pop", 2.4, i * 0.6, i === 0 ? "0% 100%" : "100% 100%"),
            }}
          >
            {[0, 1, 2].map((j) => (
              <i
                key={j}
                className="kimu-anim block size-[4px] rounded-full"
                style={{ background: i === 0 ? PURPLE : "#fff", ...anim("kimu-dot", 1.2, j * 0.2) }}
              />
            ))}
          </span>
        ))}
      </div>
    );
  if (scene === "profile")
    // 프로필 카드(동그라미 + 글줄)가 떠요.
    return (
      <div
        className="kimu-anim absolute top-[4%] right-[2%] flex h-[34%] w-[38%] items-center gap-[8%] rounded-[10px] border-[1.5px] border-[#e1dbf5] bg-white px-[8%] shadow-[0_4px_12px_rgba(106,66,222,0.12)]"
        style={anim("kimu-pop", 2.6, 0, "100% 100%")}
      >
        <span className="block aspect-square w-[30%] shrink-0 rounded-full" style={{ background: LAVENDER }} />
        <span className="flex flex-1 flex-col gap-[6px]">
          <span className="block h-[5px] w-full rounded-full" style={{ background: PURPLE }} />
          <span className="block h-[5px] w-[70%] rounded-full bg-[#eee]" />
        </span>
      </div>
    );
  return null;
}

// size: 키무새 칸의 폭(px). full이면 화면 가운데에 놓고 남은 높이를 채워요.
export function KimusaeLoading({
  scene,
  size = 150,
  full = true,
  label,
}: {
  scene: LoadingScene;
  size?: number;
  full?: boolean;
  label?: ReactNode;
}) {
  const text = label ?? TEXT[scene];
  const hasProps = scene !== "plain";
  return (
    <div
      role="status"
      aria-live="polite"
      className={`kimu-appear flex flex-col items-center justify-center gap-[14px] tracking-[-0.02em] ${
        full ? "min-h-[60dvh] flex-1 px-[24px] py-[32px]" : "px-[16px] py-[16px]"
      }`}
    >
      <div
        aria-hidden
        className="relative"
        style={{ width: hasProps ? size * 1.55 : size, height: size }}
      >
        <div className="absolute bottom-0 left-0" style={{ width: size, height: size }}>
          <span className="absolute inset-x-[16%] bottom-[-2%] block h-[8%] rounded-[50%] bg-[#6a42de]/10" />
          <Bird />
        </div>
        <Props scene={scene} />
      </div>
      <p className="flex items-center text-[15px] leading-[20px] font-medium text-[#7d7898]">
        {text}
        <span aria-hidden className="ml-[2px] inline-flex w-[18px]">
          {[0, 1, 2].map((i) => (
            <i key={i} className="kimu-anim not-italic" style={anim("kimu-dot", 1.2, i * 0.2)}>
              .
            </i>
          ))}
        </span>
      </p>
    </div>
  );
}
