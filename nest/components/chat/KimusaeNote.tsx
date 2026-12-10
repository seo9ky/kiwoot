/* eslint-disable @next/next/no-img-element */
import { KimusaeFace, type KimusaeMood } from "./KimusaeFace";

// 목록 안 키무새 안내 줄(피그마 06 '키무새 안내 · 얼리기/채팅 금지/채팅 정지', 07 닫힌 둥지 줄).
// 네이비·회색 한 가지 모양이고, 종류는 표정·아이콘·태그로 나눠요.
export type NoteKind = "freeze" | "slow" | "mute" | "stop";

const TAG: Record<
  NoteKind,
  { text: string; icon: string; mood: KimusaeMood; inset: string }
> = {
  freeze: {
    text: "얼리기",
    icon: "/figma/06/tag-freeze.svg",
    mood: "mung",
    inset: "inset-0",
  },
  // 슬로우 모드(과열 첫 단계, DB 변경 42번): 얼리기와 같은 그림 · 표정(새 그림은 만들지 않음)
  slow: {
    text: "슬로우 모드",
    icon: "/figma/06/tag-freeze.svg",
    mood: "mung",
    inset: "inset-0",
  },
  mute: {
    text: "채팅 금지",
    icon: "/figma/06/tag-mute.svg",
    mood: "danho",
    inset: "inset-[0_-3.57%_-3.57%_0]",
  },
  stop: {
    text: "채팅 정지",
    icon: "/figma/06/tag-stop.svg",
    mood: "simuruk",
    inset: "inset-[0_-2.14%_-2.14%_0]",
  },
};

export function KimusaeNote({ kind, text }: { kind: NoteKind; text: string }) {
  const tag = TAG[kind];
  return (
    <div className="flex min-h-[40px] items-center gap-[8px] bg-[#f3f4f8] pr-[10px] pl-[16px]">
      <KimusaeFace mood={tag.mood} size={30} />
      <span className="shrink-0 text-[14px] leading-[18px] font-bold text-[#222]">
        키무새
      </span>
      <span className="flex shrink-0 items-center gap-[3px] rounded-[8px] bg-[#e3e7f0] py-[3px] pr-[8px] pl-[6px]">
        <span className="relative size-[14px] shrink-0">
          <span className={`absolute ${tag.inset}`}>
            <img
              src={tag.icon}
              alt=""
              draggable={false}
              className="block size-full max-w-none"
            />
          </span>
        </span>
        <span className="text-[12px] leading-[14px] font-medium whitespace-nowrap text-[#001e5a]">
          {tag.text}
        </span>
      </span>
      <span className="min-w-0 flex-1 py-[10px] text-[14px] leading-[18px] font-medium text-[#001e5a]">
        {text}
      </span>
    </div>
  );
}

// 07 닫힌 둥지: 종목 카드 아래 한 줄(태그 없음, '졸림' 표정). 12/8부터 채팅 시트 없이 이것만 둬요.
// 안내가 길어 두 줄까지 감싸요.
export function ClosedNote({ text }: { text: string }) {
  return (
    <div className="flex min-h-[40px] items-center gap-[8px] bg-[#f3f4f8] pr-[10px] pl-[16px]">
      <KimusaeFace mood="jolim" size={30} />
      <span className="shrink-0 text-[14px] leading-[18px] font-bold text-[#222]">
        키무새
      </span>
      <span className="min-w-0 flex-1 py-[10px] break-keep text-[14px] leading-[18px] font-medium text-[#001e5a]">
        {text}
      </span>
    </div>
  );
}
