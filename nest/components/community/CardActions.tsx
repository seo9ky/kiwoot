"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { myAvatar } from "@/lib/avatars";
import { joinState } from "@/lib/join";
import { faceSrc } from "@/lib/room";

// 04 키웃키웃 카드 머리 오른쪽의 두 버튼(12/8 석이가 고른 A안): 흰 알약 하나에 내 프로필 | 둥지 전체.
// - 내 프로필: 가입할 때 고른 그림(동그라미). 가입 전이거나 그림을 모르면 피그마의 기본 프로필 그림이에요.
// - 둥지 전체: 08 둥지 목록. 햄버거(메뉴로 읽힘) 대신 네모 네 칸 아이콘(Claude가 그림)이에요.
// 누르는 곳은 버튼마다 34×40px이에요. 가입 전에 둥지 전체를 누르면 JoinGate가 가입 화면으로 보내요.
const DEFAULT_PROFILE = "/figma/04/profile-default-44.svg";
const noSubscribe = () => () => {};

export function CardActions() {
  // 서버에서는 기본 그림이고, 브라우저에서는 이 브라우저에 남긴 내 그림 → DB의 내 그림 순서로 바꿔요.
  const saved = useSyncExternalStore(noSubscribe, myAvatar, () => null);
  const [fromDb, setFromDb] = useState<string | null>(null);
  const avatar = fromDb ?? saved;

  useEffect(() => {
    let live = true;
    joinState().then((s) => {
      if (live && s?.avatar) setFromDb(s.avatar);
    });
    return () => {
      live = false;
    };
  }, []);

  return (
    <div className="absolute right-[8px] top-[9px] flex h-[40px] items-center rounded-[20px] border border-solid border-[#e6e1f6] bg-white px-[2px] max-[405px]:right-[2px]">
      <Link
        href="/profile"
        aria-label="내 프로필"
        className="flex h-[40px] w-[34px] items-center justify-center rounded-l-[20px]"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={avatar ? faceSrc(avatar) : DEFAULT_PROFILE}
          alt=""
          width={24}
          height={24}
          draggable={false}
          className="block size-[24px] rounded-full object-cover ring-1 ring-[#e6e1f6]"
        />
      </Link>
      <span aria-hidden className="block h-[16px] w-px bg-[#e6e1f6]" />
      <Link
        href="/nests"
        aria-label="둥지 전체 보기"
        className="flex h-[40px] w-[34px] items-center justify-center rounded-r-[20px]"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/figma/04/icon-grid.svg"
          alt=""
          width={22}
          height={22}
          draggable={false}
          className="block size-[22px]"
        />
      </Link>
    </div>
  );
}
