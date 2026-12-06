// 화면과 서버가 같이 쓰는 채팅 모양. 원문(body)은 여기에 없어요(화면에 나가지 않아요).

export type ChatState = "shown" | "partly_masked" | "hidden" | "blocked";

// 화면에 보이는 한 줄. 가린 채팅은 nickname·shownBody가 비고, 화면이 '가린 이용자'·'가린 채팅'으로 보여요.
export type ChatLine = {
  id: number;
  nickname: string | null;
  shownBody: string | null;
  state: ChatState;
  createdAt: string;
};

export type Sanction = {
  kind: "mute" | "stop";
  minutes: number | null;
  endsAt: string;
  reason: string;
};

// 보내기 결과. 걸린 이유는 보낸 본인에게만 돌아가요.
export type SendResult =
  | {
      ok: true;
      line: ChatLine;
      notice: string | null;
      sanction: Sanction | null;
    }
  | {
      ok: false;
      code:
        | "no_config"
        | "not_signed_in"
        | "empty"
        | "too_long"
        | "no_nest"
        | "closed"
        | "stopped"
        | "muted"
        | "frozen"
        | "too_fast"
        | "blocked"
        | "error";
      endsAt?: string;
    };

// 채널 'nest:<id>'로 오가는 알림
export const CHANNEL_EVENTS = {
  message: "message",
  hide: "hide",
  freeze: "freeze",
  restore: "restore", // 운영자가 되돌린 글
} as const;

export const CHAT_MAX_CHARS = 500;
