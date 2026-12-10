"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { myAvatar } from "@/lib/avatars";
import { joinState } from "@/lib/join";
import { faceSrc } from "@/lib/room";

// 04 키웃키웃 카드 머리 오른쪽의 두 버튼(12/8 석이가 고른 A안): 내 프로필 · 둥지 전체.
// 12/8 설문 시안에 맞춰 흰 알약 바탕과 가운데 세로선을 뺐어요(석이 요청).
// - 내 프로필: 가입할 때 고른 그림(동그라미). 가입 전이거나 그림을 모르면 피그마의 기본 프로필 그림이에요.
// - 둥지 전체: 08 둥지 목록. 햄버거(메뉴로 읽힘) 대신 네모 네 칸 아이콘(Claude가 그림)이에요.
// 누르는 곳은 버튼마다 36×40px이에요. 가입 전에 둥지 전체를 누르면 JoinGate가 가입 화면으로 보내요.
const DEFAULT_PROFILE = "/figma/04/profile-default-44.svg";
const noSubscribe = () => () => {};

export function CardActions() {
  // 서버에서는 기본 그림이고, 브라우저에서는 이 브라우저에 남긴 내 그림 → DB의 내 그림 순서로 바꿔요.
  // 12/10 석이 요청: 가입 전(새 이용자 · 초기화한 브라우저)에는 이 브라우저에 옛 그림이 남아 있어도 늘 기본 그림이에요.
  // 가입했는데 그림을 고르지 않았어도 기본 그림이에요.
  const saved = useSyncExternalStore(noSubscribe, myAvatar, () => null);
  const [db, setDb] = useState<{ joined: boolean; avatar: string | null } | null>(null);
  const avatar = db ? (db.joined ? db.avatar : null) : saved;

  useEffect(() => {
    let live = true;
    joinState().then((s) => {
      if (live && s) setDb({ joined: s.joined, avatar: s.avatar });
    });
    return () => {
      live = false;
    };
  }, []);

  return (
    <div className="absolute right-[6px] top-[9px] flex h-[40px] items-center gap-[4px] max-[405px]:right-0">
      <Link
        href="/profile"
        aria-label="내 프로필"
        className="flex h-[40px] w-[36px] items-center justify-center"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={avatar ? faceSrc(avatar) : DEFAULT_PROFILE}
          alt=""
          width={28}
          height={28}
          draggable={false}
          className="block size-[28px] rounded-full object-cover ring-1 ring-[#e6e1f6]"
        />
      </Link>
      <Link
        href="/nests"
        aria-label="둥지 전체 보기"
        className="flex h-[40px] w-[36px] items-center justify-center"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/figma/04/icon-grid.svg"
          alt=""
          width={20}
          height={20}
          draggable={false}
          className="block size-[20px]"
        />
      </Link>
    </div>
  );
}
