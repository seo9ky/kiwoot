// 가상 이용자 계정의 닉네임 · 얼굴 · 주소(시연 커뮤니티 채우기 기획서 3절, 12/9 석이가 정함).
// 계정은 nest/scripts/crowd-users.mjs가 만들고, 가상 이용자는 DB의 crowd_users 표로 가려내요(DB 변경 36번).
// 화면에는 가상이라는 표시를 두지 않아요(루트 CLAUDE.md 3절 8번). 이 파일과 DB 표 · docs/decisions.md에만 남겨요.
//
// 닉네임은 커뮤니티에서 흔한 모양을 정해 둔 낱말로 엮어요. 실존 인물 · 회사 이름은 쓰지 않아요
// (시험이 섹터 DB 파일의 종목 이름과 견줘요). 모두 둥지 지킴이 닉네임 규칙(lib/keeper/rules.ts checkNickname)을 통과해요(시험).
// 씨앗이 정해져 있어 늘 같은 순서예요. 앞에서부터 CROWD_COUNT개를 쓰고, 뒤는 이미 있는 이름과 겹칠 때 쓰는 여분이에요.
// 낱말 · 개수 · 씨앗은 가안이에요.

export const CROWD_COUNT = 300;
export const CROWD_FACE_COUNT = 21;
const SEED = 20261209;

// 계정 주소: example.com은 문서용으로 비워 둔 주소라 메일이 가지 않아요.
// 비밀번호를 주지 않아 Supabase가 아무도 모르는 무작위 값을 넣어 두니 아무도 로그인할 수 없어요.
export const CROWD_EMAIL_PATTERN = /^kiwoot-crowd-\d{3}@example\.com$/;

export function crowdEmail(n: number): string {
  return `kiwoot-crowd-${String(n).padStart(3, "0")}@example.com`;
}

// 얼굴: 가입 화면과 같은 새 얼굴 21장(face-01~21)을 차례로 돌려 써요. 300명이면 한 장에 14~15명이에요.
export function crowdAvatar(n: number): string {
  const face = ((n - 1) % CROWD_FACE_COUNT) + 1;
  return `face-${String(face).padStart(2, "0")}`;
}

const MOODS = [
  "느긋한", "소심한", "꾸준한", "조용한", "부지런한", "신중한", "차분한", "씩씩한",
  "겸손한", "궁금한", "든든한", "수줍은", "성실한", "졸린", "배고픈", "느린",
];
const ANIMALS = [
  "개미", "거북이", "곰", "다람쥐", "고양이", "부엉이", "펭귄", "토끼",
  "너구리", "수달", "판다", "참새", "고래", "여우", "오리", "햄스터",
];
const TIMES = [
  "출근길", "퇴근후", "점심시간", "아침", "새벽", "주말", "월요일", "금요일", "일요일", "야근후",
];
const HABITS = ["시황", "차트", "공부", "메모", "뉴스", "기록", "산책", "독서"];
const DOING = [
  "공부하는", "기록하는", "메모하는", "산책하는", "독서하는",
  "저축하는", "출근하는", "커피마시는", "차트보는", "뉴스읽는",
];
const LIKES = [
  "배당", "차트", "커피", "산책", "공시", "시황", "우량주", "적립식", "경제뉴스", "등산", "재테크", "가계부",
];
const FANS = ["산책러", "등산러", "차트러", "독서러", "기록러", "적립러"];
const PLAIN = [
  "소액주주", "월급쟁이", "직장인개미", "대학생개미", "초보투자자", "눈팅족", "장기투자자", "주식입문",
  "동네개미", "시골개미", "소심개미", "공부중", "첫걸음", "천천히가자", "차근차근", "오늘도출근",
  "오늘도기록", "오늘도공부", "월급날기다림", "적금깬개미", "퇴근하고싶다", "주식초보",
];
const NUMBERED_BASES = ["개미", "주주", "곰돌이", "토끼", "수달", "펭귄", "참새", "다람쥐"];
const NUMBERS = ["7", "12", "22", "33", "77", "88", "99", "1004", "2026"];
const HANDLES = [
  "slow_turtle", "coffee.ant", "chart_memo", "morning.news", "daily_note", "night_owl",
  "lazy_panda", "happy_otter", "calm_bear", "rainy_day", "sunny.side", "tiny_seed",
  "green_tea", "mint_choco", "river_side", "small_steps",
];

// DB 변경 27번에서 실제 이용자의 닉네임으로 쓴 이름이에요. 겹치면 DB가 막으니 미리 빼요.
const USED_BEFORE = new Set([
  "느긋한거북이", "장기투자곰", "소심한개미", "배당좋아", "공부하는개미",
  "커피한잔개미", "퇴근후차트", "출근길시황", "새내기주주", "아침시황러",
]);

// 씨앗이 같으면 늘 같은 수열(mulberry32).
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: readonly T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function pairs(heads: readonly string[], tails: readonly string[]): string[] {
  return heads.flatMap((h) => tails.map((t) => h + t));
}

// 닉네임 후보 전부(겹침 없음, 늘 같은 순서). 앞의 CROWD_COUNT개가 계정 1~300번, 그 뒤가 여분이에요.
export function crowdNicknameCandidates(): string[] {
  const rand = seeded(SEED);
  const groups = [
    shuffled(pairs(MOODS, ANIMALS), rand).slice(0, 150),
    pairs(TIMES, HABITS),
    shuffled(pairs(DOING, ANIMALS), rand).slice(0, 60),
    [...pairs(LIKES, ["좋아", "사랑"]), ...FANS],
    PLAIN,
    shuffled(pairs(NUMBERED_BASES, NUMBERS), rand).slice(0, 20),
    HANDLES,
  ];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const name of shuffled(groups.flat(), rand)) {
    if (seen.has(name) || USED_BEFORE.has(name)) continue;
    seen.add(name);
    out.push(name);
  }
  return out;
}
