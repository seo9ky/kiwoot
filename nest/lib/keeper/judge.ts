import "server-only";

// 둥지 지킴이 2단계(분류 모델) 부르기. Vercel 프로젝트 kiwoot-keeper의 POST /judge.
// 주소와 토큰은 석이가 Vercel 환경 변수에 넣어요(KEEPER_ENDPOINT_URL, KEEPER_ENDPOINT_TOKEN).
// 채팅 원문은 우리가 띄운 판정 함수로만 보내요(외부 API로 보내지 않아요).

export type JudgeAnswer = {
  scores: Record<string, number>;
  flags: string[];
  ms: number;
};

// 판정을 기다리는 시간(17절 가안 0.3초). 넘으면 먼저 보내고, 늦게 온 답으로 나중에 가려요.
export const JUDGE_WAIT_MS = 300;
// 늦게 온 답을 기다리는 최대 시간(쉬다가 처음 부를 때는 몇 초 걸려요)
export const JUDGE_LATE_MS = 8000;

// 판정 함수를 깨워요. 한동안 부르지 않으면 판정 함수가 쉬고, 쉬다가 처음 부를 때는 0.3초를 넘겨
// 가상 채팅의 모델 판정이 빠졌어요(12/12, 6분 넘게 조용하다 나온 채팅 29줄 중 7줄).
// 채팅 원문이 아닌 정해 둔 문장 하나만 보내고, 답은 쓰지 않아요.
export const JUDGE_WARMUP_TEXT = "안녕하세요";

export async function warmJudge(): Promise<void> {
  if (!judgeConfigured()) return;
  await callJudge(JUDGE_WARMUP_TEXT, JUDGE_LATE_MS);
}

// 모델 판정으로 실제로 가릴지. 학습한 모델과 문턱값(model/thresholds.json)이 들어오기 전에는
// 점수만 기록하고 가리지 않아요. 켜려면 KEEPER_MODEL_ACTS=on (석이가 정해요).
export function modelActs(): boolean {
  return process.env.KEEPER_MODEL_ACTS === "on";
}

export function judgeConfigured(): boolean {
  return Boolean(
    process.env.KEEPER_ENDPOINT_URL && process.env.KEEPER_ENDPOINT_TOKEN,
  );
}

// 판정 함수를 불러요. 실패하면 null(규칙 단계 결과만으로 가요).
export async function callJudge(
  text: string,
  timeoutMs: number,
): Promise<JudgeAnswer | null> {
  const base = process.env.KEEPER_ENDPOINT_URL?.trim();
  const token = process.env.KEEPER_ENDPOINT_TOKEN?.trim();
  if (!base || !token) return null;

  const started = performance.now();
  try {
    const res = await fetch(new URL("/judge", base), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      scores?: Record<string, number>;
      flags?: string[];
    };
    return {
      scores: data.scores ?? {},
      flags: data.flags ?? [],
      ms: Math.round(performance.now() - started),
    };
  } catch {
    return null;
  }
}

// 모델이 걸어 낸 구분 → 벌점(가안: 보통 3)
export const MODEL_POINTS = 3;
