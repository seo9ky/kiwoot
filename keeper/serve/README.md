# keeper/serve — 둥지 지킴이 판정 함수와 12/7 시험

둥지 지킴이 모델을 따로 서버 없이 **Vercel 함수 안에서 CPU로** 돌릴 수 있는지 재는 묶음이에요. 맡은 사람은 석이예요.

이 폴더가 작은 Vercel 프로젝트 하나예요(Flask 앱). 웹(`nest/`, Vercel `kiwoot-nest`)과는 따로 둔 Vercel 프로젝트 `kiwoot-keeper`예요(12/6 확정).

## 가장 쉬운 길: VS Code의 Claude Code에게 맡기기

저장소 폴더를 VS Code로 열고, Claude Code 창에 아래를 그대로 붙여 넣어요.

```text
keeper/serve/README.md를 읽고 '①~③ 한 번에'를 해 줘.
- 저장소 맨 위에서 python3 keeper/serve/run_local_test.py 를 돌려. 처음엔 설치 때문에 오래 걸리니 시간 제한을 10분으로 잡아.
- 오류가 나면 원인을 찾아 고치고 다시 돌려. 고친 파일과 이유를 알려 줘.
- 끝나면 keeper/results/에 생긴 결과(.md)를 요약해 줘.
- ④ Vercel에 올리기는 내가 '계속'이라고 하기 전에는 하지 마. 토큰 값은 화면에 찍지 마.
```

④부터는 석이가 "계속"이라고 하면 Claude Code가 이 글의 ④~⑦을 따라 해요. Vercel 로그인은 석이가 브라우저에서 직접 해요.

## 재는 것과 통과 기준 (가안)

| 재는 것 | 어디서 보나 | 통과 기준(가안) |
| - | - | - |
| ① 함수 묶음의 크기 | Vercel 빌드 기록 | 500MB 한도 안(파이썬 함수) |
| ② 쉬다가 처음 부를 때 걸리는 시간 | `measure.py`의 '처음 요청' | 10초 안. 시연 전에 한 번 불러 깨워 둠 |
| ③ 채팅 한 줄의 판정 시간 | `measure.py`의 '서버 안(판정 전체)' | 95번째 값이 150ms 이하(목표 0.3초에서 웹 서버가 부르는 시간을 남긴 값) |

12/7 밤에 이 표를 보고 그대로 갈지 정해요. 안 되면 시연 시간에만 RunPod를 켜거나 석이 컴퓨터에서 이 앱을 띄워요.

## 파일

| 파일 | 하는 일 |
| - | - |
| `run_local_test.py` | ①~③을 한 번에: 가상 환경과 설치, 내보내기, 단위 시험, 내 컴퓨터에 띄워 재기, 결과 파일 쓰기 |
| `../train/export_onnx.py` | 모델을 받아 ONNX로 내보내고, 줄이고, 토큰 나누기가 같은지 보고, `model/`에 올릴 파일을 써요 |
| `app.py` | Vercel이 부르는 Flask 앱. `POST /judge`, `POST /warm`, `GET /health` |
| `keeper_runtime.py` | 모델과 토크나이저를 올리고 한 줄을 판정해요 |
| `measure.py` | 주소에 요청을 보내 ②와 ③을 재요. 토큰은 파일이나 환경 변수에서 읽고 화면에 찍지 않아요 |
| `vercel.json` | 지역(서울 `icn1`), 최대 실행 시간, 묶음에서 뺄 파일 |
| `model/` | 내보낸 모델 파일이 놓이는 곳 |
| `tests/` | 장난감 모델로 판정 함수와 `measure.py`를 시험해요(14개) |
| `../results/` | 시험 결과(.md, .json)가 쌓이는 곳. 저장소에 올려 팀이 같이 봐요 |

## 순서

### ①~③ 한 번에

저장소 맨 위 폴더에서:

```bash
python3 keeper/serve/run_local_test.py
```

- `keeper/.venv`(가상 환경)를 만들고 필요한 것을 깔아요. 처음 한 번은 몇 분 걸려요. `.venv`는 저장소에 올라가지 않아요. 맨 위 `.venv`는 uv(둥지 리포트)가 쓰고, `uv sync`가 목록에 없는 torch 등을 지우기 때문에 따로 둬요(12/6).
- 학습 전의 작은 모델(`beomi/KcELECTRA-small-v2022`)을 내려받아 ONNX로 바꾸고 8비트로 줄여요. 점수에는 뜻이 없고 크기와 속도만 봐요.
- 단위 시험을 돌리고, 판정 함수를 내 컴퓨터에 띄워 `measure.py`로 100번 재요. 이때 쓰는 토큰은 스크립트가 만들어 메모리에만 둬요.
- 결과는 `keeper/results/keeper-local-<날짜-시각>.md`와 `.json`에 써요.
- 이미 깔았으면 `--skip-install`, 내보낸 파일로 다시 재기만 하려면 `--skip-export`를 붙여요.

손으로 하나씩 하려면: `python3 -m venv keeper/.venv && source keeper/.venv/bin/activate` → `pip install -r keeper/train/requirements.txt -r keeper/serve/requirements.txt` → `python3 keeper/train/export_onnx.py` → `cd keeper/serve && python3 -m unittest discover -s tests` → 한 터미널에서 `KEEPER_ENDPOINT_TOKEN=local-test-only python3 -m flask --app app run -p 8787`, 다른 터미널에서 `KEEPER_ENDPOINT_TOKEN=local-test-only python3 measure.py http://127.0.0.1:8787`

### ④ Vercel에 올리기 (명령줄, 15분)

모두 **석이 컴퓨터에서** 해요. 토큰 값은 파일에만 두고 화면에 띄우지 않아요.

1. 토큰을 만들어 파일에 둬요(저장소 맨 위에서). `secrets/`는 저장소에 올라가지 않고, Claude Code도 읽지 못하게 막아 뒀어요.

   ```bash
   mkdir -p secrets
   python3 -c "import secrets; print(secrets.token_urlsafe(32))" > secrets/keeper_token
   ```

2. 이 폴더에서 Vercel에 로그인하고 새 프로젝트로 이어요. 로그인은 브라우저에서 석이가 해요. 프로젝트 이름은 `kiwoot-keeper`처럼 지어요.

   ```bash
   cd keeper/serve
   npx vercel@latest login
   npx vercel@latest link
   ```

3. 환경 변수 두 개를 넣어요. 토큰은 파일에서 바로 넣어서 화면에 나오지 않아요.

   ```bash
   npx vercel@latest env add KEEPER_ENDPOINT_TOKEN production < ../../secrets/keeper_token
   echo 1 | npx vercel@latest env add VERCEL_ANALYZE_BUILD_OUTPUT production
   ```

4. 배포해요. 끝나면 주소가 나와요. 지역은 `vercel.json`에 서울(`icn1`)로 적어 뒀어요.

   ```bash
   npx vercel@latest deploy --prod
   ```

   이 방법은 내 컴퓨터의 폴더를 그대로 올려서, 모델 파일을 깃허브에 먼저 올리지 않아도 돼요. 깃허브와 이어 두는 것은 시험 뒤에 정해요.

### ⑤ 재기

1. **묶음 크기**: 배포의 빌드 기록에서 함수 크기가 적힌 줄과 큰 파일 목록을 찾아요(`VERCEL_ANALYZE_BUILD_OUTPUT`).
2. **처음 부를 때와 한 줄 판정**: 배포가 끝난 직후에 바로 돌려요(이 폴더에서).

   ```bash
   python3 measure.py https://<배포 주소> --token-file ../../secrets/keeper_token --json-out ../results/keeper-vercel-첫번째.json
   ```

3. 한 번 더 돌려서 깨어 있을 때의 값을 봐요.
4. 15분쯤 쉬었다가 다시 돌려요. '처음 요청'이 다시 느려지면 그 사이에 함수가 내려간 것이에요. 얼마나 쉬면 내려가는지는 확인하지 못했어요.

### ⑥ 결과 적기

| 재는 것 | 값 | 메모 |
| - | - | - |
| 모델 크기: 줄이기 전 / 뒤 (MB) | | ①~③ 결과 파일 |
| 내 컴퓨터의 한 줄 시간: 모델만 / 판정 전체 (ms) | | ①~③ 결과 파일 |
| 줄이면서 달라진 점수(가장 큰 차이) | | ①~③ 결과 파일 |
| ① 함수 묶음 크기 (MB) | | 빌드 기록 |
| ② 처음 요청: 모델 올리기 / 왕복 (ms) | | `measure.py` |
| ③ 서버 안 판정 전체: 가운데 / 95번째 (ms) | | `measure.py` |
| 왕복: 가운데 / 95번째 (ms) | | `measure.py` |
| 쉬었다가 다시 불렀을 때 | | 몇 분 쉬었는지 |

### ⑦ 시연 전에

```bash
curl -X POST https://<배포 주소>/warm -H "Authorization: Bearer $(cat ../../secrets/keeper_token)"
```

## 안 될 때

| 이런 일이 생기면 | 이렇게 해요 |
| - | - |
| 파이썬이 옛것이라고 나와요 | 3.10 이상이 필요해요. conda나 python.org의 3.12로 다시 돌려요 |
| 모델을 올리다 'torch.load … v2.6' 오류 | torch가 2.6보다 옛것이에요. `keeper/.venv`를 지우고 다시 돌리거나 `pip install -U "torch>=2.6"` |
| ONNX로 내보내다 오류 | `export_onnx.py`가 옛 방식이 안 되면 새 방식(dynamo=True)으로 저절로 다시 해요. 둘 다 안 되면 오류 두 줄이 같이 나와요. Claude Code에 붙여 고치게 해요 |
| 토큰 나누기가 다르다고 나와요 | 판정 함수가 학습 때와 다르게 글을 나누는 것이에요. 그대로 올리지 말고 석이에게 알려요 |
| 줄이기(양자화) 오류 | `export_onnx.py --float`로 줄이지 않은 모델부터 재요 |
| Vercel이 앱을 못 찾아요 | 이 폴더에서 배포했는지, `requirements.txt`에 `flask`가 있는지, `app.py`에 `app`이 있는지 봐요 |
| 묶음이 너무 커요 | 빌드 기록의 큰 파일 목록을 봐요. 이 폴더 안에 `.venv`나 다른 큰 파일이 없는지 봐요 |
| 401, 503이 나와요 | 401은 토큰이 다름, 503은 서버에 토큰이 없거나 모델 파일이 없음 |
| 처음 요청이 끊겨요 | `vercel.json`의 `maxDuration`(지금 30초)을 늘려요 |
| 판정이 기준보다 느려요 | 줄인 모델인지, `--max-len`을 줄일 수 있는지 봐요. 그래도 느리면 예비(RunPod, 석이 컴퓨터) |

## 지킬 것

- 토큰은 `secrets/keeper_token` 파일과 Vercel 환경 변수에만 둬요. 화면, 커밋, 대화, 결과 파일에 적지 않아요.
- `measure.py`와 `export_onnx.py`의 시험 문장은 뜻이 평범한 문장이에요. 실제 채팅이나 학습·평가 문장을 넣지 않아요.
- 판정 함수는 채팅 원문을 기록에 남기지 않고, 답에도 넣지 않아요. 고칠 때도 이 약속을 지켜요.
- 이 폴더의 `requirements.txt`에 `torch`와 `transformers`를 넣지 않아요. 이 폴더 안에 가상 환경을 만들지 않아요(폴더의 파일이 모두 함수 묶음에 들어가요).

## 12/6에 확인한 것과 확인하지 못한 것

- **돌려 본 것**
  - 판정 함수와 `measure.py`의 시험 14개(장난감 모델과 가짜 토크나이저. Python 3.13, Flask 3.1, onnxruntime 1.29)
  - `run_local_test.py`의 띄우기·재기·결과 쓰기(장난감 모델로, 설치와 내보내기는 건너뜀)
  - **같은 구조의 모델로 잰 속도(06:00)**: `beomi/KcELECTRA-small-v2022`와 층·크기가 같은 모델을 무작위 값으로 직접 만들어 쟀어요(진짜 가중치가 아니라 판정 품질과는 무관, 계산량만 같음). 8비트 17.0MB, 64토큰 한 줄의 모델 계산이 CPU 1개로 석이 컴퓨터(리눅스 가상 환경, Apple 칩)에서 가운데 5.1ms·95번째 5.2ms, 클라우드 인텔 CPU에서 가운데 7.1ms·95번째 13.1ms. 줄이기 전(66.4MB)은 12.1ms와 18.6ms(가운데)
- **돌려 보지 못한 것**
  - `export_onnx.py` 전체와 진짜 토크나이저(작성한 환경에 PyTorch·tokenizers가 없고 설치가 막혀 있었어요)
  - Vercel 배포, 그 위에서의 묶음 크기와 처음 부를 때의 시간

## 시험 뒤에 정할 것

- 모델 파일을 저장소에 둘지, 배포할 때 내려받을지
- 0단계(전처리)와 1단계(규칙)를 `keeper_runtime.judge()` 앞에 붙이기(시제품의 파이썬 코드)
- 구분마다의 문턱값(`model/thresholds.json`)

## 근거 (12/6 확인)

- Flask 앱의 자리와 `app` 변수, 함수 설정(`functions`에 `app.py`), 파이썬 함수 묶음 500MB: Vercel 문서 'Deploy a Flask app on Vercel', 'Using the Python Runtime'
- 지역 설정(`regions`), 무료 요금제는 한 곳: Vercel 문서 'vercel.json'
- 빌드 기록에 함수 크기 찍기(`VERCEL_ANALYZE_BUILD_OUTPUT`): Vercel 안내 글 'Troubleshooting … 250 MB limit'
- 파일의 값을 환경 변수로 넣기(`vercel env add 이름 production < 파일`): Vercel 문서 'vercel env'
- `torch.onnx.export`의 기본이 2.9부터 `dynamo=True`, 2.15 문서에도 `dynamo=False`가 남아 있음, `external_data` 기본값: PyTorch 2.15 문서 'torch.onnx'
- transformers가 `.bin` 가중치를 읽을 때 torch 2.6 이상을 요구: transformers 변경 기록(#37785)과 관련 오류 안내
