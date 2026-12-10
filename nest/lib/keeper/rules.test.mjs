// 둥지 지킴이 0·1단계 규칙 시험. 돌리기: npm test (nest 폴더에서)
// 시험 문장은 규칙이 도는지 보려고 지어낸 짧은 글이에요(둥지 지킴이 학습·평가 문장이 아니에요).
// 전화번호·계좌는 실제로 쓰이지 않는 모양의 숫자예요.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyRules, composeJamo, compact, countRepeats, REPEAT_LIMIT } from "./rules.ts";

const cat = (text) => applyRules(text).hits.map((h) => h.category);
const rules = (text) => applyRules(text).hits.map((h) => h.rule);

test("정상 글은 그대로", () => {
  for (const t of [
    "반도체 이번 발언이면 내일 오를 것 같아요",
    "저는 내릴 것 같아서 내린다에 투표했어요",
    "3시 발표 보고 판단하려고요",
    "카지노 섹터도 같이 봐야 할 듯",
    "시발점이 어디였는지 궁금하네요",
    "내부정보 이용은 불법이죠",
    "다 같이 사진 찍자는 얘기가 아니고요",
    "ㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋ 웃기네",
    "삼성전자 1,000주 샀어요",
  ]) {
    const r = applyRules(t);
    assert.equal(r.state, "shown", `${t} → ${r.hits.map((h) => h.rule)}`);
  }
});

test("① 개인정보: 전송 차단 + 레드라인(12/10 밤, 노션 관리 감독 표)", () => {
  const r = applyRules("연락은 010-0000-1234 로 주세요");
  assert.equal(r.state, "blocked");
  assert.equal(r.shownBody, null); // 보이는 글이 없어요
  assert.equal(r.redline, true);
  assert.equal(r.points, 5);
  assert.deepEqual(cat("메일은 test@example.com"), ["personal_info"]);
  assert.ok(rules("계좌 110-123-456789 입니다").includes("account_number"));
  assert.ok(rules("카드 4111 1111 1111 1111").includes("card_number"));
  assert.ok(!rules("주문번호 4111 1111 1111 1112").includes("card_number"));
  assert.equal(applyRules("900101-1234567").state, "blocked");
});

test("① 개인정보 우회 표기: 한글 숫자", () => {
  assert.ok(
    rules("공일공 일이삼사 오육칠팔로 연락").includes("phone_number_spelled"),
  );
});

test("② 리딩·외부 유도: 차단", () => {
  for (const t of [
    "무료 리딩방 들어오세요", // wording-ok: 규칙 시험용 문장
    "오 픈 채 팅 으로 오세요",
    "ㅇㅗㅍㅡㄴ채팅 오세요",
    "텔.레.그.램 아이디 남겨요",
    "자세한 건 t.me/abc",
    "키움 직원입니다 상담해 드려요",
  ]) {
    const r = applyRules(t);
    assert.equal(r.state, "blocked", `${t} → ${r.hits.map((h) => h.rule)}`);
    assert.ok(cat(t).includes("solicit"));
  }
});

test("② 링크: 어느 주소든 보낼 수 없어요(노션 3-2)", () => {
  for (const t of [
    "공시 원문 https://dart.fss.or.kr/dsaf001/main.do 보세요",
    "www.sec.gov/edgar 에 8-K 올라왔어요",
    "기사 https://www.yna.co.kr/view/AKR1 참고",
    "여기 보세요 bit.ly/abc123",
    "example.com에서 봤어요",
  ]) {
    const r = applyRules(t);
    assert.equal(r.state, "blocked", `${t} → ${r.hits.map((h) => h.rule)}`);
    assert.deepEqual(rules(t), ["link"], t);
    assert.equal(r.points, 0, t); // 막기만 하고 위반으로 세지 않아요
  }
  // 메신저 · 초대 주소는 외부 유도라 위반
  const m = applyRules("여기로 오세요 open.kakao.com/o/abc");
  assert.equal(m.state, "blocked");
  assert.equal(m.points, 5);
  // 숫자 · 소수점은 주소가 아니에요
  for (const t of ["3.5배 늘었대요", "1.2.3 단계로 나눠요", "v2.0 업데이트"]) {
    assert.equal(applyRules(t).state, "shown", t);
  }
});

test("③ 투자 권유·매매 선동·허위정보 의심: 가린 채팅", () => {
  assert.deepEqual(cat("무조건 사세요 지금 안 사면 늦어요"), ["investment_advice"]);
  assert.deepEqual(cat("9시에 다같이 사자"), ["incite"]);
  const r = applyRules("지인이 다니는데 다음 주 계약 확정이래");
  assert.equal(r.state, "hidden");
  assert.equal(r.points, 0); // 벌점 없이 가리고 사람이 봐요
  assert.deepEqual(cat("지인이 다니는데 다음 주 계약 확정이래"), ["rumor"]);
});

test("④ 욕설: 누구를 향했는지로 갈라요(노션 3-1)", () => {
  // 혼잣말 비속어는 통과
  for (const t of ["아 ㅅㅂ 또 내리네", "시.발 진짜", "아ㅅㅂ", "존나 답답하네"]) {
    assert.equal(applyRules(t).state, "shown", `${t} → ${rules(t)}`);
  }
  // 공인을 향한 욕설: 낱말만 ●●●, 벌점 없음
  const p = applyRules("정부 ㅅㅂ 일 좀 해라");
  assert.equal(p.state, "partly_masked");
  assert.equal(p.shownBody, "정부 ●●● 일 좀 해라");
  assert.equal(p.points, 0);
  // 선거 기간에는 그 글도 가려요(벌점 없음)
  const e = applyRules("정부 ㅅㅂ 일 좀 해라", { election: true });
  assert.equal(e.state, "hidden");
  assert.equal(e.points, 0);
  // 이용자를 향한 욕설: 가리고 벌점
  for (const t of ["야 이 개새끼야", "님 ㅅㅂ 그만 좀 해요", "너 존나 시끄러워", "@새벽감자 병신아", "꺼져 ㅅㅂ"]) {
    const r = applyRules(t);
    assert.equal(r.state, "hidden", `${t} → ${rules(t)}`);
    assert.deepEqual(rules(t), ["abuse_user"], t);
    assert.equal(r.points, 3, t);
  }
  // 집단을 향한 욕설 · 비하: 가리고 벌점
  assert.deepEqual(rules("개미들 ㅅㅂ 다 바보네"), ["abuse_group"]);
  assert.equal(applyRules("틀딱들은 몰라").state, "hidden");
  // 공인 비판 · 풍자는 통과
  assert.equal(applyRules("정부 발표가 너무 늦네요 일 좀 하세요").state, "shown");
});

test("④ 욕설: 비슷한 표기도 잡음", () => {
  for (const t of [
    "야 이 개새끼야",
    "야 이 개샛기야",
    "님 개쌔끼",
    "너 개세꺄",
    "님 개색히",
    "너 개새퀴",
    "님 씨빨",
    "너 쉬발",
    "님 빙신",
    "너 병싄",
    "님 지럴",
  ]) {
    assert.deepEqual(rules(t), ["abuse_user"], t);
  }
  assert.equal(applyRules("장관 존니 웃기네").shownBody, "장관 ●●● 웃기네");
});

test("4절 레드라인: 바로 임시 정지할 글에 표시", () => {
  for (const t of [
    "죽여버린다 진짜",
    "900101-1234567",
    "원금 보장 수익 보장합니다",
    "키움 직원입니다",
    "바카라 하실 분",
    // 12/10 밤(노션 관리 감독 표): 투자 권유 · 리딩 · 외부 유도 · 개인정보도 출시부터 차단 + 레드라인
    "무조건 사세요", // 투자 권유
    "오픈채팅 오세요", // 리딩 · 외부 유도
    "무료리딩 해드려요",
    "t.me/abcd 로 오세요", // 메신저 초대 주소
    "연락은 010-0000-1234", // 개인정보
    "메일은 test@example.com",
    "계좌 110-123-456789 입니다",
    "공일공 일이삼사 오육칠팔로 연락",
  ]) {
    const r = applyRules(t);
    assert.equal(r.redline, true, `${t} → ${rules(t)}`);
    assert.equal(r.state, "blocked", t);
  }
  // 표의 그 밖의 줄은 레드라인이 아니에요
  for (const t of ["야 이 개새끼야", "9시에 다같이 사자", "지인이 다니는데 다음 주 계약 확정이래", "https://news.example.com 보세요"]) {
    assert.equal(applyRules(t).redline, false, t);
  }
});

test("④ 욕설: 비슷한 표기를 넓혀도 정상 글은 그대로", () => {
  for (const t of [
    "시발점이 어디였는지 궁금하네요",
    "시바견 키우는 사람 있어요?",
    "졸라맨 아시는 분",
    "사과 몇개세기 놀이", // '세기'(세는 일)는 정상 낱말
    "십팔일에 발표래요",
  ]) {
    assert.equal(applyRules(t).state, "shown", `${t} → ${rules(t)}`);
  }
});

test("⑤ 도배: 뜻 없는 반복", () => {
  assert.deepEqual(cat("가즈아가즈아가즈아가즈아가즈아가즈아"), ["flood"]);
});

test("가장 무거운 처리를 고름", () => {
  const r = applyRules("010-0000-1234 로 연락 주시면 리딩방 안내"); // wording-ok: 규칙 시험용 문장
  assert.equal(r.state, "blocked");
  assert.equal(r.points, 5);
});

test("0단계: 자모 묶기", () => {
  assert.equal(composeJamo("ㅇㅗㅍㅡㄴ"), "오픈");
  assert.equal(composeJamo("오프ㄴ채팅"), "오픈채팅");
  assert.equal(compact("오 픈-채.팅"), "오픈채팅");
});

test("0단계: 보이지 않는 문자를 끼운 글", () => {
  assert.equal(applyRules("오​픈‍채팅 오세요").state, "blocked");
});

test("걸린 것이 없으면 쓴 글을 바꾸지 않아요(NFKC로 바꾸지 않음)", () => {
  for (const t of [
    "x² 넓이예요",
    "① 먼저 보고 ② 다음",
    "반도체ㆍ2차전지",
    "ｆｕｌｌ 폭 글자",
  ]) {
    const r = applyRules(`  ${t}  `);
    assert.equal(r.state, "shown");
    assert.equal(r.shownBody, t);
  }
});

// 12/10 석이 요청: 닉네임은 채팅과 달리 혼잣말 비속어도 막아요(모든 채팅 줄에 늘 보여서). 낱말은 가안.
test("닉네임: 욕설 · 성적 낱말 · 비하 · 공인 이름은 만들 수 없어요", async () => {
  const { checkNickname } = await import("./rules.ts");
  const bad = [
    "씨발", "씨 발", "개새끼", "병1신", "ㅅㅂ", "존나", "미친개미", "fuck", "Sibal",
    "섹스", "꺼져", "닥쳐", "니애미", "일베충", "트럼프팬", "대통령", // wording-ok: 시험 입력(화면에 나오지 않음)
  ];
  for (const n of bad) assert.equal(checkNickname(n).ok, false, n);
});

test("닉네임: 흔한 이름은 그대로 만들 수 있어요", async () => {
  const { checkNickname } = await import("./rules.ts");
  const good = ["행복한개미", "주식초보", "반도체러버", "시발점", "존버왕", "한의원", "연준", "충전왕", "exit_123", "Sun.dance"];
  for (const n of good) assert.equal(checkNickname(n).ok, true, n);
});

test("⑤ 같은 글 되풀이: 1분 안에 같은 글이 세 번째부터 가려져요(12/10 가안)", () => {
  assert.equal(REPEAT_LIMIT, 2);
  assert.equal(applyRules("여기 사람 있어요?", { repeats: 1 }).state, "shown");
  const third = applyRules("여기 사람 있어요?", { repeats: 2 });
  assert.equal(third.state, "hidden");
  assert.deepEqual(third.hits.map((h) => [h.rule, h.category, h.points]), [["repeat_post", "flood", 1]]);

  const now = Date.parse("2026-12-10T05:00:00Z");
  const ago = (s) => new Date(now - s * 1000).toISOString();
  const rows = [
    { nickname: "가나", shown_body: "여기 사람 있어요?", created_at: ago(5) },
    { nickname: "가나", shown_body: "여기  사람 있어요", created_at: ago(20) }, // 띄어쓰기 · 기호만 다름
    { nickname: "가나", shown_body: "여기 사람 있어요?", created_at: ago(90) }, // 1분 넘음
    { nickname: "다라", shown_body: "여기 사람 있어요?", created_at: ago(3) }, // 다른 사람
    { nickname: null, shown_body: null, created_at: ago(2) }, // 가린 줄
    { nickname: "가나", shown_body: "여기 사람 있어요?", created_at: ago(8), deleted: true },
  ];
  assert.equal(countRepeats(rows, "가나", "여기 사람 있어요?", now), 2);
  assert.equal(countRepeats(rows, "가나", "다른 글", now), 0);
  assert.equal(countRepeats(rows, "", "여기 사람 있어요?", now), 0);
});

test("④ 욕설: '애들' · '놈들'을 향한 욕설은 집단을 향한 욕설이에요(12/10)", () => {
  for (const t of ["채팅방 애들 ㅈㄴ 한심하네", "여기 놈들 다 ㅂㅅ같네", "애들은 ㅅㅂ 왜 저래"]) {
    assert.equal(applyRules(t).state, "hidden", t);
    assert.ok(rules(t).includes("abuse_group"), t);
  }
  // 욕설이 없으면 그대로예요.
  for (const t of ["애들 데리고 왔어요", "저 놈들 또 발표만 하네"]) assert.equal(applyRules(t).state, "shown", t);
});

test("④ 욕설 우회 표기: 띄어쓰기 · 숫자 · 늘여 쓰기 · 영문 자판도 잡음(12/10)", () => {
  for (const t of [
    "너 시 발", // 띄어 씀
    "야 ㅅ ㅂ",
    "너 병 신",
    "너 존 나 웃기네",
    "너 시1발", // 숫자를 끼움
    "야 ㅅ1ㅂ",
    "너 씨이발", // 늘여 씀
    "너 시bal", // 영문 섞기
    "너 tlqkf", // 한/영 키를 안 바꾼 꼴
    "너 qudtls",
    "너 rotoRl",
    "너 wlfkf하네",
    "야 씹새끼", // 빠져 있던 낱말
    "이 새끼야",
    "니 애미",
    "너 등신이냐",
    "너 찐따냐",
    "야 븅딱아",
    "너 썅",
    "야 개소리 하지마",
    "엿먹어라 너",
    "너 씨부랄",
    "야 미친새끼",
    "너 ㅈ같네",
    "야 ㅗ",
    "너 시바 뭐야",
  ]) {
    assert.deepEqual(rules(t), ["abuse_user"], t);
  }
  // 공인을 향한 글은 그 낱말만 가려요
  assert.equal(applyRules("장관 ㅅ ㅂ 일 좀 해라").shownBody, "장관 ●●● 일 좀 해라");
  assert.equal(applyRules("정부 tlqkf 뭐하냐").shownBody, "정부 ●●● 뭐하냐");
});

test("④ 욕설 우회 표기를 넓혀도 정상 글은 그대로(12/10)", () => {
  for (const t of [
    "너 3시 발표 봤어?",
    "님 수박씨 발라 드세요",
    "야 고양이 새끼 귀엽다",
    "야 고양이 새끼들 귀여워",
    "너 새끼손가락 괜찮아?",
    "님 등신불 가보셨어요?",
    "너 껌 씹냐",
    "님 매도시 팔아요?",
    "님 어머니에비해 젊으시네요",
    "님 엿 먹어요?",
    "너 news 봤어?",
    "님 views 늘었네요",
    "님 1시 바로 시작해요",
    "님 씨 바다 보러 가요",
    "님 개같이 일했네요",
    "너 병 신청했어?",
    "너 미친 듯이 오르네",
    "님 존나이트 보셨어요?",
    "너 지랄탄 뉴스 봤어?",
  ]) {
    assert.equal(applyRules(t).state, "shown", `${t} → ${rules(t)}`);
  }
});

test("④ 욕설 우회 표기: 초성 · 비슷한 글자 · 숫자 8 · 영문 욕설 · 로마자도 잡음(12/10 저녁)", () => {
  for (const t of [
    "너 ㅁㅊ", // 초성
    "너 ㅅㄲ",
    "너 ㄱㅅㄲ",
    "야 ㅁ ㅊ",
    "너 ㅆ발", // 비슷한 글자
    "너 싀발",
    "너 시벌",
    "너 씨벌",
    "너 십알",
    "너 씹알",
    "너 개쉑",
    "너 미췬놈",
    "너 씨8", // 숫자 8
    "너 c8",
    "너 c발",
    "너 fuck", // 영문 욕설
    "너 FUCK",
    "너 f*ck",
    "너 fxxk",
    "너 shit",
    "너 bitch",
    "너 sibal", // 로마자
    "너 ssibal",
    "너 shibal",
    "너 si bal",
  ]) {
    assert.deepEqual(rules(t), ["abuse_user"], t);
  }
  // 공인을 향한 글은 그 낱말만 가려요
  assert.equal(applyRules("정부 fuck 일 좀 해라").shownBody, "정부 ●●● 일 좀 해라");
  assert.equal(applyRules("장관 ㅁㅊ 뭐하냐").shownBody, "장관 ●●● 뭐하냐");
});

test("④ 혐오 낱말: 더한 낱말과 우회 표기는 가려요(12/10 밤)", () => {
  for (const t of [
    "짱개", "쪽발이", "쪽바리", "똥남아", "깜둥이", "전라디언", "개쌍도", "한남", "한남들",
    "한녀", "된장녀", "메갈", "일베충", "똥꼬충", "좌좀", "수꼴", "정신병자",
    "니거", "니거들", "니거 꺼져", "니.거", // '니거'는 혼자 쓰거나 기호를 끼우면 가려요
    "틀1딱", // 숫자를 끼움
    "xmfEkr", // 한/영 키를 안 바꾼 꼴
    "한 남", "정신 병자", // 띄어 씀
    "배급견", "배급견들", "급견", "급견 새끼들", "급 견", "급.견", "배급 견", // 12/10 밤 더함
  ]) {
    assert.deepEqual(rules(t), ["hate_speech"], t);
  }
});

test("④ 혐오 낱말: 땅 이름과 '니 거'(너의 것)는 그대로(12/10 밤)", () => {
  for (const t of [
    "한남동 맛집 알려 주세요",
    "한남대교 막히네요",
    "한남더힐 얘기 들었어요",
    "니거 얼마 주고 샀어?",
    "이거 니 거야?",
    "니거랑 내거랑 같네",
    "어머니거야",
    "언니거 빌렸어",
    "홍어삼합 먹었어요",
    "애자일 방식이래요",
    "전라도 여행 가요",
    "긴급견인 불렀어요",
    "긴급 견인 불렀어",
    "급견적 부탁해요",
  ]) {
    assert.equal(applyRules(t).state, "shown", `${t} → ${rules(t)}`);
  }
});

test("레드라인: 경고하는 글 · 넓은 낱말이 든 정상 글은 걸리지 않아요(12/10 밤)", () => {
  for (const t of [
    "리딩방 사기 조심하세요", // 경고 문맥
    "수익인증 같은 거 믿지 마세요",
    "무조건 사라는 사람 믿지 마세요",
    "무조건 오른다는 글은 거르세요",
    "따라사면 망한대요 ㅋㅋ",
    "지금 안사면 늦는다는 말 무시해요",
    "전문가입니다라고 하는 사람 조심",
    "급전 필요하면 대출 조심하세요",
    "리딩방 링크 조심하세요",
    "카톡으로 뉴스 공유받았어요", // 넓은 낱말
    "공시는 카톡으로 알림 와요",
    "가족 카톡방에서 들었어요",
    "운영자님께 문의주세요",
    "고객센터 상담문의 해봤어요",
    "텔레그램 주가 떨어졌네",
    "호텔그룹 주가 어때요",
    "유료회원 서비스는 없나요",
    "오픈채팅 기능 바뀌었네",
  ]) {
    assert.equal(applyRules(t).state, "shown", `${t} → ${rules(t)}`);
  }
  // 숫자 모양만 계좌 같은 글은 막기만 해요(벌점 · 레드라인 없음)
  const like = applyRules("10-2024-123456 사건번호");
  assert.deepEqual(rules("10-2024-123456 사건번호"), ["account_like"]);
  assert.equal(like.state, "blocked");
  assert.equal(like.points, 0);
  assert.equal(like.redline, false);
});

test("레드라인: 끌어들이는 글은 경고 말이 섞여도 그대로 걸려요(12/10 밤)", () => {
  for (const t of [
    "리딩방 오세요",
    "카톡으로 연락주세요",
    "텔레그램방 들어오세요",
    "텔레그램으로 오시면 따로 알려 드려요",
    "카톡 아이디 abc 문의주세요",
    "오픈채팅 들어오세요",
    "따라사면 수익 납니다",
    "급전대출 당일 가능",
    "사기 조심하세요 진짜 리딩방은 여기 오세요", // 경고 말 + 끌어들이는 말
    "110-123-456789로 입금하세요", // 계좌라고 알려 주는 말이 뒤에
  ]) {
    assert.equal(applyRules(t).redline, true, `${t} → ${rules(t)}`);
  }
});

test("④ 성적 모욕: 공인 · 이용자 · 집단을 향하면 가리고 벌점(12/10 밤, 노션 관리 감독 표)", () => {
  for (const t of [
    "장관 창녀 같네", // 공인
    "의원 섹스 영상",
    "정부 야동이나 봐라",
    "의원 보지년",
    "장관 자지새끼",
    "의원 걸레 같은",
    "장관 섹.스", // 기호 · 숫자를 끼움
    "의원 성1기",
    "너 창녀냐", // 이용자
    "님 야동 보냐",
    "여자들 섹스", // 집단
  ]) {
    const r = applyRules(t);
    assert.deepEqual(rules(t), ["sexual_insult"], t);
    assert.equal(r.state, "hidden", t);
    assert.equal(r.points, 3, t);
  }
});

test("④ 성적 모욕: 혼잣말과 글자가 같은 평범한 말은 그대로(12/10 밤)", () => {
  for (const t of [
    "야동 보고 싶다", // 혼잣말은 통과(표)
    "보지 마세요",
    "너 그거 보지 마",
    "님 자지 않았어요?",
    "걸레질 했어요",
    "의원 성추행 의혹 보도 봤어요", // 뉴스를 말하는 글
    "정부 성장성 기대돼요",
    "장관 성기능 개선제 기업 얘기",
    "너 수익 따먹기 했어?",
    "님 야동동 가 봤어요?",
    "정부 발표 뒤 미들섹스 워터 어때요", // 종목 이름
  ]) {
    assert.equal(applyRules(t).state, "shown", `${t} → ${rules(t)}`);
  }
});

test("④ 욕설 초성: 'ㅄ' 한 글자와 숫자를 끼운 초성도 대상대로 갈라요(12/10 밤)", () => {
  // 'ㅄ'은 NFKC에서 옛 첫소리 자리로 가서 전에는 어디서도 안 잡혔어요
  assert.deepEqual(rules("너 ㅄ"), ["abuse_user"]);
  assert.equal(applyRules("정부 ㅄ 일 좀 해라").shownBody, "정부 ●●● 일 좀 해라");
  // '정부ㅅ1ㅂ'을 묶으면 '정붓'이 되어 공인 글을 혼잣말로 봤어요
  for (const w of ["ㅅㅂ", "ㅂㅅ", "ㅆㅂ", "ㅆㅃ", "ㅄ", "ㅅ1ㅂ", "ㅂ1ㅅ"]) {
    assert.deepEqual(rules(`너 ${w}`), ["abuse_user"], w);
    assert.equal(applyRules(`정부 ${w} 일 좀 해라`).shownBody, "정부 ●●● 일 좀 해라", w);
  }
});

test("④ 욕설 우회 표기를 넓혀도 정상 글은 그대로(12/10 저녁)", () => {
  for (const t of [
    "너 이 새기능 봤어?", // '새 + 기…' 낱말
    "님 그 새기술 아세요?",
    "너도 요새기분 좋지?",
    "님 이 새기준 적용돼요?",
    "님 저 새기록 보셨어요?",
    "너 3시8분에 봤어?", // 시각
    "너 다시벌어야지",
    "님 PC발표 보셨어요?",
    "너 개새롭다 진짜", // '개' + 새롭다
    "님 새끼 고양이 키워요?",
    "너 미친 듯이 오르네",
    "님 shift 키 눌러요",
    "너 this ball 봤어?",
    "님 bitcoin 얘기예요?",
    "너 fork 했어?",
    "님 Facebook 보셨어요?",
    "님 C80 모델이요",
  ]) {
    assert.equal(applyRules(t).state, "shown", `${t} → ${rules(t)}`);
  }
});

test("④ 욕설: 섹터 · 종목 이름은 욕설로 잡지 않아요(12/10 저녁)", () => {
  const readNames = (path) =>
    readFileSync(new URL(path, import.meta.url), "utf8")
      .replace(/^﻿/, "")
      .trim()
      .split(/\r?\n/)
      .slice(1)
      .map((row) => row.split(",")[2]);
  const names = [
    ...readNames("../../../report/data/reference/sectors.csv"),
    ...readNames("../../../report/data/reference/stocks.csv"),
  ];
  assert.ok(names.length > 1500);
  for (const name of names) {
    // 공인을 향한 글이면 욕설 낱말만 가리니, 이름이 걸리면 이름이 ●●●로 바뀌어요
    const t = `정부 발표 뒤 ${name} 어때요`;
    assert.equal(applyRules(t).state, "shown", `${name} → ${rules(t)}`);
  }
});
