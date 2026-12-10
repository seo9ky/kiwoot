import type { SanctionKind } from "./chat-text";

// 화면과 서버가 같이 쓰는 채팅 모양. 원문(body)은 여기에 없어요(화면에 나가지 않아요).

export type ChatState = "shown" | "partly_masked" | "hidden" | "blocked";

// 화면에 보이는 한 줄. 가린 채팅은 nickname·shownBody가 비고, 화면이 '가린 이용자'·'가린 채팅'으로 보여요.
export type ChatLine = {
  id: number;
  nickname: string | null;
  shownBody: string | null;
  state: ChatState;
  createdAt: string;
  editedAt?: string | null; // 고친 글이면 마지막으로 고친 시각(화면에 '(수정됨)', DB 변경 23번)
  deleted?: boolean; // 지운 글(화면에 '삭제된 채팅입니다', 글 · 닉네임은 비어 와요)
};

export type Sanction = {
  kind: SanctionKind;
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
      warning?: boolean; // 첫 위반이라 경고만 했는지(노션 4절 1회)
      sanction: Sanction | null;
      nickname: string | null; // DB 프로필 이름(가린 채팅이어도 와요). 화면은 이 이름으로 잠가요.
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
        | "slow"
        | "muted_all"
        | "suspended"
        | "banned"
        | "too_fast"
        | "blocked"
        | "no_message"
        | "not_owner"
        | "deleted"
        | "not_editable"
        | "same"
        | "nickname_empty"
        | "nickname_too_long"
        | "nickname_chars"
        | "nickname_not_allowed"
        | "error";
      endsAt?: string;
      seconds?: number; // 슬로우 모드의 간격(초)
      sanction?: Sanction | null; // 전송 차단 글로 받은 조치
      warning?: boolean;
      nickname?: string; // 프로필을 정한 뒤에 막혔으면 그 이름
      messageId?: number; // 전송 차단 글 번호(보낸 본인 화면의 조치 카드가 써요)
    };

// 채널 'nest:<id>'로 오가는 알림
export const CHANNEL_EVENTS = {
  message: "message",
  hide: "hide",
  freeze: "freeze",
  slow: "slow", // 슬로우 모드(과열 첫 단계, DB check_auto_freeze가 보내요)
  restore: "restore", // 운영자가 되돌린 글
  feed: "feed", // 모이 수(give_feed가 DB에서 보내요)
  sanction: "sanction", // 누군가 채팅 금지·정지를 받음(누구인지는 보내지 않아요)
  closed: "closed", // 운영자가 둥지를 닫음
  edit: "edit", // 글쓴이가 고친 글(가린 뒤 글만, 서버가 보내요)
  remove: "delete", // 글쓴이가 지운 글 번호(delete_chat()이 DB에서 보내요)
} as const;

// 알림마다 오가는 값
export type FreezeEvent = {
  endsAt: string;
  minutes?: number; // 1·2·3분
  reasons?: string[]; // 자동: speed_3x · hidden_15pct · reports_5m(42번 전 same_text_20pct · reports_5), 운영자: '운영자'
  auto?: boolean;
};
export type SlowEvent = {
  endsAt: string;
  seconds: number;
  reasons?: string[];
  auto?: boolean;
};
export type FeedEvent = { id: number; feeds: number };
export type SanctionEvent = { kind: SanctionKind; minutes: number | null };
export type ClosedEvent = { closedAt: string };

export const CHAT_MAX_CHARS = 500;
