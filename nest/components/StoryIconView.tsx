import { Img } from "@/components/community/Img";
import { StoryRingSvg } from "@/components/MarkSeen";
import type { StoryRing } from "@/lib/stories";

// 스토리 원(68px): 테두리 + 56px 원 안 그림. 04 스토리 줄(NestStories의 StoryIcon)과 08 보관함 카드가 같이 써요.
// src는 그림 주소예요(04는 data 주소, 08은 /nest-thumb/<id>). 없으면 회색 원이에요.
export function StoryIconView({
  id,
  src,
  ring,
  nestId,
}: {
  id: number;
  src: string | null;
  ring: StoryRing;
  nestId?: number;
}) {
  return (
    <div className="relative size-[68px] shrink-0">
      <StoryRingSvg gradId={`kw-ring-${id}`} ring={ring} nestId={nestId} />
      {/* 피그마 '썸네일': 56px 원. 그림이 없으면 회색 원이에요. */}
      <div className="absolute left-[6px] top-[6px] size-[56px] overflow-clip rounded-[28px] bg-[#ebedf4]">
        {src && (
          <Img
            src={src}
            width={56}
            height={56}
            loading="lazy"
            decoding="async"
            className="pointer-events-none absolute inset-0 size-full max-w-none rounded-[28px] object-cover"
          />
        )}
      </div>
    </div>
  );
}
