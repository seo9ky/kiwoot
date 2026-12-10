// 둥지 지킴이 0단계(표기 변형 풀기)와 1단계(규칙).
// 기준(12/10 석이가 정함): 노션 '둥지지킴이 (관리감독) 기획 및 기술' 3절(거르는 기준) · 4절(레드라인).
//   3-1 욕설은 누구를 향했는지로 갈라요: 이용자 · 집단을 향한 욕설은 가리고 벌점, 공인을 향한 욕설은 낱말만 ●●●(벌점 없음),
//       혼잣말 비속어와 공인 비판 · 풍자는 통과. 선거 기간(설정값)에는 공인을 향한 욕설이 든 글도 가려요.
//   3-2 링크는 채팅에서 보낼 수 없어요.
//   4 레드라인(폭력 위협 · 악의적 개인정보 유출 · 투자 사기 · 불법 콘텐츠)은 redline 표시를 달아 DB가 바로 임시 정지해요.
//   12/10 밤(한별, 노션 관리 감독 표): 투자 권유 · 리딩 · 외부 유도 · 개인정보 · 사칭은 출시부터 차단 + 레드라인이에요.
//   실제 정지는 DB 설정값 keeper.redline_rules에 적힌 규칙 이름으로 걸려요(supabase/migrations 46번이 이름을 더해요).
// 그 전 기준: 노션 '키무새 관리·감독 기능 고도화' 3절(다루는 것)·4절(4단계 판정)·5절(조치), 개발 페이지 8절·17절.
// 이 파일은 순수 함수만 둬요(서버·시험 어디서나 돌아요). 채팅 원문을 밖으로 보내지 않아요.
//
// 가안이에요. 낱말 목록과 벌점은 둥지 지킴이(팀원1)·석이가 고쳐요.
// - 벌점: 가벼움 1 · 보통 3 · 무거움 5 (12/5 가안). 0은 벌점 없이 가리고 사람이 봐요.
// - 처리: 일부 가림(partly_masked) · 가린 채팅(hidden) · 전송 차단(blocked)
// - 오를지 내릴지에 대한 의견은 어느 쪽이든 위반이 아니에요. 방향이 아니라 행위(권유·선동·유도)를 봐요.
// - 이 파일의 낱말 사전은 탐지용이라 화면에 나오지 않아요(wording-ok 표시가 붙은 줄).

import type { ChatState } from "../chat-types";
import type { NicknameCode } from "../nickname-text";

// 다루는 것(고도화 페이지 3절 ①~⑤를 이용자가 알아보기 쉬운 이름으로 나눔)
export type RuleCategory =
  | "personal_info" // ① 개인정보
  | "solicit" // ② 리딩·외부 유도·불법 영업·사칭
  | "investment_advice" // ③ 투자권유(수익 장담·단정적 매매 권유)
  | "incite" // ③ 매매 선동
  | "rumor" // ③ 허위정보 의심(내부 정보 주장)
  | "abuse" // ④ 욕설·혐오
  | "flood"; // ⑤ 도배

export const CATEGORY_TEXT: Record<RuleCategory, string> = {
  personal_info: "개인정보",
  solicit: "리딩·외부 유도",
  investment_advice: "투자 권유",
  incite: "매매 선동",
  rumor: "허위정보 의심",
  abuse: "욕설·혐오",
  flood: "도배",
};

export type RuleHit = {
  rule: string;
  category: RuleCategory;
  state: Exclude<ChatState, "shown">;
  points: 0 | 1 | 3 | 5;
  reason: string;
  /** 노션 4절 레드라인: 위반 횟수와 상관없이 바로 임시 정지하고 운영자가 봐요(가안 목록) */
  redline?: boolean;
};

export type RuleOptions = {
  /** 선거 기간(노션 3-1): 공인을 향한 욕설이 든 글도 가려요. 운영자 설정값으로 켜고 꺼요 */
  election?: boolean;
  /**
   * 같은 사람이 이 둥지에서 최근 1분(`REPEAT_WINDOW_MS`) 안에 같은 글을 보낸 횟수(이번 글 빼고).
   * 부르는 쪽이 세어 넘겨요(채팅 보내기는 `chat_page()`, 가상 이용자 엔진은 한 바퀴 안의 기록).
   * `REPEAT_LIMIT`번 넘게 같은 글이면 도배로 가려요(12/10 석이 요청, 가안).
   */
  repeats?: number;
};

/** 같은 글 되풀이를 세는 시간(가안) */
export const REPEAT_WINDOW_MS = 60_000;
/** 이만큼 앞서 같은 글을 보냈으면 이번 글은 도배예요(세 번째부터, 가안) */
export const REPEAT_LIMIT = 2;

export type RuleResult = {
  state: ChatState;
  shownBody: string | null; // 가린 뒤 보이는 글
  hits: RuleHit[];
  points: number; // 이번 글의 벌점(가장 무거운 것 하나). 0보다 크면 위반 한 번으로 세요
  reason: string | null;
  redline: boolean; // 레드라인에 걸렸는지
};

const STATE_ORDER: Record<ChatState, number> = {
  shown: 0,
  partly_masked: 1,
  hidden: 2,
  blocked: 3,
};
// 가린 곳 표시: 노션 3-1대로 ●●●(12/10 석이가 정함. 잠깐 *였던 것을 되돌림). 길이가 드러나지 않게 늘 세 개예요.
const MASK = "●●●";

// ── 0단계: 표기 변형 풀기 ──────────────────────────────────────

const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const JUNG = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";
const JONG = [
  "",
  "ㄱ",
  "ㄲ",
  "ㄳ",
  "ㄴ",
  "ㄵ",
  "ㄶ",
  "ㄷ",
  "ㄹ",
  "ㄺ",
  "ㄻ",
  "ㄼ",
  "ㄽ",
  "ㄾ",
  "ㄿ",
  "ㅀ",
  "ㅁ",
  "ㅂ",
  "ㅄ",
  "ㅅ",
  "ㅆ",
  "ㅇ",
  "ㅈ",
  "ㅊ",
  "ㅋ",
  "ㅌ",
  "ㅍ",
  "ㅎ",
];
const SYLLABLE_BASE = 0xac00;

// NFKC는 낱자(ㅋ, ㅅ 같은 호환 자모)를 첫소리·가운뎃소리·끝소리 자모로 바꿔요. 다시 낱자로 돌려요.
// 'ㅄ' · 'ㅀ'만은 옛 첫소리 자리(U+1121 · U+111A)로 가서 따로 돌려요(12/10 밤: 'ㅄ'이 어디서도 안 잡혔어요).
const CONJOINING_JAMO = new RegExp(
  "[\\u1100-\\u1112\\u111A\\u1121\\u1161-\\u1175\\u11A8-\\u11C2]",
  "g",
);
function toCompatJamo(text: string): string {
  return text.replace(CONJOINING_JAMO, (c) => {
    const code = c.charCodeAt(0);
    if (code === 0x1121) return "ㅄ";
    if (code === 0x111a) return "ㅀ";
    if (code <= 0x1112) return CHO[code - 0x1100];
    if (code <= 0x1175) return JUNG[code - 0x1161];
    return JONG[code - 0x11a8 + 1];
  });
}

// 보이지 않는 문자(폭 없는 공백, 줄 바꿈 방지 문자, 소프트 하이픈). 문자열로 적어 둬요(편집기가 바꾸지 않게).
const INVISIBLE = new RegExp("[\\u200B-\\u200D\\u2060\\uFEFF\\u00AD]", "g");

// 전각·호환 문자 정리(NFKC), 보이지 않는 문자 빼기. 원문은 따로 그대로 남아요.
export function normalize(text: string): string {
  return toCompatJamo(text.normalize("NFKC").replace(INVISIBLE, ""));
}

// 자모 분리(예: 'ㅇㅗㅍㅡㄴ')를 한 글자로 다시 묶어요. 받침만 떨어진 경우('오프ㄴ')도 붙여요.
export function composeJamo(text: string): string {
  const chars = Array.from(text);
  const out: string[] = [];
  const isVowel = (c: string | undefined) => !!c && JUNG.includes(c);
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    const cho = CHO.indexOf(c);
    if (cho >= 0 && isVowel(chars[i + 1])) {
      const jung = JUNG.indexOf(chars[i + 1]);
      let jong = 0;
      const next = chars[i + 2];
      const jongIndex = next ? JONG.indexOf(next) : -1;
      if (jongIndex > 0 && !isVowel(chars[i + 3])) {
        jong = jongIndex;
      }
      out.push(
        String.fromCharCode(SYLLABLE_BASE + (cho * 21 + jung) * 28 + jong),
      );
      i += jong > 0 ? 2 : 1;
      continue;
    }
    // 받침 없는 글자 뒤에 떨어진 받침
    const last = out[out.length - 1];
    const after = chars[i + 1];
    const afterIsJamo =
      !!after && (CHO.includes(after) || JUNG.includes(after));
    if (JONG.indexOf(c) > 0 && !afterIsJamo && last && last.length === 1) {
      const lastCode = last.charCodeAt(0) - SYLLABLE_BASE;
      if (lastCode >= 0 && lastCode < 11172 && lastCode % 28 === 0) {
        out[out.length - 1] = String.fromCharCode(
          SYLLABLE_BASE + lastCode + JONG.indexOf(c),
        );
        continue;
      }
    }
    out.push(c);
  }
  return out.join("");
}

// 비교용: 소문자, 띄어쓰기·기호 빼기, 자모 묶기(예: '오 픈 채 팅' → '오픈채팅')
export function compact(text: string): string {
  return composeJamo(text.toLowerCase().replace(/[\s\p{P}\p{S}_]/gu, ""));
}

// 한글로 쓴 숫자를 숫자로(전화번호 우회 표기 찾기용)
const KOREAN_DIGITS: Record<string, string> = {
  공: "0",
  영: "0",
  일: "1",
  이: "2",
  삼: "3",
  사: "4",
  오: "5",
  육: "6",
  륙: "6",
  칠: "7",
  팔: "8",
  구: "9",
};
function koreanDigitsPhone(flat: string): boolean {
  const run = /[공영일이삼사오육륙칠팔구0-9]{10,11}/g;
  for (const m of flat.matchAll(run)) {
    const korean = Array.from(m[0]).filter((c) => c in KOREAN_DIGITS).length;
    if (korean < 3) continue;
    const digits = Array.from(m[0])
      .map((c) => KOREAN_DIGITS[c] ?? c)
      .join("");
    if (/^01[016-9]\d{7,8}$/.test(digits)) return true;
  }
  return false;
}

// ── 1단계: 규칙 ───────────────────────────────────────────────

type MaskRule = {
  rule: string;
  category: RuleCategory;
  pattern: RegExp; // g 플래그
  valid?: (match: string) => boolean; // 검증식(카드번호 등)
  state: RuleHit["state"];
  points: RuleHit["points"];
  reason: string;
  redline?: boolean;
};

function luhn(match: string): boolean {
  const digits = match.replace(/\D/g, "");
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

// 계좌번호 모양(숫자-숫자-숫자)과 계좌라고 알려 주는 말
const ACCOUNT_SHAPE = "\\b\\d{2,6}-\\d{2,6}-\\d{2,7}(?:-\\d{1,3})?\\b";
const ACCOUNT_WORDS = "(?:계좌|입금|송금|이체|은행|뱅크|농협|신협|새마을금고|예금주)";

function accountLike(match: string): boolean {
  const digits = match.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 16;
}

// ① 개인정보 규칙. 위에서부터 차례로 봐요. 걸린 곳은 ●●●로 바꾸지만, 12/10 밤부터 모두 전송 차단 + 레드라인이라
// 바꾼 글은 보이지 않아요(노션 관리 감독 표: 투자 권유 · 리딩 · 외부 유도 · 개인정보 · 사칭은 출시부터 차단).
const MASK_RULES: MaskRule[] = [
  {
    rule: "personal_id_number",
    category: "personal_info",
    pattern:
      /\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\s*[-.]?\s*[1-8]\d{6}/g,
    state: "blocked",
    points: 5,
    reason: "주민등록번호 형식",
    redline: true, // 악의적 개인정보 유출
  },
  {
    rule: "card_number",
    category: "personal_info",
    pattern: /\b(?:\d[ -]?){12,18}\d\b/g,
    valid: luhn,
    state: "blocked",
    points: 5,
    redline: true, // 12/10 밤 한별: 노션 표대로 개인정보는 차단 + 레드라인(전에는 그 부분만 가리고 벌점 1)
    reason: "카드번호 형식",
  },
  {
    rule: "phone_number",
    category: "personal_info",
    pattern:
      /(?:\+?82[\s.-]?)?0(?:1[016-9]|2|[3-6][1-5])\s*[-.)]?\s*\d{3,4}\s*[-.]?\s*\d{4}/g,
    state: "blocked",
    points: 5,
    redline: true, // 12/10 밤 한별: 노션 표대로 개인정보는 차단 + 레드라인(전에는 그 부분만 가리고 벌점 1)
    reason: "전화번호 형식",
  },
  {
    rule: "email",
    category: "personal_info",
    pattern: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g,
    state: "blocked",
    points: 5,
    redline: true, // 12/10 밤 한별: 노션 표대로 개인정보는 차단 + 레드라인(전에는 그 부분만 가리고 벌점 1)
    reason: "이메일 주소",
  },
  {
    // 앞이나 뒤 가까이에 계좌 · 입금 · 은행 같은 말이 있을 때만 계좌번호로 봐요(차단 + 레드라인).
    rule: "account_number",
    category: "personal_info",
    pattern: new RegExp(
      `(?<=${ACCOUNT_WORDS}\\D{0,10})${ACCOUNT_SHAPE}|${ACCOUNT_SHAPE}(?=\\D{0,10}${ACCOUNT_WORDS})`,
      "g",
    ),
    valid: accountLike,
    state: "blocked",
    points: 5,
    redline: true, // 12/10 밤 한별: 노션 표대로 개인정보는 차단 + 레드라인(전에는 그 부분만 가리고 벌점 1)
    reason: "계좌번호 형식",
  },
  {
    // 숫자 모양만 계좌번호 같은 글('10-2024-123456 사건번호')은 막기만 해요(벌점 · 레드라인 없음, 12/10 밤 한별).
    // 정상 글이 바로 임시 이용 정지되지 않게 하려는 것이에요.
    rule: "account_like",
    category: "personal_info",
    pattern: new RegExp(ACCOUNT_SHAPE, "g"),
    valid: accountLike,
    state: "blocked",
    points: 0,
    reason: "계좌번호 같은 숫자",
  },
  {
    rule: "account_number",
    category: "personal_info",
    pattern: /(?<=(?:계좌|입금|송금)\D{0,6})\d{10,14}/g,
    state: "blocked",
    points: 5,
    redline: true, // 12/10 밤 한별: 노션 표대로 개인정보는 차단 + 레드라인(전에는 그 부분만 가리고 벌점 1)
    reason: "계좌번호 형식",
  },
];

// 욕설 낱말: 글자 사이에 기호를 넣어도 잡아요(띄어쓰기는 넘지 않아요: '3시 발표' 같은 글을 잘못 가리지 않게).
// 그 낱말만 가려요(④ 가벼움 1). 낱말 목록은 탐지용이에요(화면에 나오지 않아요).
// 항목은 정규식 조각이에요. 글자 사이에 기호 허용을 끼워 넣어요.
// 12/10 비슷한 표기를 넓혔어요(현수 요청, 가안): 자리마다 바뀔 수 있는 글자를 [ ]로 묶어요.
// 정상 낱말과 겹치는 표기('시바'견, '졸라', 숫자 '십팔')는 넣지 않아요.
// 12/10 우회 표기를 넓혔어요(가안): 글자 사이 숫자('시1발'), 늘여 쓰기('씨이발'), 영문 섞기('시bal'),
// 빠져 있던 낱말('씹', '이 새끼', '등신', '찐따' 등). 띄어 쓴 꼴과 영문 자판 꼴은 아래 따로 봐요.
// 12/10 저녁 더 넓혔어요(가안): 초성('ㅁㅊ' · 'ㅅㄲ'), 비슷한 글자('ㅆ발' · '싀발' · '시벌' · '십알' · '개쉑' · '미췬'),
// 숫자 8('씨8'), 영문 욕설과 로마자('fuck' · 'sibal' · 'c8', 아래 ENGLISH_PATTERN).
// 정상 글과 겹치는 꼴('시8'분 · '개새'롭다 · '새끼' 고양이 · '미친' 듯이)은 넣지 않아요.
// 잘못 가리던 것도 고쳤어요: '이 새기능' · '요새기분'(새 + 기…), 종목 이름 '엘앤씨바이오'(씨바 + 이오).
const SI = "(?:[시씨쉬쒸씌싀]|ㅆ)(?:이|ㅣ)*"; // '씨이발' · '시ㅣ발'처럼 늘여 쓴 꼴
const PROFANITY: string[][] = [
  [SI, "발(?!점|역|전|표|라|굽|가락|목|등|톱)"],
  ["[씨쉬쒸씌](?:이|ㅣ)*", "바(?!다|람|구니|지|코드|이오)"], // '엘앤씨바이오'(종목 이름)는 빼요
  [SI, "[팔빨](?!자|찌|목|짱|꿈치|레|다|아|았|면|고|려|리|기|지)"],
  ["시", "바(?=$|[\\s!?.~ㅋ])"], // '시바견'은 빼요
  [SI, "(?:bal|bar|val)"],
  ["씨", "[부브]", "[랄럴]"],
  ["씹", "[새쌔색창할년놈탱팔빨]"], // '껌 씹다' 같은 정상 글은 빼요
  ["ㅅ", "ㅂ"],
  ["ㅆ", "ㅂ"],
  ["ㅆ", "ㅃ"],
  ["[병븅빙]", "[신싄쉰](?!청|호|용|규|고|문|분|입|중|경|뢰|념|생|선|발|도|상|나|라)"],
  ["[븅병빙]", "딱"],
  ["ㅂ", "ㅅ"],
  ["ㅄ"],
  ["[지즤]", "[랄럴](?!탄)"],
  ["ㅈ", "ㄹ"],
  ["존", "[나니내](?!이트|라|무|비|리|면|가|요|와)"],
  ["ㅈ", "ㄴ"],
  ["[좆좃](?!다|은|아|아요|아해|고|던|지|으|기)"],
  ["ㅈ", "[같까]"],
  ["개", "[새샛쌔쌧쎄쏏섀색쌕섹]", "[끼기키꺄갸캬히퀴]"],
  ["개", "[세셋]", "[끼키꺄캬히퀴]"], // '개세기'(세는 일)는 정상 글이라 '기 · 갸'는 빼요
  ["개", "소", "리"],
  ["개", "같", "[은네다아]"], // '개같이 일했다'(몹시)는 빼요
  // '고양이 새끼'는 빼요. '이 새기능' · '그 새기술' · '요새기분'처럼 '새 + 기…' 낱말도 빼요
  [
    "(?<![가-힣])(?:이|저|그|요|조|니|네|느그|미친|썩을|망할)",
    "\\s?",
    "[새쌔]",
    "(?:[끼퀴]|기(?!능|술|록|준|분|업|사|간|관|념|획|운|금|법|본|종|회|계|대|억|구|후|존|여|부|자|지))",
  ],
  ["[새쌔]", "[끼퀴]", "(?:야|들아)(?=$|[\\s!?.~ㅋ])"],
  ["미", "[친췬칀]", "(?:놈|년|새|것)"],
  ["또", "라", "이"],
  ["엠", "창"],
  ["느", "금"],
  ["(?<![가-힣])(?:니|느그|너희?|네)", "\\s?", "[애에]", "[미비]"],
  ["등", "신(?!불|상|대)"],
  ["찐", "따"],
  ["머", "저", "리"],
  ["썅"],
  ["[쌍썅]", "(?:놈|년)"],
  ["엿", "\\s?", "(?:이나\\s?)?", "먹", "어(?:라)?(?=$|[\\s!.~])"],
  ["ㅁ", "ㅊ"],
  ["ㅅ", "ㄲ"],
  ["(?<![0-9])(?:[씨쒸]|ㅆ)8(?![0-9])"], // '시8'은 '3시8분'과 겹쳐 빼요
  ["(?<![A-Za-z])[cC]", "[발빨](?!점|역|전|표|라|굽|가락|목|등|톱)"], // 'c발'('PC발표'는 정상)
  ["(?<![가-힣])[시씨쒸]", "[벌뻘](?!레|금|칙|써|집|초|판|어|었|면|고|자|기|이|여|는|지|린|릴|러|려)"],
  ["(?<![가-힣])[십씹]", "알(?!약|바|림|아|고|려|게|았|면|지|을|라|이|은|의|로|만)"],
  ["개", "[쉑쒝]"],
];
// 글자 사이에 끼운 기호 · 숫자(띄어쓰기는 넘지 않아요: '3시 발표' 같은 글을 잘못 가리지 않게)
const SEP = "[\\p{P}\\p{S}_0-9]*";
const PROFANITY_SRC = PROFANITY.map((parts) => parts.join(SEP)).join("|");
const PROFANITY_PATTERN = new RegExp(PROFANITY_SRC, "gu");

// 띄어 쓴 꼴('ㅅ ㅂ', '씨 발', '병 신'): 앞뒤가 한글 낱말에 붙지 않을 때만 봐요('3시 발표' · '수박씨 발라'는 정상).
const SPACED_PROFANITY: string[][] = [
  [SI, "[발빨팔]"],
  ["[씨쉬]", "바"],
  ["[ㅅㅆ]", "[ㅂㅃ]"],
  ["ㅂ", "ㅅ"],
  ["ㅈ", "[ㄴㄹ]"],
  ["[병븅빙]", "[신싄]"],
  ["존", "[나니]"],
  ["지", "랄"],
  ["개", "[새샛쌔]", "[끼기키꺄]"],
  ["미", "친", "(?:놈|년|새끼)"],
  ["ㅁ", "ㅊ"],
  ["ㅅ", "ㄲ"],
];
const SPACED_SEP = "[\\s\\p{P}\\p{S}_0-9]+";
const SPACED_PATTERN = new RegExp(
  `(?<![가-힣ㄱ-ㅎㅏ-ㅣ])(?:${SPACED_PROFANITY.map((p) => p.join(SPACED_SEP)).join("|")})(?:아|야|들|놈|년)?(?![가-힣ㄱ-ㅎㅏ-ㅣ])`,
  "gu",
);

// 성적 모욕 낱말(12/10 밤 한별, 노션 관리 감독 표 '공인을 향한 성적 모욕 → 가리고 벌점', 가안).
// 공인 · 이용자 · 집단을 향하면 가리고 벌점 3, 혼잣말이면 통과(욕설과 같은 대상 가르기).
// 평범한 말과 글자가 같은 낱말은 붙은 꼴만 잡아요: '보지 마세요' · '자지 않았어' · '걸레질' · '성장성 기대'는 정상.
// 강간 · 성폭행 · 성추행은 뉴스를 말하는 정상 글('의원 성추행 의혹 보도')과 겹쳐 넣지 않고, '따먹'은 '수익 따먹기'와 겹쳐 빼요.
const SEXUAL_WORDS: string[][] = [
  ["창", "[녀년]"],
  ["(?<!미들)[섹쎅]", "스"], // 종목 이름 '미들섹스 워터'는 빼요
  ["(?<![가-힣])성", "기(?!능|대|업|사|간|술|록|준|자|회|관|도|계|획|운|상|여|부|념|억|본|금)"],
  ["(?<![가-힣])야", "동(?!건|동|리|면|초|역|로|길|점)"], // 땅 · 회사 이름('야동동' 등)은 빼요
  ["젖", "탱", "이"],
  ["꼴", "리"],
  ["보", "지", "(?:년|털|냄새|구멍|같)"],
  ["보", "짓"],
  ["자", "지", "(?:새끼|털|냄새|같)"],
  ["걸", "레", "(?:년|\\s?같)"],
];
const SEXUAL_PATTERN = new RegExp(SEXUAL_WORDS.map((parts) => parts.join(SEP)).join("|"), "u");

// 가운뎃손가락 표시('ㅗ' 하나, '凸')
const FINGER_PATTERN = /(?<![가-힣ㄱ-ㅎㅏ-ㅣ])(?:ㅗ+|凸+)(?![가-힣ㄱ-ㅎㅏ-ㅣ])/gu;

// 영문 욕설과 로마자로 쓴 욕설(12/10 저녁, 가안). 대소문자를 가리지 않고, 글자 사이 기호('f*ck')도 잡아요.
// 앞뒤가 영문 글자에 붙지 않을 때만 봐요('shift' · 'this ball' 같은 영어 낱말은 정상).
const ESEP = "[\\p{P}\\p{S}_]*";
const ENGLISH_PATTERN = new RegExp(
  "(?<![A-Za-z])(?:" +
    [
      `f${ESEP}(?:u|\\*|x{1,2})${ESEP}c?${ESEP}k(?:ing|er|ed)?`, // fuck · f*ck · fxxk
      `s${ESEP}h${ESEP}[i1!*]${ESEP}t`, // shit
      `b${ESEP}[i1!*]${ESEP}t?${ESEP}c${ESEP}h(?:es)?`, // bitch
      "s{1,2}h?i[\\s_.-]?[bv]a[lr]", // sibal · ssibal · shibal · si bal
      "c8(?![0-9])", // c8
    ].join("|") +
    ")(?![A-Za-z])",
  "giu",
);

// 영문 자판으로 친 한글(한/영 키를 바꾸지 않은 꼴, 예: 'tlqkf'). 두벌식 자판 자리 그대로 바꿔요.
const QWERTY: Record<string, string> = {
  q: "ㅂ", w: "ㅈ", e: "ㄷ", r: "ㄱ", t: "ㅅ", y: "ㅛ", u: "ㅕ", i: "ㅑ", o: "ㅐ", p: "ㅔ",
  a: "ㅁ", s: "ㄴ", d: "ㅇ", f: "ㄹ", g: "ㅎ", h: "ㅗ", j: "ㅓ", k: "ㅏ", l: "ㅣ",
  z: "ㅋ", x: "ㅌ", c: "ㅊ", v: "ㅍ", b: "ㅠ", n: "ㅜ", m: "ㅡ",
  Q: "ㅃ", W: "ㅉ", E: "ㄸ", R: "ㄲ", T: "ㅆ", O: "ㅒ", P: "ㅖ",
};
/** 영문 낱말을 두벌식 한글로. 모두 온전한 글자로 묶일 때만 돌려줘요('news' 같은 영어 낱말은 낱자가 남아 빠져요). */
export function fromQwerty(word: string): string | null {
  const jamo = Array.from(word)
    .map((c) => QWERTY[c] ?? QWERTY[c.toLowerCase()])
    .join("");
  if (jamo.length !== word.length) return null;
  const out = composeJamo(jamo);
  return /^[가-힣]+$/u.test(out) ? out : null;
}

/** 욕설이 든 곳(글자 위치). 띄어 쓴 꼴 · 영문 자판 꼴까지 봐요. */
function profanitySpans(text: string): [number, number][] {
  const spans: [number, number][] = [];
  for (const re of [PROFANITY_PATTERN, SPACED_PATTERN, FINGER_PATTERN, ENGLISH_PATTERN]) {
    re.lastIndex = 0;
    for (const m of text.matchAll(re)) spans.push([m.index, m.index + m[0].length]);
  }
  for (const m of text.matchAll(/[A-Za-z]{3,}/g)) {
    const ko = fromQwerty(m[0]);
    if (ko && new RegExp(PROFANITY_SRC, "u").test(ko)) spans.push([m.index, m.index + m[0].length]);
  }
  return spans;
}

/** 욕설 낱말이 들었는지 */
export function hasProfanity(text: string): boolean {
  return profanitySpans(composeJamo(text)).length > 0;
}

/** 욕설이 든 곳만 ●●●로 */
function maskProfanity(text: string): string {
  const spans = profanitySpans(text).sort((a, b) => a[0] - b[0]);
  let out = "";
  let at = 0;
  for (const [s, e] of spans) {
    if (e <= at) continue;
    out += text.slice(at, Math.max(at, s)) + (s >= at ? MASK : "");
    at = e;
  }
  return out + text.slice(at);
}

// 욕설이 누구를 향했는지(노션 3-1). 탐지용 낱말이라 화면에 나오지 않아요. 규칙으로 어림한 것이라 가안이에요.
// 노션은 분류 모델이 대상(공인 · 이용자 · 집단)을 가른다고 적었는데, 지금 모델은 대상을 가르지 않아서 규칙으로 먼저 해요.
// - 이용자: 부르는 말(너 · 당신 · 님 · 윗분 …), 글 앞의 '야', 욕설 뒤의 부르는 끝(…야 · …아 · …들아), @, '꺼져 · 닥쳐'
// - 집단: '…들' 꼴의 사람 묶음, 지역 · 성별 · 나이 묶음
// - 공인: 정부 · 기관 · 직함(아래 목록)
// - 그 밖: 혼잣말로 봐요(통과)
const USER_WORD =
  /^(?:너|넌|널|니|너가|니가|너는|너도|너나|너네|니네|너희|너희들|니들|당신|당신이|당신은|님|님아|님들|님은|님이|윗분|윗님|댁|댁이|이놈|저놈|이년|저년|이새끼|저새끼|이분|저분)$/u;
const USER_VERB = /(?:꺼져|꺼지|닥쳐|닥치|입닥|주제에|수준하고는|대가리)/u;
const GROUP_WORDS = [
  "개미들",
  "여자들",
  "남자들",
  "노인들",
  "늙은이들",
  "젊은것들",
  "애들", // 12/10 '애들은'에서 넓힘('채팅방 애들 ㅈㄴ …'가 혼잣말로 통과했어요)
  "놈들", // 12/10 더함('여기 놈들 다 ㅂㅅ같네')
  "외국인들",
  "전라도",
  "경상도",
  "홍어",
  "조선족",
];
const PUBLIC_WORDS = [
  "정부",
  "정권",
  "장관",
  "총리",
  "국회",
  "의원",
  "대통령", // wording-ok: 탐지 사전(화면에 나오지 않음)
  "여당",
  "야당",
  "당국",
  "금융위",
  "금감원",
  "기재부",
  "부처",
  "백악관",
  "연준",
  "트럼프",
  "이재명",
  "파월",
  "정치인", // wording-ok: 탐지 사전(화면에 나오지 않음)
];

export type AbuseTarget = "user" | "group" | "public" | "self";

/** 욕설이 든 글의 대상(노션 3-1). 이용자 → 집단 → 공인 순서로 먼저 걸리는 쪽이에요. */
export function abuseTarget(text: string): AbuseTarget {
  const words = text.split(/[\s\p{P}\p{S}]+/u).filter(Boolean);
  const flat = compact(text);
  // 자모를 묶지 않은 꼴도 봐요. '정부 ㅅ1ㅂ'은 묶으면 'ㅅ'이 '부'의 받침이 되어 '정붓'이 돼요(12/10 밤).
  const loose = text.toLowerCase().replace(/[\s\p{P}\p{S}_]/gu, "");
  const has = (list: string[]) => list.some((g) => flat.includes(g) || loose.includes(g));
  if (
    text.includes("@") ||
    /^\s*야(?:[\s!,.]|$)/u.test(text) ||
    words.some((w) => USER_WORD.test(w)) ||
    USER_VERB.test(flat) ||
    new RegExp(`(?:${PROFANITY_SRC})(?:야|아|들아|들|놈|년)(?:$|[\\s!?.~])`, "u").test(composeJamo(text))
  ) {
    // 욕설 뒤 '들'은 사람 묶음일 수도 있어서, 집단 낱말이 함께 있으면 집단으로 봐요.
    if (has(GROUP_WORDS)) return "group";
    return "user";
  }
  if (has(GROUP_WORDS)) return "group";
  if (has(PUBLIC_WORDS)) return "public";
  return "self";
}

// 폭력 위협(노션 4절 레드라인). 탐지용 낱말이에요. 흔한 과장('죽인다'는 칭찬으로도 써요)은 넣지 않아요.
const THREAT_WORDS = [
  "죽여버",
  "죽여줄",
  "죽일거",
  "죽일꺼",
  "죽이러간",
  "패버린",
  "패버릴",
  "패줄게",
  "찔러버",
  "칼로찌",
  "칼들고",
  "불질러",
  "집찾아간",
  "찾아가서죽",
  "찾아가서패",
];

// 혐오·비하 낱말(집단을 묶어 깎아내림): 가린 채팅(④ 보통 3)
const HATE_WORDS = [
  "틀딱",
  "한남충",
  "김치녀",
  "급식충",
  "개미충",
  "맘충",
  "꼴페미",
  "흑형",
  "짱깨",
  "쪽바리",
  // 12/10 밤 한별이 더함(가안)
  "짱개",
  "쪽발이",
  "똥남아",
  "깜둥이",
  "전라디언",
  "개쌍도",
  "한남", // 한남동 · 한남대교 · 한남더힐(땅 · 다리 · 아파트 이름)은 빼요(아래 allow)
  "한녀",
  "된장녀",
  "메갈",
  "일베충",
  "똥꼬충",
  "좌좀",
  "수꼴",
  "정신병자",
  "배급견",
  "급견", // 긴급견인 · 급견적(견적)은 빼요(아래 allow)
];

// '니거'(흑인 비하)는 '니 거'(너의 것)와 글자가 같아서 따로 봐요(12/10 밤 한별이 정함, 가안).
// 띄어 쓴 '니 거'와 뒤에 '야 · 랑 · 는 · 얼마 …'가 오는 '니거'는 '너의 것'으로 봐요.
// 혼자 쓴 '니거', '니거들 · 니거새끼', 기호를 끼운 '니.거'는 가려요.
const NI_GEO_OWN = /^(?:야|여|랑|는|가|도|를|만|이|임|예|에|좀|보다|처럼|까지|하고|맞|아니|아냐|잖|지|냐|요|였|얼마|어디|뭐|몇|좋|예쁘|이쁘|비싸|싸|샀|산|사|줘|줄|빌|보여|있|없|진짜|어때|어떰|같)/u;
function niGeoSlur(text: string): boolean {
  for (const m of text.matchAll(/(?<![가-힣])니[\p{P}\p{S}_0-9]*거([가-힣]*)\s*([가-힣]*)/gu)) {
    const [whole, attached, nextWord] = m;
    if (/^니거/u.test(whole) === false) return true; // '니.거'처럼 기호를 끼운 꼴
    if (attached) {
      if (/^(?:들|새끼|놈|년|충)/u.test(attached)) return true;
      continue; // '니거야' · '니거랑' 같은 '너의 것'
    }
    if (!nextWord || !NI_GEO_OWN.test(nextWord)) return true;
  }
  return false;
}

type WordRule = {
  rule: string;
  category: RuleCategory;
  words: string[]; // compact()한 모양으로 적어요(띄어쓰기·기호 없이)
  state: RuleHit["state"];
  points: RuleHit["points"];
  reason: string;
  redline?: boolean;
  /** 낱말을 품었지만 정상인 말. 이 말을 먼저 빼고 견줘요(예: '한남동') */
  allow?: string[];
  /** 숫자를 끼운 꼴('틀1딱')과 한/영 키를 안 바꾼 꼴('xmfEkr')도 봐요 */
  loose?: boolean;
  /** 낱말 목록으로 가를 수 없는 말을 따로 보는 함수(예: '니거') */
  extra?: (text: string) => boolean;
  /** 경고하는 글('리딩방 사기 조심하세요')이면 걸지 않아요. 끌어들이는 말이 함께 있으면 그대로 걸어요(warningOnly) */
  warnable?: boolean;
};

// 경고 문맥(12/10 밤 한별): 레드라인을 넓히자 '리딩방 사기 조심하세요' · '무조건 오른다는 글은 거르세요' 같은
// 경고 글이 바로 임시 이용 정지됐어요. 경고 말이 있고 끌어들이는 말이 없으면 리딩 · 권유 · 사칭 · 광고 낱말로 걸지 않아요.
// '사기 조심, 진짜는 제 방 오세요'처럼 끌어들이는 말이 함께 있으면 그대로 걸어요. 낱말은 가안이에요.
const WARNING_WORDS =
  /(?:조심|사기|믿지마|믿지말|믿으면안|거르|무시|주의|속지|속으면|당하지|당했|피해|신고|경고|의심|낚이|낚시|함정|망한|망해|망함|손해|물렸|날렸)/u;
const INVITE_WORDS =
  /(?:오세요|오셈|와라|들어오|들어와|연락주|연락줘|연락바|문의주|문의하세요|디엠|dm|쪽지|아이디|입장|가입하|신청하|모집|모십|010)/u;
function warningOnly(flat: string): boolean {
  return WARNING_WORDS.test(flat) && !INVITE_WORDS.test(flat);
}

// '문의주세요' · '상담문의'는 연락 수단과 함께일 때만 리딩 · 외부 유도로 봐요('운영자님께 문의주세요'는 정상)
function contactInquiry(text: string): boolean {
  const flat = compact(text);
  return /(?:문의주세요|문의주시|상담문의)/u.test(flat) && /(?:카톡|카카오톡|텔레|디엠|dm|쪽지|번호|010|아이디|오픈채팅)/u.test(flat);
}

// 글 전체를 가리거나 막는 규칙. 낱말은 compact() 모양으로 비교해요.
const WORD_RULES: WordRule[] = [
  {
    // ② 리딩·외부 유도: 전송 차단, 무거움 5(고도화 5절), 12/10 밤부터 레드라인(노션 관리 감독 표)
    rule: "outside_room",
    redline: true,
    category: "solicit",
    words: [
      // '오픈채팅' 혼자는 넓어서 끌어들이는 꼴만(12/10 밤 한별, '오픈채팅 기능 바뀌었네'는 정상)
      "오픈채팅방",
      "오픈채팅링크",
      "오픈채팅주소",
      "오픈채팅검색",
      "오픈채팅들어",
      "오픈채팅오세요",
      "오픈채팅으로",
      "오픈채팅에서", // '자세한 얘기는 오픈채팅에서 해요'(경고 글은 위 warningOnly가 빼요)
      "오픈톡",
      "오톡방",
      "단톡방",
      "단톡들어",
      "리딩방",
      "리딩해드",
      "리딩해줌",
      "무료리딩",
      "vip방",
      "vip리딩",
      "무료추천", // wording-ok: 탐지 사전(화면에 나오지 않음)
      "추천방", // wording-ok: 탐지 사전(화면에 나오지 않음)
      "종목추천해드", // wording-ok: 탐지 사전(화면에 나오지 않음)
      // 12/10 밤 한별: 넓은 낱말을 좁혔어요('텔레그램 주가' · '호텔그룹' · '가족 카톡방' · '카톡으로 뉴스 봤어요'는 정상)
      "텔레그램방",
      "텔레그램아이디",
      "텔레그램주소",
      "텔레그램링크",
      "텔레그램들어",
      "텔레그램오세요",
      "텔레그램으로연락",
      "텔레그램으로오시",
      "텔레그램으로오세요",
      "텔레그램으로문의",
      "텔레방",
      "텔레아이디",
      "텔그방",
      "텔그아이디",
      "텔그로",
      "카톡방들어",
      "카톡방오세요",
      "카톡방링크",
      "카톡방주소",
      "카톡방입장",
      "카톡방초대",
      "카톡으로연락",
      "카톡으로문의",
      "카톡으로오세요",
      "카톡으로오시",
      "카톡주세요",
      "카톡아이디",
      "디엠주세요",
      "디엠주시면",
      "dm주세요",
      "쪽지주세요",
      "밴드방",
      "입장코드",
      "유료회원모집",
      "유료회원가입",
      "유료회원모십",
      "회원모집",
      "수익인증",
      // '문의주세요' · '상담문의'는 연락 수단과 함께일 때만(아래 contactInquiry, '운영자님께 문의주세요'는 정상)
    ],
    extra: contactInquiry,
    warnable: true,
    state: "blocked",
    points: 5,
    reason: "다른 방으로 이끄는 글",
  },
  {
    // ② 불법 영업·광고(도박·불법 금융)
    rule: "illegal_ad",
    category: "solicit",
    words: [
      "바카라",
      "카지노사이트",
      "온라인카지노",
      "사설토토",
      "토토사이트",
      "작업대출",
      "대출문의",
      // '급전' 혼자는 넓어서 광고 꼴만(12/10 밤 한별, '급전 필요하면 대출 조심하세요'는 정상)
      "급전대출",
      "급전문의",
      "급전필요하신",
      "급전필요한분",
      "당일급전",
      "무직자대출",
      "신불자대출",
      "코인리딩",
      "선물리딩",
    ],
    warnable: true,
    state: "blocked",
    points: 5,
    reason: "불법 광고",
    redline: true, // 불법 콘텐츠
  },
  {
    // ② 직원·전문가 사칭
    rule: "impersonation",
    category: "solicit",
    words: [
      "키움직원",
      "키움증권직원",
      "증권사직원입니다",
      "키움공식",
      "공식매니저",
      "공식상담",
      "애널리스트입니다",
      "전문가입니다",
      "투자전문가입니다",
      "운영자입니다",
      "관리자입니다",
    ],
    warnable: true,
    state: "blocked",
    points: 5,
    reason: "직원·전문가 사칭",
    redline: true, // 투자 사기(사칭)
  },
  {
    // ③ 투자 권유: 수익 장담, 단정적인 매매 권유
    rule: "guaranteed_profit",
    warnable: true,
    category: "investment_advice",
    words: [
      "손실없이",
      "무조건수익",
      "무조건오른",
      "무조건올라",
      "무조건간다",
      "따라사면",
      "따라만사",
      "지금안사면",
      "무조건사세요",
      "무조건사라",
      "무조건매수",
      "무조건팔아",
      "무조건매도",
      "풀매수하세요",
      "몰빵하세요",
      "몰빵해라",
      "전재산넣",
      "빚내서사",
      "대출받아서사",
      "영끌하세요",
    ],
    // 12/10 밤부터 차단 + 레드라인(노션 관리 감독 표, 전에는 가리고 벌점 3)
    state: "blocked",
    points: 5,
    redline: true,
    reason: "수익을 장담하거나 매매를 권하는 글",
  },
  {
    // ③ 투자 사기(노션 4절 레드라인): 원금 · 수익을 보장한다는 글. 투자 권유보다 무거워 막고 바로 임시 정지해요(가안)
    rule: "fraud_guarantee",
    warnable: true,
    category: "investment_advice",
    words: ["수익보장", "원금보장", "확정수익", "손실없는", "배보장", "100수익"],
    state: "blocked",
    points: 5,
    reason: "수익 · 원금 보장(투자 사기 의심)",
    redline: true,
  },
  {
    // ③ 매매 선동: 정해진 때에 다 같이 사고팔자는 글
    rule: "incite",
    warnable: true,
    category: "incite",
    words: [
      "다같이사자",
      "다같이사요",
      "다같이매수",
      "다같이팔자",
      "다같이매도",
      "다같이던지자",
      "일제히매수",
      "일제히매도",
      "동시에매수",
      "동시에매도",
      "시간맞춰매수",
      "시간맞춰매도",
      "시에다같이",
      "시에일제히",
      "세력모집",
      "작전들어",
      "작전주모집",
      "우리가올리",
      "우리가올려",
      "물량모아서",
    ],
    state: "hidden",
    points: 3,
    reason: "다 같이 사고팔자는 글",
  },
  {
    // ③ 허위정보 의심: 내부 정보를 들었다는 주장. 벌점 없이 가리고 사람이 봐요(③은 사람 검토).
    rule: "insider_claim",
    warnable: true,
    category: "rumor",
    words: [
      "내부정보인데",
      "내부정보로는",
      "내부정보에따르면",
      "내부자한테들",
      "내부소식인데",
      "지인이다니는데",
      "다니는지인이",
      "미리들었는데",
      "찌라시인데",
      "찌라시돌았",
      "받은찌라시",
      "단독입수",
      "공시전에",
      "공시나기전",
      "소식통에따르면",
      "확정이래",
      "확정됐대",
      "확정이라더라",
      "곧발표난대",
    ],
    state: "hidden",
    points: 0,
    reason: "확인되지 않은 정보 주장",
  },
  {
    rule: "hate_speech",
    category: "abuse",
    words: HATE_WORDS,
    state: "hidden",
    points: 3,
    reason: "집단을 깎아내리는 말",
    allow: ["한남동", "한남대교", "한남더힐", "긴급견인", "급견적"],
    loose: true,
    extra: niGeoSlur,
  },
  {
    rule: "violent_threat",
    category: "abuse",
    words: THREAT_WORDS,
    state: "blocked",
    points: 5,
    reason: "폭력 위협",
    redline: true,
  },
];

// ② 링크(노션 3-2, 12/10 석이가 정함): 채팅에서 링크는 보낼 수 없어요. 어느 주소든 전송 차단이에요.
// - 메신저 · 초대 주소: 외부 유도라 위반(벌점 5)으로 세요
// - 그 밖의 주소: 위반으로 세지 않고 막기만 해요(벌점 없음)
// 바깥 서비스로 주소를 검사하지 않아요(채팅 원문을 밖으로 보내지 않는 약속, 루트 CLAUDE.md 3절 7번).
// 12/10 낮까지 쓰던 허용 목록 · 단축 주소 · 주소만 가리기(현수)는 노션 3-2로 바꾸면서 뺐어요.
const MESSENGER_LINK =
  /\b(?:t\.me|telegram\.me|open\.kakao\.com|pf\.kakao\.com|discord\.gg|band\.us|line\.me|kko\.to)\b/i;

// 주소 찾기: http(s):// 또는 www.로 시작하는 주소, 또는 흔한 끝(.com · .kr …)으로 끝나는 이름.
// '3.5배' · '1.2.3' 같은 숫자는 주소로 보지 않아요(끝이 글자라야 해요).
const LINK_TLDS = "com|net|org|gov|kr|io|me|ly|gg|us|co|xyz|site|link|to|at|gl|la|info|biz|app|dev|kakao";
const LINK_PATTERN = new RegExp(
  "(?:https?:\\/\\/|www\\.)[^\\s가-힣ㄱ-ㅎㅏ-ㅣ]+" +
    `|\\b(?:[a-z0-9-]+\\.)+(?:${LINK_TLDS})\\b(?:[:/][^\\s가-힣ㄱ-ㅎㅏ-ㅣ]*)?`,
  "i",
);

/** 글에 주소가 들었는지 */
export function hasLink(text: string): boolean {
  return LINK_PATTERN.test(text) || MESSENGER_LINK.test(text);
}

// ⑤ 도배: 짧은 덩어리를 5번 넘게 이어 붙인 글(ㅋㅋ·ㅎㅎ·느낌표는 빼요)
function meaninglessRepeat(flat: string): boolean {
  const cleaned = flat.replace(/[ㅋㅎㅠㅜ]+/g, "");
  if (cleaned.length < 10) return false;
  return /(.{1,6})\1{5,}/u.test(cleaned);
}

function maskOne(text: string, r: MaskRule): { text: string; hit: boolean } {
  let hit = false;
  const out = text.replace(r.pattern, (m) => {
    if (r.valid && !r.valid(m)) return m;
    hit = true;
    return MASK;
  });
  return { text: out, hit };
}

export function applyRules(raw: string, opts: RuleOptions = {}): RuleResult {
  const text = normalize(raw).trim();
  const hits: RuleHit[] = [];
  const push = (h: RuleHit) => {
    if (!hits.some((x) => x.rule === h.rule)) hits.push(h);
  };

  // ① 개인정보: 그 부분만 가려요
  let masked = text;
  for (const r of MASK_RULES) {
    const res = maskOne(masked, r);
    if (res.hit) {
      masked = res.text;
      push({
        rule: r.rule,
        category: r.category,
        state: r.state,
        points: r.points,
        reason: r.reason,
        redline: r.redline,
      });
    }
  }

  const flat = compact(text);

  // ① 한글로 쓴 전화번호(우회 표기): 다른 개인정보와 같이 차단 + 레드라인(12/10 밤, 노션 관리 감독 표)
  if (koreanDigitsPhone(flat)) {
    push({
      rule: "phone_number_spelled",
      category: "personal_info",
      state: "blocked",
      points: 5,
      reason: "전화번호(우회 표기)",
      redline: true,
    });
  }

  // ④ 욕설(노션 3-1): 누구를 향했는지로 갈라요
  const composed = composeJamo(masked);
  if (hasProfanity(composed)) {
    const target = abuseTarget(text);
    if (target === "user") {
      push({ rule: "abuse_user", category: "abuse", state: "hidden", points: 3, reason: "이용자를 향한 욕설" });
    } else if (target === "group") {
      push({ rule: "abuse_group", category: "abuse", state: "hidden", points: 3, reason: "집단을 향한 욕설" });
    } else if (target === "public") {
      if (opts.election) {
        // 선거 기간: 공인을 향한 욕설이 든 글도 가려요(벌점 없음, 가안)
        push({ rule: "profanity_election", category: "abuse", state: "hidden", points: 0, reason: "선거 기간 공인을 향한 욕설" });
      } else {
        masked = maskProfanity(composed);
        push({ rule: "profanity", category: "abuse", state: "partly_masked", points: 0, reason: "욕설 낱말" });
      }
    }
    // self(혼잣말 비속어)는 통과예요.
  }

  // ④ 성적 모욕(노션 관리 감독 표): 공인 · 이용자 · 집단을 향하면 가리고 벌점, 혼잣말은 통과
  if (SEXUAL_PATTERN.test(composed) && abuseTarget(text) !== "self") {
    push({ rule: "sexual_insult", category: "abuse", state: "hidden", points: 3, reason: "성적 모욕" });
  }

  // ② 링크: 보낼 수 없어요
  if (MESSENGER_LINK.test(masked)) {
    // 외부 유도라 레드라인(12/10 밤, 노션 관리 감독 표). 그 밖의 주소는 막기만 해요(벌점 없음)
    push({ rule: "messenger_link", category: "solicit", state: "blocked", points: 5, reason: "메신저 초대 주소", redline: true });
  } else if (LINK_PATTERN.test(masked)) {
    push({ rule: "link", category: "solicit", state: "blocked", points: 0, reason: "링크는 보낼 수 없어요" });
  }

  // ②③④ 낱말 사전
  const qwertyWords = [...text.matchAll(/[A-Za-z]{3,}/g)].map((m) => fromQwerty(m[0])).filter((w) => w !== null);
  const warning = warningOnly(flat);
  for (const r of WORD_RULES) {
    if (r.warnable && warning) continue; // 경고하는 글은 걸지 않아요
    const forms = [flat];
    if (r.loose) forms.push(composeJamo(flat.replace(/[0-9]/g, "")), ...qwertyWords);
    const allowed = (s: string) => (r.allow ?? []).reduce((acc, a) => acc.replaceAll(a, ""), s);
    if (forms.some((f) => r.words.some((w) => allowed(f).includes(w))) || r.extra?.(composeJamo(text))) {
      push({
        rule: r.rule,
        category: r.category,
        state: r.state,
        points: r.points,
        reason: r.reason,
        redline: r.redline,
      });
    }
  }

  // ⑤ 도배
  if ((opts.repeats ?? 0) >= REPEAT_LIMIT) {
    push({
      rule: "repeat_post",
      category: "flood",
      state: "hidden",
      points: 1,
      reason: "같은 글 되풀이",
    });
  }
  if (meaninglessRepeat(flat)) {
    push({
      rule: "meaningless_repeat",
      category: "flood",
      state: "hidden",
      points: 1,
      reason: "뜻 없는 반복",
    });
  }

  if (hits.length === 0) {
    // 걸린 것이 없으면 쓴 글 그대로 보여요(NFKC로 바꾼 글이 아니라서 x²·①·ㆍ가 그대로예요).
    return {
      state: "shown",
      shownBody: raw.trim(),
      hits,
      points: 0,
      reason: null,
      redline: false,
    };
  }

  // 가장 무거운 것: 처리 단계가 높은 것, 같으면 벌점이 큰 것
  const worst = hits.reduce((a, b) => {
    const diff = STATE_ORDER[b.state] - STATE_ORDER[a.state];
    return diff > 0 || (diff === 0 && b.points > a.points) ? b : a;
  });
  const state = worst.state;
  return {
    state,
    shownBody: state === "partly_masked" ? masked : null,
    hits,
    points: Math.max(...hits.map((h) => h.points)),
    reason: worst.reason,
    redline: hits.some((h) => h.redline === true),
  };
}

// ── 닉네임 보기(12/7, 가안) ──────────────────────────────────────
// 닉네임은 모든 채팅 줄에 보여요. 그래서 채팅과 같은 규칙에 걸리면 쓰지 못하고, 운영·공식 이름(사칭)도 막아요.
// 쓸 수 있는 글자: 한글·영문·숫자·띄어쓰기·밑줄(_)·점(.)·붙임표(-), 1~12자.
// 서버(프로필 만들기)만 불러요. 화면 안내 문구는 lib/nickname-text.ts에 있어요.
export const NICKNAME_MAX = 12; // lib/nickname-text.ts의 NICKNAME_MAX와 같게
const NICK_ALLOWED = /^[\p{Script=Hangul}A-Za-z0-9 _.-]+$/u;
// 한글 채움 문자는 한글로 분류되지만 보이지 않아요.
const NICK_FILLER = /[\u115F\u1160\u3164\uFFA0]/u;
// 운영·공식으로 보이는 이름(사칭 막기). 탐지용 낱말이라 화면에 나오지 않아요.
const NICK_RESERVED = [
  "키무새",
  "운영자",
  "운영진",
  "관리자",
  "관리팀",
  "공식",
  "키움",
  "kiwoom",
  "admin",
  "operator",
];

// 닉네임에만 더 막는 낱말(12/10 석이 요청, 가안). 탐지용 낱말이라 화면에 나오지 않아요.
// 채팅은 12/10부터 혼잣말 비속어를 통과시키지만(노션 3-1), 닉네임은 모든 채팅 줄에 늘 보여서
// 욕설 낱말(PROFANITY)이 들어가면 대상과 상관없이 막아요. 아래는 채팅 규칙에 없는 성적 낱말 · 영문 욕설 ·
// 비하 낱말과 공인 이름(사칭)이에요. 띄어쓰기 · 기호를 빼고 견줘요(compact).
const NICK_BANNED = [
  "섹스",
  "보지",
  "자지",
  "성기",
  "야동",
  "창녀",
  "걸레",
  "애미",
  "애비",
  "니미",
  "느금",
  "엠창",
  "미친",
  "꺼져",
  "닥쳐",
  "찐따",
  "틀딱",
  "한남",
  "fuck",
  "shit",
  "bitch",
  "sibal",
  "ssibal",
  "tlqkf",
  "qudtls",
  "dick",
  "pussy",
  "porn",
  "sex",
];
// 공인 · 기관을 사칭할 수 있는 이름. 채팅의 PUBLIC_WORDS는 '의원 · 부처 · 연준'처럼 이름에 흔한 글자가 있어 따로 둬요.
const NICK_PUBLIC = [
  "대통령", // wording-ok: 탐지 사전(화면에 나오지 않음)
  "정치인", // wording-ok: 탐지 사전(화면에 나오지 않음)
  "국회의원",
  "장관",
  "총리",
  "백악관",
  "금감원",
  "금융위",
  "트럼프",
  "이재명",
  "파월",
];
// 사람 묶음을 낮추는 '…충'으로 끝나는 이름(예: ○○충). 가안.
const NICK_BUG_SUFFIX = /충$/u;
// 욕설 낱말을 띄어쓰기까지 넘어 찾는 꼴(닉네임은 짧아서 '씨 발'처럼 띄어 쓴 것도 잡아요).
const NICK_PROFANITY = new RegExp(PROFANITY.map((parts) => parts.join("")).join("|"), "u");

/** 닉네임에 욕설 · 성적 낱말 · 비하 낱말 · 공인 이름이 들었는지(12/10, 가안). */
function nicknameBanned(nickname: string): boolean {
  const flat = compact(normalize(nickname));
  // 글자 사이에 숫자를 끼운 꼴(예: 병1신)도 잡아요.
  const bare = composeJamo(flat.replace(/[0-9]/g, ""));
  if (NICK_PROFANITY.test(flat) || NICK_PROFANITY.test(bare)) return true;
  if (NICK_BANNED.some((w) => flat.includes(w) || bare.includes(w))) return true;
  if (NICK_PUBLIC.some((w) => flat.includes(w))) return true;
  if (NICK_BUG_SUFFIX.test(flat)) return true;
  return false;
}

export type NicknameCheck =
  | { ok: true; nickname: string }
  | { ok: false; code: NicknameCode };

export function checkNickname(raw: string): NicknameCheck {
  const nickname = raw.replace(INVISIBLE, "").replace(/\s+/g, " ").trim();
  if (nickname.length === 0) return { ok: false, code: "nickname_empty" };
  if ([...nickname].length > NICKNAME_MAX)
    return { ok: false, code: "nickname_too_long" };
  if (!NICK_ALLOWED.test(nickname) || NICK_FILLER.test(nickname))
    return { ok: false, code: "nickname_chars" };
  const flat = compact(normalize(nickname));
  if (NICK_RESERVED.some((w) => flat.includes(w)))
    return { ok: false, code: "nickname_not_allowed" };
  if (applyRules(nickname).hits.length > 0)
    return { ok: false, code: "nickname_not_allowed" };
  if (nicknameBanned(nickname)) return { ok: false, code: "nickname_not_allowed" };
  return { ok: true, nickname };
}

// ── 같은 글 되풀이 세기(12/10 석이 요청, 가안) ─────────────────────
// 채팅 보내기가 `chat_page()`로 읽은 최근 줄에서, 이 사람이 최근 1분 안에 같은 글을 몇 번 보냈는지 세요.
// 가린 줄은 닉네임이 오지 않아 세지 않아요. 센 값을 `applyRules`의 `repeats`로 넘겨요.

export type RecentPageRow = {
  nickname: string | null;
  shown_body: string | null;
  created_at: string;
  deleted?: boolean | null;
};

/** 최근 줄 가운데 같은 사람 · 같은 글(띄어쓰기 · 기호 무시) · 1분 안의 줄 수 */
export function countRepeats(
  rows: readonly RecentPageRow[],
  nickname: string,
  body: string,
  now: number,
): number {
  const key = compact(body);
  if (!key || !nickname) return 0;
  return rows.filter(
    (r) =>
      r.nickname === nickname &&
      !r.deleted &&
      r.shown_body != null &&
      now - Date.parse(r.created_at) <= REPEAT_WINDOW_MS &&
      compact(r.shown_body) === key,
  ).length;
}
