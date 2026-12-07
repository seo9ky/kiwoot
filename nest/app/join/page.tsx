import type { Metadata } from "next";
import { JoinFlow } from "@/components/join/JoinFlow";

export const metadata: Metadata = { title: "커뮤니티 가입 · 키웃키웃" };

// 커뮤니티 가입(12/7 석이 요청). 04의 둥지 스토리 · 둥지 목록을 처음 누르면 여기로 와요(JoinGate).
export default function JoinPage() {
  return <JoinFlow />;
}
