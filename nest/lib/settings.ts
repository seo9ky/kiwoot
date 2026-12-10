// 01 '설정' 창(12/8 석이 요청)의 글과 기록 이름. 화면은 components/intro/SettingsPanel.tsx.
// 지우는 것은 모두 이 브라우저(홈 화면 웹 앱이면 그 웹 앱)의 기록뿐이에요. DB는 건드리지 않아요.

/** 스크랩 · 참여 · 키무새 팔로우 기록(localStorage). 계정에 묶인 닉네임 · 그림은 빼요. */
export const MARK_KEYS = ["kiwoot-scrap", "kiwoot-scrap-at", "kiwoot-joined", "kiwoot-follow-kimusae"] as const;

/** '새 이용자로 시작'에서 더 지우는 것: 이 브라우저에 남은 닉네임 · 초안 · 내 그림 · 머리 줄 종의 알림 끔 표시(영웅문S# · 키웃키웃) · 영웅문S# 간편모드 표시. */
export const ACCOUNT_KEYS = [
  "kiwoot-nickname",
  "kiwoot-nickname-draft",
  "kiwoot-avatar",
  "kiwoot-host-bell-off",
  "kiwoot-nest-bell-off",
  "kiwoot-host-simple",
  "kiwoot-host-follows",
  "kiwoot-host-posts",
  "kiwoot-host-stars",
] as const;

/** 둥지마다 '내 채팅' 번호(components/ChatSheet.tsx). 새 이용자가 되면 남의 글이 되니 같이 지워요. */
export const MINE_PREFIX = "kiwoot-mine:";

const ENV_NAME: Record<string, string> = {
  production: "실서버",
  preview: "미리보기",
  development: "개발",
  local: "내 컴퓨터",
};

/** 배포 한 줄: '실서버 · 48d7d95 · 12/08 12:14 빌드'. 값이 없으면 그 칸만 빼요. */
export function deployLabel(env: string | undefined, sha: string | undefined, builtAt: string | undefined): string {
  const parts = [ENV_NAME[env || "local"] ?? env ?? "내 컴퓨터"];
  if (sha) parts.push(sha.slice(0, 7));
  const t = builtAt ? Date.parse(builtAt) : NaN;
  if (Number.isFinite(t)) parts.push(`${seoulStamp(t)} 빌드`);
  return parts.join(" · ");
}

/** 서울 시각 'MM/DD HH:mm' */
export function seoulStamp(ms: number): string {
  const d = new Date(ms + 9 * 3600 * 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCMonth() + 1)}/${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

/** 로그인 아이디는 앞 8자만 보여 줘요. */
export function shortId(id: string | null | undefined): string | null {
  return id ? id.slice(0, 8) : null;
}
