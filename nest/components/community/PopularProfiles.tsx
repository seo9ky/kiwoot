"use client";

import { useEffect, useState } from "react";
import { Avatar as FaceAvatar } from "@/components/chat/Avatar";
import { DEMO_PROFILES, DEMO_PROFILES_ALL } from "@/lib/demo-community";
import { getSupabaseBrowser } from "@/lib/supabase-browser";
import { FollowToggle } from "./HostControls";
import { hostFace } from "@/lib/room";
import { Img } from "./Img";

// 04 '주간 인기 프로필'(12/10 석이, 노션 '둥지지킴이 (관리감독) 기획 및 기술' 6절: 모이를 쓰는 곳은 배지와 주간 인기 프로필 등재).
// 최근 7일 모이가 많은 프로필을 DB 변경 43번 weekly_popular_profiles()로 읽어요. 모이 수는 SQL이 센 값 그대로예요.
// 모이는 모이 받기 · 출석 · 공감(하루 상한) · 투표로 모아요(가상 이용자도 같은 규칙으로 실제 줄을 넣어요).
// 43번 전이거나 못 읽으면 전처럼 피그마의 시연용 프로필(lib/demo-community.ts)이에요.

export type PopularProfile = { rank: number; nickname: string; moi: number; badge: boolean };

export function usePopularProfiles(limit: number): PopularProfile[] | null {
  const [rows, setRows] = useState<PopularProfile[] | null>(null);
  useEffect(() => {
    const db = getSupabaseBrowser();
    if (!db) return;
    let alive = true;
    (async () => {
      const { data, error } = await db.rpc("weekly_popular_profiles", { p_limit: limit });
      if (!alive || error || !Array.isArray(data) || data.length === 0) return;
      setRows(
        (data as { rank: number; nickname: string; moi: number; badge: boolean }[])
          .filter((r) => typeof r.nickname === "string" && typeof r.moi === "number")
          .map((r) => ({ rank: Number(r.rank), nickname: r.nickname, moi: r.moi, badge: r.badge === true })),
      );
    })();
    return () => {
      alive = false;
    };
  }, [limit]);
  return rows;
}

function MoiLine({ moi, badge }: { moi: number; badge: boolean }) {
  return (
    <span className="flex items-center gap-[4px] text-[13px] leading-[1.2] tracking-[-0.26px] text-[#8986a1]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/figma/06/icon-moi.svg" alt="" draggable={false} className={`size-[14px] ${badge ? "" : "opacity-60"}`} />
      이번 주 모이 {moi.toLocaleString("ko-KR")}
    </span>
  );
}

// 04 카드: 앞 세 사람(옆으로 밀어 봄)
export function WeeklyProfilesRow() {
  const rows = usePopularProfiles(3);
  if (!rows) {
    return (
      <>
        {DEMO_PROFILES.map((p) => (
          <div key={p.name} className="flex w-[150px] shrink-0 flex-col items-center gap-[12px]">
            <div className="flex size-[92px] shrink-0 items-center justify-center rounded-[46px] border border-solid border-[#222] bg-white">
              {p.profile === "sample" ? (
                <Img src="/figma/04/profile-sample-82.png" width={82} height={82} className="block size-[82px] shrink-0" />
              ) : (
                <Img src={hostFace(p.name)} width={82} height={82} className="block size-[82px] shrink-0 rounded-full object-cover" />
              )}
            </div>
            <span className="whitespace-nowrap text-[18px] font-bold leading-[1.2] tracking-[-0.36px] text-[#222]">{p.name}</span>
            <FollowToggle name={p.name} />
          </div>
        ))}
      </>
    );
  }
  return (
    <>
      {rows.map((p) => (
        <div key={p.nickname} className="flex w-[150px] shrink-0 flex-col items-center gap-[10px]">
          <div className="flex size-[92px] shrink-0 items-center justify-center overflow-hidden rounded-[46px] border border-solid border-[#222] bg-white">
            <FaceAvatar nickname={p.nickname} className="block size-[82px] shrink-0 rounded-full object-cover" />
          </div>
          <span className="max-w-full truncate whitespace-nowrap text-[18px] font-bold leading-[1.2] tracking-[-0.36px] text-[#222]">
            {p.nickname}
          </span>
          <MoiLine moi={p.moi} badge={p.badge} />
          <FollowToggle name={p.nickname} />
        </div>
      ))}
    </>
  );
}

// 화살표를 누르면 열리는 목록(10명)
export function WeeklyProfilesList({
  Fallback,
}: {
  Fallback: (props: { kind: "default" | "sample"; size: number; name: string }) => React.ReactNode;
}) {
  const rows = usePopularProfiles(10);
  if (!rows) {
    return (
      <ul className="flex flex-col px-[24px] pt-[6px] pb-[24px]">
        {DEMO_PROFILES_ALL.map((p) => (
          <li key={p.name} className="flex h-[80px] items-center gap-[16px]">
            <span className="flex size-[52px] shrink-0 items-center justify-center rounded-full border border-solid border-[#dcdce2] bg-white">
              <Fallback kind={p.profile} size={44} name={p.name} />
            </span>
            <span className="min-w-0 flex-1 truncate text-[18px] font-medium leading-[1.2] tracking-[-0.36px] text-[#222]">{p.name}</span>
            <FollowToggle name={p.name} />
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className="flex flex-col px-[24px] pt-[6px] pb-[24px]">
      {rows.map((p) => (
        <li key={p.nickname} className="flex h-[80px] items-center gap-[14px]">
          <span className="w-[22px] shrink-0 text-center text-[16px] font-bold text-[#5b2bdf]">{p.rank}</span>
          <span className="flex size-[52px] shrink-0 items-center justify-center overflow-hidden rounded-full border border-solid border-[#dcdce2] bg-white">
            <FaceAvatar nickname={p.nickname} className="block size-[44px] rounded-full object-cover" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-[4px]">
            <span className="truncate text-[18px] font-medium leading-[1.2] tracking-[-0.36px] text-[#222]">{p.nickname}</span>
            <MoiLine moi={p.moi} badge={p.badge} />
          </span>
          <FollowToggle name={p.nickname} />
        </li>
      ))}
    </ul>
  );
}
