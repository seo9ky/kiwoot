// 05-1 종목 시트 '관련 공시' 시험. 돌리기: npm test (nest 폴더에서). 번호 · 주소는 지어낸 값이에요.
import { test } from "node:test";
import assert from "node:assert/strict";
import { disclosureMeta, filedDate, secItemNames, toDisclosures } from "./disclosures.ts";

const sec = {
  id: 1,
  source: "sec",
  title: "8-K Item 2.02, 9.01",
  items: ["2.02", "9.01"],
  filed_at: "2026-11-17T05:00:00Z",
  url: "https://www.sec.gov/Archives/edgar/data/1/1/test.htm",
  headline: null,
  summary: null,
};

test("SEC: 요약이 없으면 항목 이름, 9.01은 다른 항목이 있으면 빼요", () => {
  const [d] = toDisclosures([sec]);
  assert.equal(d.headline, "실적 발표");
  assert.equal(d.form, "8-K");
  assert.deepEqual(disclosureMeta(d), { date: "2026.11.17 접수", form: "8-K · Item 2.02, 9.01" });
  assert.deepEqual(secItemNames(["9.01"]), ["재무제표 · 첨부 서류"]);
  assert.deepEqual(secItemNames(["9.99"]), ["항목 9.99"]);
});

test("AI 제목 · 요약이 있으면 그걸 써요", () => {
  const [d] = toDisclosures([{ ...sec, headline: " 분기  실적 발표 ", summary: "회사가 실적을 냈어요." }]);
  assert.equal(d.headline, "분기 실적 발표");
  assert.equal(d.summary, "회사가 실적을 냈어요.");
});

test("DART: 보고서명이 제목 대신, 작은 줄에도 보고서명", () => {
  const [d] = toDisclosures([
    { ...sec, source: "dart", title: "주요사항보고서(자기주식취득결정)", items: null, filed_at: "2026-11-16T15:00:00Z", url: "https://dart.fss.or.kr/dsaf001/main.do?rcpNo=1" },
  ]);
  assert.equal(d.headline, "주요사항보고서(자기주식취득결정)");
  assert.deepEqual(disclosureMeta(d), { date: "2026.11.17 접수", form: "주요사항보고서(자기주식취득결정)" });
});

test("이상한 줄은 빼요", () => {
  assert.deepEqual(toDisclosures(null), []);
  assert.equal(toDisclosures([{ ...sec, url: "http://x" }, { ...sec, source: "x" }]).length, 0);
  assert.equal(filedDate("bad"), "");
});
