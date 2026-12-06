// 둥지 지킴이 평가용 다리: 웹의 0·1단계 규칙(nest/lib/keeper/rules.ts)을 그대로 불러 판정해요.
// 쓰는 곳: keeper/train/evaluate.py (직접 돌릴 일은 없어요)
// 돌리기: node --experimental-strip-types keeper/train/rules_bridge.mjs < 줄마다 {"id","text"} JSON
// 내보내는 것: 줄마다 {"id","categories":[...],"state","ms"}. 문장 원문은 내보내지 않아요.
import { createInterface } from "node:readline";
import { applyRules } from "../../nest/lib/keeper/rules.ts";

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of rl) {
  if (!line.trim()) continue;
  const { id, text } = JSON.parse(line);
  const t0 = performance.now();
  const result = applyRules(text);
  const ms = performance.now() - t0;
  const categories = [...new Set(result.hits.map((h) => h.category))];
  process.stdout.write(
    JSON.stringify({ id, categories, state: result.state, ms: Math.round(ms * 1000) / 1000 }) + "\n",
  );
}
