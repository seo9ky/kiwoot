// 둥지 지킴이 구분의 화면 이름만 따로 둬요(12/10).
// 화면(브라우저)이 이 이름을 쓸 때 rules.ts를 가져오면 탐지용 낱말 사전까지 브라우저로 실려 나가서, 이름만 여기 둬요.
// rules.ts의 CATEGORY_TEXT와 같아야 해요(시험 categories.test.mjs가 봐요). 구분을 더하면 두 곳을 같이 고쳐요.
import type { RuleCategory } from "./rules";

export const CATEGORY_NAMES: Record<RuleCategory, string> = {
  personal_info: "개인정보",
  solicit: "리딩·외부 유도",
  investment_advice: "투자 권유",
  incite: "매매 선동",
  rumor: "허위정보 의심",
  abuse: "욕설·혐오",
  flood: "도배",
};
