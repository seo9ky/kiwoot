// 가상 이용자 페르소나 목록. scripts/crowd-personas.mjs(npm run crowd:personas)가 만들어 이 파일을 덮어써요. 손으로 고치지 않아요.
// 출처: NVIDIA Nemotron-Personas-Korea(CC BY 4.0) https://huggingface.co/datasets/nvidia/Nemotron-Personas-Korea
// 비어 있으면 활동 엔진은 예전처럼 무작위로 움직여요(lib/crowd/personas.ts).
import type { CrowdProfile } from "./personas";

export const CROWD_PERSONAS: readonly CrowdProfile[] = [];
