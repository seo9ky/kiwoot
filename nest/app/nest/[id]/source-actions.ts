"use server";

import { getNestSource, type NestSource } from "@/lib/nests";

// 게시물의 '원문 보기'를 눌렀을 때 그 자리에서 펼칠 원문을 읽어요(12/9 동동 요청, components/PostSource.tsx).
// DB의 원문 · 번역 글을 그대로 돌려줘요. 못 읽으면 null.
export async function loadNestSource(
  nestId: number,
): Promise<NestSource | null> {
  if (!Number.isSafeInteger(nestId) || nestId <= 0) return null;
  const res = await getNestSource(nestId);
  return res.ok ? res.data : null;
}
