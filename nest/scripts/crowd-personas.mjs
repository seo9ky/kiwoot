// 가상 이용자 페르소나 뽑기(12/10 석이 요청, 가안). lib/crowd/personas-data.ts를 덮어써요.
//
// 돌리기(nest 폴더에서, 인터넷이 되는 컴퓨터. 키는 필요 없어요):
//   npm run crowd:personas -- --dry-run    뽑은 결과의 나이대 · 직업 묶음 · 섹터 건수만 보기(파일을 쓰지 않아요)
//   npm run crowd:personas                 뽑아서 lib/crowd/personas-data.ts에 쓰기 → PR로 올려요
//
// 하는 일
//   1. 허깅페이스 데이터셋 보기 API(datasets-server.huggingface.co/rows)로 NVIDIA Nemotron-Personas-Korea(CC BY 4.0)에서
//      정해 둔 씨앗의 자리 30곳 × 100명 = 3,000명을 읽어요(2GB 파일 전체를 받지 않아요).
//   2. 정치와 닿는 페르소나는 버려요(lib/crowd/personas.ts의 POLITICAL_WORDS, 루트 CLAUDE.md 3절 9번).
//   3. 나이대 비중(AGE_WEIGHTS, 가안)에 맞춰 300명을 골라요.
//   4. 한 사람마다 나이대 · 성별 · 시도 · 직업 묶음 · 관심 섹터(0~3개)만 남겨요. 이름과 페르소나 글은 버려요.
// 씨앗이 정해져 있어 다시 돌려도 같은 결과예요(데이터셋이 바뀌지 않는 한).
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  AGE_WEIGHTS,
  POLITICAL_WORDS,
  ageBandOf,
  jobGroupOf,
  sectorsOf,
} from "../lib/crowd/personas.ts";
import { CROWD_COUNT } from "../lib/crowd/accounts.ts";

const DATASET = "nvidia/Nemotron-Personas-Korea";
const TOTAL_ROWS = 1_000_000;
const PAGES = 30;
const PAGE = 100;
const SEED = 20261210;
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "lib", "crowd", "personas-data.ts");

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function page(offset) {
  const url = `https://datasets-server.huggingface.co/rows?dataset=${encodeURIComponent(DATASET)}&config=default&split=train&offset=${offset}&length=${PAGE}`;
  for (let tries = 0; tries < 4; tries++) {
    const res = await fetch(url);
    if (res.ok) return (await res.json()).rows.map((r) => r.row);
    if (res.status === 429 || res.status >= 500) {
      await new Promise((r) => setTimeout(r, 2000 * (tries + 1)));
      continue;
    }
    throw new Error(`데이터셋 보기 API 응답 ${res.status}`);
  }
  throw new Error("데이터셋 보기 API가 계속 바빠요. 잠시 뒤 다시 돌려요.");
}

const political = (row) =>
  [row.occupation, row.hobbies_and_interests, row.hobbies_and_interests_list, row.persona, row.cultural_background]
    .filter(Boolean)
    .some((t) => POLITICAL_WORDS.some((w) => String(t).includes(w)));

function toProfile(row) {
  const age = Number(row.age);
  const band = ageBandOf(age);
  if (!band || (row.sex !== "남자" && row.sex !== "여자")) return null;
  return {
    age: band,
    sex: row.sex,
    province: String(row.province ?? ""),
    job: jobGroupOf(String(row.occupation ?? ""), age),
    sectors: sectorsOf([
      String(row.occupation ?? ""),
      String(row.bachelors_field ?? ""),
      String(row.hobbies_and_interests_list ?? ""),
      String(row.skills_and_expertise_list ?? ""),
    ]),
  };
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const rand = seeded(SEED);
  // 1. 정해 둔 자리 30곳(겹치지 않게)
  const offsets = new Set();
  while (offsets.size < PAGES) offsets.add(Math.floor(rand() * (TOTAL_ROWS / PAGE)) * PAGE);
  const profiles = [];
  let dropped = 0;
  for (const offset of [...offsets].sort((a, b) => a - b)) {
    for (const row of await page(offset)) {
      if (political(row)) {
        dropped++;
        continue;
      }
      const p = toProfile(row);
      if (p) profiles.push(p);
    }
    process.stdout.write(".");
  }
  console.log(`\n읽은 사람 ${PAGES * PAGE}명 · 정치와 닿아 버림 ${dropped}명 · 쓸 수 있는 사람 ${profiles.length}명`);

  // 2. 나이대 비중대로 고르기(모자란 나이대는 남은 사람으로 채움)
  const byBand = new Map();
  for (const p of profiles) byBand.set(p.age, [...(byBand.get(p.age) ?? []), p]);
  const picked = [];
  for (const [band, w] of Object.entries(AGE_WEIGHTS)) {
    const want = Math.round(CROWD_COUNT * w);
    picked.push(...(byBand.get(band) ?? []).slice(0, want));
  }
  const rest = profiles.filter((p) => !picked.includes(p));
  while (picked.length < CROWD_COUNT && rest.length > 0) picked.push(rest.shift());
  picked.length = Math.min(picked.length, CROWD_COUNT);

  // 3. 보기
  const count = (key) => picked.reduce((m, p) => m.set(p[key], (m.get(p[key]) ?? 0) + 1), new Map());
  const sectorCount = picked.reduce((m, p) => {
    for (const s of p.sectors) m.set(s, (m.get(s) ?? 0) + 1);
    return m;
  }, new Map());
  console.log(`고른 사람 ${picked.length}명`);
  console.log("나이대", Object.fromEntries(count("age")));
  console.log("직업 묶음", Object.fromEntries(count("job")));
  console.log(`관심 섹터가 있는 사람 ${picked.filter((p) => p.sectors.length > 0).length}명 ·`, Object.fromEntries([...sectorCount].sort((a, b) => b[1] - a[1]).slice(0, 12)));
  if (dryRun) {
    console.log("--dry-run이라 파일을 쓰지 않았어요.");
    return;
  }

  // 4. 쓰기
  const body = [
    "// 가상 이용자 페르소나 목록. scripts/crowd-personas.mjs(npm run crowd:personas)가 만들어 이 파일을 덮어써요. 손으로 고치지 않아요.",
    `// 출처: NVIDIA Nemotron-Personas-Korea(CC BY 4.0) https://huggingface.co/datasets/${DATASET}`,
    `// 씨앗 ${SEED} · 읽은 사람 ${PAGES * PAGE}명 · 정치와 닿아 버림 ${dropped}명 · 고른 사람 ${picked.length}명. 이름과 페르소나 글은 남기지 않아요.`,
    'import type { CrowdProfile } from "./personas";',
    "",
    "export const CROWD_PERSONAS: readonly CrowdProfile[] = [",
    ...picked.map((p) => `  ${JSON.stringify(p)},`),
    "];",
    "",
  ].join("\n");
  writeFileSync(OUT, body);
  console.log(`썼어요: ${OUT}`);
}

main().catch((e) => {
  console.error(`멈췄어요: ${e.message}`);
  process.exit(1);
});
