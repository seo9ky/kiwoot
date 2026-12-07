// 닉네임 안내 문구(가안). 화면이 쓰는 글만 둬요.
// 판정(checkNickname)은 lib/keeper/rules.ts에 있고 서버만 불러요(탐지 낱말 사전이 브라우저로 나가지 않게).
export const NICKNAME_MAX = 12; // lib/keeper/rules.ts의 NICKNAME_MAX와 같게

export type NicknameCode =
  | "nickname_empty"
  | "nickname_too_long"
  | "nickname_chars"
  | "nickname_not_allowed";

export const NICKNAME_TEXT: Record<NicknameCode, string> = {
  nickname_empty: "닉네임을 적어 주세요.",
  nickname_too_long: `닉네임은 ${NICKNAME_MAX}자까지예요.`,
  nickname_chars: "닉네임에는 한글·영문·숫자·띄어쓰기·_ . -만 쓸 수 있어요.",
  nickname_not_allowed: "그 닉네임은 쓸 수 없어요. 다른 이름으로 바꿔 주세요.",
};
