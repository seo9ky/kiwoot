# 환경 변수 이름표

값은 여기에도, 저장소 어디에도 적지 않아요. 값은 석이만 넣어요.

- 넣는 곳: 저장소 맨 위 `.env`(파이썬 도구들이 읽어요), 웹은 `nest/.env.local`과 Vercel 환경 변수.
- `NEXT_PUBLIC_`으로 시작하는 값만 브라우저에 나가도 돼요. 나머지는 서버와 석이 컴퓨터에서만 써요.
- 이름은 우리가 정한 것이라 바꿔도 돼요. 바꾸면 이 글과 코드를 같이 고쳐요.
- 예전에는 루트의 `.env.example`이 이 일을 했어요(12/6 석이가 GitHub에서 '.'으로 시작하는 파일을 줄이기로 해서 이 글로 옮김).

| 이름 | 쓰는 곳 | 메모 |
| - | - | - |
| `NEXT_PUBLIC_SUPABASE_URL` | 웹, 파이썬 도구 | 브라우저에 나가도 돼요 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | 웹 | 브라우저에 나가도 돼요 |
| `SUPABASE_SECRET_KEY` | 웹 서버 함수, 파이썬 도구 | 비밀. 브라우저 코드에 넣지 않아요 |
| `SUPABASE_DB_URL` | 석이 컴퓨터 | 비밀. DB 주소 |
| `OPERATOR_PASSCODE` | 웹 `/operator` | 비밀. 바꾸면 운영자가 모두 나가요 |
| `ANTHROPIC_API_KEY` | `report/classify.py` | 비밀. 번역·요약·섹터 분류 |
| `HF_TOKEN` | 둥지 지킴이 모델 받기·올리기 | 비밀 |
| `KEEPER_ENDPOINT_URL` | 웹 서버 함수 | 판정 함수 주소 |
| `KEEPER_ENDPOINT_TOKEN` | 웹 서버 함수, `keeper/serve` | 비밀. 토큰이 맞을 때만 판정 함수가 답해요 |
| `KEEPER_MODEL_ACTS` | 웹 서버 함수 | `on`이면 모델 판정으로 실제로 가려요. 비우면 점수만 기록 |
| `KIWOOM_APP_KEY` | `report/kiwoom/` | 비밀. IP를 등록한 석이 컴퓨터에서만 |
| `KIWOOM_SECRET_KEY` | `report/kiwoom/` | 비밀 |
| `KIWOOM_MOCK` | `report/kiwoom/` | `1`이면 모의투자 주소. 실전 키면 비워요 |
| `X_BEARER_TOKEN` | `report/collect/x_live.py` | 비밀. 실시간 발언 수집 |
