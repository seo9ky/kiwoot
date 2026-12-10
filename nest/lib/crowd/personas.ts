// 가상 이용자의 페르소나(12/10 석이 요청, 가안).
//
// 가상 이용자 300명마다 합성 페르소나 한 명을 붙여 '언제 · 어느 둥지에 · 어떤 말투로' 나타날지만 정해요.
// 출처: NVIDIA Nemotron-Personas-Korea(CC BY 4.0, 통계청 등 공식 통계 분포로 합성한 가상 인물 100만 명).
//   https://huggingface.co/datasets/nvidia/Nemotron-Personas-Korea  · 출처 표시 방식은 준법 검토 필요(docs/decisions.md).
//
// 지키는 것
// - 행동에만 써요. 채팅 문장 · 의견 · 투표 방향은 페르소나에서 만들지 않아요(문장은 lines.ts 묶음 그대로).
// - 이름과 페르소나 글(직업 · 취미 묘사 등)은 저장소에 두지 않아요. 나이대 · 성별 · 시도 · 직업 묶음 · 활동 시간 · 관심 섹터만 둬요.
// - 정치와 닿는 페르소나는 뽑을 때 버려요(루트 CLAUDE.md 3절 9번: 정치적 견해를 추정하거나 저장하지 않음).
// - 지역 말투 · 사투리는 쓰지 않아요(고정관념). 말투(존댓말 · 반말 · 혼잣말)의 몫만 나이대로 조금 바꿔요.
// - 나이대 비중은 증권 앱 커뮤니티에 맞춰 우리가 다시 정한 가안이에요(AGE_WEIGHTS). 실제 인구 분포가 아니에요.
// - 화면에는 페르소나를 보이지 않아요. 가상이라는 사실은 이 파일 · DB crowd_users · docs/decisions.md에 남겨요.
//
// 이 파일에는 런타임 import가 없어요(node 시험 · Next · 뽑기 스크립트가 같이 읽게).

export type AgeBand = "20대" | "30대" | "40대" | "50대" | "60대 이상";
export type JobGroup = "office" | "field" | "owner" | "student" | "home" | "retired";

export type CrowdProfile = {
  age: AgeBand;
  sex: "남자" | "여자";
  province: string;
  job: JobGroup;
  /** 관심 섹터 이름(섹터 DB 62개 가운데, 0~3개). 그 섹터 둥지의 무리에 더 자주 들어가요 */
  sectors: string[];
};

/** 뽑을 때 나이대 비중(가안). 원래 분포는 고령층이 많아 증권 앱 커뮤니티처럼 다시 맞춰요 */
export const AGE_WEIGHTS: Record<AgeBand, number> = {
  "20대": 0.22,
  "30대": 0.26,
  "40대": 0.24,
  "50대": 0.18,
  "60대 이상": 0.1,
};

export function ageBandOf(age: number): AgeBand | null {
  if (!Number.isFinite(age) || age < 19) return null;
  if (age < 30) return "20대";
  if (age < 40) return "30대";
  if (age < 50) return "40대";
  if (age < 60) return "50대";
  return "60대 이상";
}

/** 정치와 닿는 페르소나는 버려요(직업 · 취미 목록에 이 말이 있으면) */
export const POLITICAL_WORDS = ["정치", "선거", "정당", "국회", "시위", "집회", "이념", "진보", "보수"];

/** 직업 이름 → 직업 묶음(가안). 위에서부터 처음 맞는 것 */
const JOB_RULES: readonly [JobGroup, readonly string[]][] = [
  ["student", ["학생", "대학원생", "취업준비"]],
  ["home", ["가사", "주부", "전업"]],
  ["retired", ["은퇴", "무직", "해당없음"]],
  ["owner", ["대표", "자영", "소상공", "점주", "사장", "경영"]],
  ["field", [
    "운전", "하역", "적재", "배달", "택배", "건설", "건축", "조립", "생산", "기계", "정비", "용접", "제조", "공장",
    "조리", "요리", "청소", "경비", "판매", "매장", "계산원", "미용", "간호", "요양", "돌봄", "농", "어업", "축산", "단순",
  ]],
  ["office", ["사무", "회계", "연구", "개발", "프로그래머", "엔지니어", "설계", "공무원", "교사", "강사", "금융", "관리자", "기획", "디자이너", "상담"]],
];

export function jobGroupOf(occupation: string, age: number): JobGroup {
  const text = occupation ?? "";
  for (const [group, words] of JOB_RULES) {
    if (words.some((w) => text.includes(w))) {
      // 무직 · 해당없음은 나이로 가려요: 60살 넘으면 은퇴, 그 아래는 집(가사 등)
      if (group === "retired" && age < 60) return "home";
      return group;
    }
  }
  return age >= 65 ? "retired" : "office";
}

/** 직업 · 전공 · 취미의 낱말 → 섹터 이름(가안). 섹터 이름은 report/data/reference/sectors.csv에 있어야 해요(시험) */
export const SECTOR_WORDS: readonly [string, readonly string[]][] = [
  ["반도체", ["반도체"]],
  ["전자부품", ["전자", "전기전자"]],
  ["소프트웨어", ["소프트웨어", "프로그래머", "개발자", "응용프로그램", "웹 개발"]],
  ["AI", ["인공지능", "데이터 분석", "데이터 과학"]],
  ["게임", ["게임"]],
  ["콘텐츠", ["영상", "방송", "웹툰", "만화", "음악", "영화", "드라마", "작가"]],
  ["통신", ["통신"]],
  ["화학", ["화학"]],
  ["철강", ["철강", "금속", "용접"]],
  ["자동차", ["자동차", "정비"]],
  ["조선", ["조선", "선박"]],
  ["기계", ["기계"]],
  ["건설", ["건설", "건축", "토목", "인테리어"]],
  ["운송", ["운전", "하역", "적재", "물류", "택배", "배송", "운송"]],
  ["전력", ["전기", "전력"]],
  ["신재생", ["태양광", "풍력", "에너지"]],
  ["환경", ["환경", "폐기물", "재활용"]],
  ["은행", ["은행"]],
  ["증권", ["증권", "투자", "재테크", "주식"]],
  ["보험", ["보험"]],
  ["부동산", ["부동산", "공인중개", "임대"]],
  ["제약바이오", ["약사", "제약", "바이오", "생명과학"]],
  ["의료서비스", ["간호", "의사", "병원", "의료", "요양", "치과"]],
  ["화장품", ["화장품", "미용", "뷰티", "메이크업"]],
  ["패션", ["의류", "패션", "옷"]],
  ["유통", ["판매", "매장", "마트", "편의점", "쇼핑"]],
  ["농식품", ["농업", "농사", "축산", "어업", "텃밭", "농산물"]],
  ["교육", ["교사", "교육", "강사", "학원", "교수"]],
  ["반려동물", ["반려", "애견", "강아지", "고양이"]],
  ["외식", ["조리", "요리", "음식점", "식당", "카페", "맛집", "제과", "제빵"]],
  ["여행", ["여행", "관광", "호텔"]],
  ["레저", ["등산", "골프", "캠핑", "낚시", "스포츠", "헬스", "자전거", "수영"]],
  ["우주항공", ["항공", "우주"]],
  ["방산", ["군인", "국방"]],
  ["가구", ["가구"]],
  ["가전", ["가전"]],
];

/** 직업 · 전공 · 취미 글에서 관심 섹터를 3개까지(앞 낱말일수록 먼저) */
export function sectorsOf(texts: readonly string[], limit = 3): string[] {
  const joined = texts.filter(Boolean).join(" ");
  const out: string[] = [];
  for (const [sector, words] of SECTOR_WORDS) {
    if (out.length >= limit) break;
    if (words.some((w) => joined.includes(w))) out.push(sector);
  }
  return out;
}

/** 직업 묶음마다 자주 들어오는 서울 시각(시작 시 이상, 끝 시 미만, 가안) */
export const ACTIVE_HOURS: Record<JobGroup, readonly (readonly [number, number])[]> = {
  office: [[7, 9], [12, 13], [18, 24]],
  field: [[6, 7], [12, 13], [19, 24]],
  owner: [[10, 17], [21, 24]],
  student: [[10, 24], [0, 2]],
  home: [[9, 17], [20, 23]],
  retired: [[6, 11], [14, 18]],
};

/** 그 사람이 그 시각에 들어와 있을 몫에 곱하는 수(자주 들어오는 때는 늘리고 아닐 때는 줄여요, 가안) */
export const HOUR_WEIGHT = { active: 1.3, idle: 0.6 } as const;

export function hourWeight(profile: CrowdProfile | null | undefined, seoulHour: number): number {
  if (!profile) return 1;
  const on = ACTIVE_HOURS[profile.job].some(([a, b]) => seoulHour >= a && seoulHour < b);
  return on ? HOUR_WEIGHT.active : HOUR_WEIGHT.idle;
}

/** 나이대마다 말하는 방식의 몫(존댓말 · 반말 · 혼잣말, 가안). 없으면 엔진 기본값 */
export const REGISTER_BY_AGE: Record<AgeBand, { polite: number; banmal: number; self: number }> = {
  "20대": { polite: 0.4, banmal: 0.35, self: 0.25 },
  "30대": { polite: 0.5, banmal: 0.28, self: 0.22 },
  "40대": { polite: 0.6, banmal: 0.22, self: 0.18 },
  "50대": { polite: 0.72, banmal: 0.13, self: 0.15 },
  "60대 이상": { polite: 0.8, banmal: 0.08, self: 0.12 },
};

/** 이용자 id → 페르소나(목록이 비면 null). id를 수로 바꿔 고르니 늘 같아요 */
export function profileFrom(list: readonly CrowdProfile[], userId: string): CrowdProfile | null {
  if (list.length === 0) return null;
  let h = 2166136261;
  for (let i = 0; i < userId.length; i++) {
    h ^= userId.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return list[(h >>> 0) % list.length];
}

/** 엔진에 넘기는 모양(engine.ts는 런타임 import가 없어서 run.ts가 이 함수로 만들어 book에 넣어요) */
export type EngineProfile = {
  sectors: readonly string[];
  weightAt: (seoulHour: number) => number;
  register: { polite: number; banmal: number; self: number };
};

export function engineProfileOf(list: readonly CrowdProfile[], userId: string): EngineProfile | null {
  const p = profileFrom(list, userId);
  if (!p) return null;
  return { sectors: p.sectors, weightAt: (h) => hourWeight(p, h), register: REGISTER_BY_AGE[p.age] };
}
