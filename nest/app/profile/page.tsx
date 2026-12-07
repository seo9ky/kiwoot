import type { Metadata } from "next";
import { ProfileHome } from "@/components/profile/ProfileHome";

export const metadata: Metadata = { title: "프로필 · 키웃키웃" };

// 가입 7 프로필 홈(12/7 석이 요청). 04 머리 줄의 사람 아이콘에서 와요. 가입 전이면 가입 화면으로 가요.
export default function ProfilePage() {
  return <ProfileHome />;
}
