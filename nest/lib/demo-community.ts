// 시연용: 영웅문S# 커뮤니티 탭의 기존 영역(키웃키웃 카드 아래)에 넣는 값이에요.
// 피그마 04에 석이가 넣어 둔 글·숫자를 그대로 옮겼어요. 실제 시세·통계가 아니고, 키웃키웃이 계산한 값도 아니에요.
// 닉네임과 글은 지어낸 것이에요(피그마 표기: '지어낸 닉네임과 글', '가상 수치').

export const DEMO_CHAT_ROOMS = [
  {
    name: "SK하이닉스",
    logo: "skhynix" as const,
    people: "321명 참여중",
    rate: "+4.86%",
    price: "1,402,000원",
    nick: "새벽감자",
    message: "거래량이 엄청 붙네요",
  },
  {
    name: "삼성전자",
    logo: "samsung" as const,
    people: "158명 참여중",
    rate: "+3.61%",
    price: "208,250원",
    nick: "달빛고래",
    message: "오늘은 지켜보려고요",
  },
  {
    name: "삼성전기",
    logo: "samsung" as const,
    people: "69명 참여중",
    rate: "+0.94%",
    price: "1,070,000원",
    nick: "초록우산",
    message: "12시 발표 기다리는 중이에요",
  },
];

export const DEMO_DISCUSSIONS = [
  {
    author: "아침공시",
    profile: "default" as const,
    meta: "15시간 전 ·",
    tag: "#삼성전자",
    title: "장 시작 전 체크 세 가지",
    body: [
      "주주 여러분, 좋은 아침이에요.",
      "​",
      "오늘 볼 일정을 세 가지로 정리했어요. 개장 전 공시, 오후 지표 발표 시간, 이번 주 실적 발표 일정이에요.",
    ],
    likes: "128",
    comments: "37",
  },
  {
    author: "차트산책",
    profile: "sample" as const,
    meta: "18시간 전 ·",
    tag: "#SK하이닉스",
    title: "이번 주 일정 미리 보기",
    body: ["주주 여러분, 이번 주에 예정된 발표와 일정을 날짜순으로 모아 봤어요."],
    likes: "81",
    comments: "22",
  },
];

export const DEMO_RISING = [
  { rank: "1", name: "차트산책", profile: "sample" as const, followers: "팔로워 1,204" },
  { rank: "2", name: "배당일기", profile: "default" as const, followers: "팔로워 836" },
  { rank: "3", name: "시황메모", profile: "default" as const, followers: "팔로워 517" },
];

export const DEMO_TRADERS = [
  { name: "꾸준한수달", followers: "팔로워 1,049", pnl: "+128,450,000원", win: "62.50%", ratio: "1.80%" },
  { name: "느린거북", followers: "팔로워 742", pnl: "+96,120,000원", win: "58.33%", ratio: "1.65%" },
];

export const DEMO_PROFILES = [
  { name: "차트산책", profile: "sample" as const },
  { name: "원칙지키기", profile: "default" as const },
  { name: "한걸음씩", profile: "default" as const },
];
