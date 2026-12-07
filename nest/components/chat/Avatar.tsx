"use client";

import { useChosenAvatar } from "@/lib/avatars";
import { avatarFor } from "@/lib/room";

// 채팅 줄 · 입력창의 새 얼굴. 가입할 때 고른 그림이 있으면 그것, 없으면 닉네임으로 골라요.
export function Avatar({
  nickname,
  className,
}: {
  nickname: string;
  className?: string;
}) {
  const chosen = useChosenAvatar(nickname);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={avatarFor(nickname, chosen)} alt="" draggable={false} className={className} />
  );
}
