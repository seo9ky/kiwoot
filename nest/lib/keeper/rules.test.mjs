// 둥지 지킴이 0·1단계 규칙 시험. 돌리기: npm test (nest 폴더에서)
// 시험 문장은 규칙이 도는지 보려고 지어낸 짧은 글이에요(둥지 지킴이 학습·평가 문장이 아니에요).
// 전화번호·계좌는 실제로 쓰이지 않는 모양의 숫자예요.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyRules, composeJamo, compact } from "./rules.ts";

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

test("① 개인정보: 그 부분만 가림", () => {
  const r = applyRules("연락은 010-0000-1234 로 주세요");
  assert.equal(r.state, "partly_masked");
  assert.ok(!r.shownBody.includes("1234"));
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

test("② 바깥 주소: 허용 목록은 그대로", () => {
  for (const t of [
    "공시 원문 https://dart.fss.or.kr/dsaf001/main.do 보세요",
    "www.sec.gov/edgar 에 8-K 올라왔어요",
    "kind.krx.co.kr 에서 확인했어요",
    "정책 자료는 https://www.moef.go.kr/nw/a.do 에 있어요",
    "기사 https://www.yna.co.kr/view/AKR1 참고",
    "https://www.reuters.com/markets/ 보니까",
  ]) {
    const r = applyRules(t);
    assert.equal(r.state, "shown", `${t} → ${r.hits.map((h) => h.rule)}`);
  }
});

test("② 바깥 주소: 단축 주소는 차단", () => {
  for (const t of [
    "여기 보세요 bit.ly/abc123",
    "https://han.gl/xyz 들어가 봐요",
    "naver.me/AbCd 참고",
  ]) {
    const r = applyRules(t);
    assert.equal(r.state, "blocked", `${t} → ${r.hits.map((h) => h.rule)}`);
    assert.ok(rules(t).includes("short_link"));
    assert.equal(r.points, 3);
  }
});

test("② 바깥 주소: 그 밖의 주소는 주소만 가림, 벌점 없음", () => {
  const r = applyRules("이거 봤어요 https://example.com/a?b=1 진짜예요");
  assert.equal(r.state, "partly_masked");
  assert.equal(r.points, 0);
  assert.equal(r.shownBody, "이거 봤어요 *** 진짜예요");
  assert.deepEqual(rules("example.com에서 봤어요"), ["external_link"]);
  assert.equal(applyRules("example.com에서 봤어요").shownBody, "***에서 봤어요");
  // 허용 주소와 섞이면 허용 주소는 남기고 나머지만 가림
  const mix = applyRules("dart.fss.or.kr 말고 blog.example.net 보세요");
  assert.equal(mix.shownBody, "dart.fss.or.kr 말고 *** 보세요");
  // 허용 이름을 흉내 낸 주소는 가림
  assert.equal(applyRules("sec.gov.example.com").state, "partly_masked");
  assert.equal(applyRules("fakesec.gov").state, "partly_masked");
});

test("③ 투자 권유·매매 선동·허위정보 의심: 가린 채팅", () => {
  assert.deepEqual(cat("원금 보장! 수익 보장합니다"), ["investment_advice"]);
  assert.deepEqual(cat("9시에 다같이 사자"), ["incite"]);
  const r = applyRules("지인이 다니는데 다음 주 계약 확정이래");
  assert.equal(r.state, "hidden");
  assert.equal(r.points, 0); // 벌점 없이 가리고 사람이 봐요
  assert.deepEqual(cat("지인이 다니는데 다음 주 계약 확정이래"), ["rumor"]);
});

test("④ 욕설: 낱말만 가림, 기호를 끼워도 잡음", () => {
  const r = applyRules("아 ㅅㅂ 또 내리네");
  assert.equal(r.state, "partly_masked");
  assert.equal(r.shownBody, "아 ** 또 내리네"); // 가린 글자 수만큼 *
  assert.equal(applyRules("시.발 진짜").state, "partly_masked");
  assert.equal(applyRules("아ㅅㅂ").state, "partly_masked");
  assert.equal(applyRules("틀딱들은 몰라").state, "hidden");
});

test("④ 욕설: 비슷한 표기도 잡음", () => {
  for (const t of [
    "야 이 개새끼야",
    "야 이 개샛기야",
    "개쌔끼",
    "개세꺄",
    "개색히",
    "개새퀴",
    "씨빨",
    "쉬발",
    "빙신",
    "병싄",
    "지럴",
    "존니 웃기네",
  ]) {
    const r = applyRules(t);
    assert.equal(r.state, "partly_masked", t);
    assert.deepEqual(rules(t), ["profanity"], t);
  }
  assert.equal(applyRules("야 이 개샛기야").shownBody, "야 이 ***야");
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
