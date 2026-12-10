// 01 설정 창 글 시험. 돌리기: npm test (nest 폴더에서). 커밋 · 시각은 지어낸 값이에요.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ACCOUNT_KEYS, deployLabel, MARK_KEYS, MINE_PREFIX, seoulStamp, shortId } from "./settings.ts";

test("배포 한 줄", () => {
  assert.equal(deployLabel("production", "48d7d95abcdef", "2026-12-08T03:14:00Z"), "실서버 · 48d7d95 · 12/08 12:14 빌드");
  assert.equal(deployLabel("preview", "", ""), "미리보기");
  assert.equal(deployLabel(undefined, undefined, undefined), "내 컴퓨터");
});

test("서울 시각은 날을 넘겨요", () => {
  assert.equal(seoulStamp(Date.parse("2026-12-08T16:05:00Z")), "12/09 01:05");
});

test("아이디는 앞 8자", () => {
  assert.equal(shortId("1234567890abcdef"), "12345678");
  assert.equal(shortId(null), null);
});

test("기록 이름은 앱이 쓰는 이름과 같아요", async () => {
  const { readFileSync } = await import("node:fs");
  const src = ["lib/marks.ts", "components/ChatSheet.tsx", "components/FollowButton.tsx", "lib/nickname.ts", "lib/avatars.ts", "components/community/HostControls.tsx", "components/community/HostMenuScreens.tsx", "components/community/HostStars.tsx"]
    .map((f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8"))
    .join("\n");
  for (const k of [...MARK_KEYS, ...ACCOUNT_KEYS]) assert.ok(src.includes(`"${k}"`), k);
  assert.ok(src.includes(`\`${MINE_PREFIX}$`), MINE_PREFIX);
});

test("내 제재의 '언제까지'", async () => {
  const { sanctionUntilText } = await import("./settings.ts");
  assert.equal(sanctionUntilText("ban", "2999-12-31T00:00:00Z"), "영구");
  assert.equal(sanctionUntilText("suspend", "2999-12-31T00:00:00Z"), "운영자 확인 전까지");
  assert.equal(sanctionUntilText("mute", "2026-12-10T07:15:00Z"), "12/10 16:15까지");
  assert.equal(sanctionUntilText("week", "nope"), "");
});
