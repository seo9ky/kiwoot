# 키웃키웃 Kiwoot

[![check](https://github.com/seo9ky/kiwoot/actions/workflows/check.yml/badge.svg)](https://github.com/seo9ky/kiwoot/actions/workflows/check.yml)
[![Python](https://img.shields.io/badge/python-3.12%2B-blue)](pyproject.toml)
[![uv](https://img.shields.io/badge/deps-uv-6340ac)](https://docs.astral.sh/uv/)
[![Next.js](https://img.shields.io/badge/Next.js-16.5-black)](nest/)
[![Web](https://img.shields.io/badge/web-kiwoot.vercel.app-2ea44f)](https://kiwoot.vercel.app)

정부 발언이 나오면 24시간 열리는 '둥지'에서, 비슷한 과거 발언 뒤에 종목이 어떻게 움직였는지를 건수로 보고, 투표하고, 채팅하는 커뮤니티입니다.

- 키움디지털아카데미(KDA) 5기 팀 프로젝트 · 최종 리허설 12/9, 최종 발표 12/11
- 웹: https://kiwoot.vercel.app (휴대폰 화면 기준)
- 앞일을 말하지 않고, 있었던 일을 "○건 중 상승 ○ · 하락 ○ · 무반응 ○"으로만 보여 줍니다

> 이 저장소는 교육 과정의 팀 프로젝트이며 키움증권의 공식 서비스가 아닙니다. 시세는 키움 REST API로 받습니다. 키움증권 명칭 표기는 준법 검토 필요.
>
> 화면의 건수는 지난 사례를 센 것이며 투자 판단의 근거나 권유가 아닙니다. (가안 · 준법 검토 전)

---

## 둥지가 뭔가요?

둥지는 정부 발언 하나마다 영업일 기준 24시간 열리는 방입니다.
둥지에 들어오면 발언 요약과 관련 섹터의 종목 목록이 보이고, 종목마다 "과거에 비슷한 발언 뒤에 이 종목이 며칠 사이 어떻게 움직였는지"를 건수로 볼 수 있습니다. 이용자는 종목마다 오른다·내린다에 투표하고, 실시간으로 채팅합니다. 둥지가 닫히면 투표 결과와 채팅 기록만 남습니다.

## 키웃키웃은 이렇게 움직입니다

```
정부 발언(X 수집·기록)  →  둥지 리포트(분류·과거 반응 계산)  →  DB(Supabase)  →  둥지(웹)  ←  둥지 지킴이(채팅 판정)
```

계산은 미리 해서 DB에 넣어 두고, 웹은 넣어 둔 값을 읽기만 합니다. 채팅은 보내기 전에 둥지 지킴이가 판정합니다.

| 축 | 폴더 | 키 | 하는 일 |
| --- | --- | --- | --- |
| 1. 둥지 커뮤니티 | [`nest/`](nest/) | 웹에 넣는 값 | 둥지 화면, 투표, 실시간 채팅, 운영자 화면 |
| 2. 둥지 리포트 | [`report/`](report/) | 필요 (관리자 컴퓨터) | 발언 → 번역·요약·섹터 분류 → 비슷한 과거 발언 → 종목별 건수 |
| 3. 둥지 지킴이 | [`keeper/`](keeper/) | 판정 함수 토큰 | 증권 채팅용 관리·감독: 규칙 + 우리가 학습한 분류 모델 |

## 키웃키웃이 다른 점

1. **앞일을 말하지 않습니다**
   점수, 확률, 목표가, 매수 의견이 없습니다. 비슷한 과거 발언 뒤에 있었던 일을 건수로만 보여 줍니다.
2. **상승과 하락을 항상 함께 보여 줍니다**
   종목 줄마다 "○건 중 상승 ○ · 하락 ○ · 무반응 ○"이 함께 나옵니다. 등락률순 정렬도, 매수 버튼도 없습니다.
3. **숫자는 언어 모델이 아니라 코드가 셉니다**
   Claude API는 번역·요약·섹터 고르기만 합니다. 반응 판정(지수 대비 2일 누적 초과수익률, ±2.77σ)과 건수는 파이썬과 SQL이 계산하고, 손으로 계산한 값과 견주는 시험이 있습니다.
4. **채팅 원문은 밖으로 나가지 않습니다**
   채팅 판정은 규칙과 우리가 띄운 모델만 씁니다. 외부 API에 채팅을 보내지 않습니다.
5. **같은 날의 움직임은 한 번만 셉니다**
   같은 섹터·같은 기준일의 발언은 한 건으로 셉니다. 같은 이틀의 주가를 여러 번 세지 않으려는 것입니다.

## 30초 만에 써 보기

**① 웹에서 보기 (키 필요 없음)**

휴대폰이나 브라우저에서 https://kiwoot.vercel.app 을 엽니다.

**② 내 컴퓨터에서 웹 띄우기** (Node.js 22, `nest/.env.local` 필요 — [부록 A](#부록-a-env-만들기))

```bash
cd nest
npm install
npm run dev
```

http://localhost:3000 이 열립니다.

**③ 둥지 리포트 돌리기 (관리자 · 키 필요)**

```bash
uv sync
uv run python -m report.build --candidates
```

둥지를 열 만한 발언 목록이 번호와 건수로만 나옵니다. 원문은 찍지 않습니다.

## 무엇이 들어 있나

| 구성 | 내용 |
| --- | --- |
| [`nest/`](nest/) | Next.js 16.5 웹 앱 (App Router, TypeScript, Tailwind CSS 4). Vercel 프로젝트 `kiwoot-nest` |
| [`report/`](report/) | 발언 수집(X), 분류(Claude API), 비슷한 과거 발언 찾기, 반응 판정, 백테스트 점검, 키움 시세 받기 |
| [`keeper/`](keeper/) | 둥지 지킴이 학습(`train/`)과 판정 함수(`serve/`, Vercel 프로젝트 `kiwoot-keeper`) |
| [`supabase/`](supabase/) | DB 구조 변경 파일(`migrations/`)과 적용 순서 |
| [`scripts/`](scripts/) | 저장소 검사: 화면에 쓰지 않는 말, 비밀값, 둥지 지킴이 데이터 모양 |
| [`docs/`](docs/) | 팀원 안내, 정해진 것과 안 정해진 것([`decisions.md`](docs/decisions.md)) |
| [`CLAUDE.md`](CLAUDE.md) | 사람과 Claude가 같이 지키는 약속. 폴더마다 하나씩 더 있습니다 |
| [`pyproject.toml`](pyproject.toml), [`uv.lock`](uv.lock) | 파이썬 도구의 설치 목록과 고정 버전 |
| [`.env.example`](.env.example) | 환경 변수 이름표 (값은 비어 있음) |

섹터와 종목은 [`report/data/reference/`](report/data/reference/)의 섹터 DB(섹터 62개, 종목 1,505개)에서만 가져옵니다.

## 문의 안내

| 이런 내용이라면 | 여기로 |
| --- | --- |
| 팀원으로 처음 왔어요 | [`docs/start.md`](docs/start.md) (처음 따라 하기) |
| 버그, 예상과 다른 동작 | [GitHub Issues · 버그 신고](https://github.com/seo9ky/kiwoot/issues/new/choose) |
| 할 일 맡기기 | GitHub Issues · 작업 지시서 (관리자) |
| 키, 권한, DB 적용 | 관리자(석이)에게 직접. 이슈나 메신저에 키를 적지 않습니다 |
| 키움 API 사용법·명세 | [키움 REST API Q&A 게시판](https://openapi.kiwoom.com/board/Board0201View) |

---

# 상세 가이드

안녕하세요, 키웃키웃 팀입니다.

이 가이드를 위에서 아래로 따라 하면 **설치 → 검사 → 웹 띄우기 → 둥지 리포트 돌리기**까지 할 수 있습니다. macOS 기준입니다.
단계마다 누가 하는지 붙였습니다. **(누구나)** 는 키 없이 할 수 있고, **(관리자 · 키 필요)** 는 키를 가진 관리자(석이) 컴퓨터에서만 합니다. Claude Code 같은 AI 도구도 이 구분을 따릅니다([`CLAUDE.md`](CLAUDE.md) 3절).

## 시작하기 전에

- **키는 관리자 컴퓨터의 `.env` 하나에만 둡니다.** 키·토큰·비밀번호를 코드, 문서, 커밋, PR, 이슈, 대화에 적지 않습니다.
- **키움 API는 관리자가 IP를 등록한 컴퓨터에서만 부릅니다.** 다른 사람과 AI 도구는 수집 코드를 쓰기만 합니다.
- **`main`에 직접 올리지 않습니다.** 작업마다 새 가지 → PR → 관리자가 보고 합칩니다.
- 터미널에 명령을 붙여 넣을 때 줄 끝에 `# 설명`을 붙이지 않습니다. zsh가 설명을 명령의 일부로 읽습니다. 이 문서의 명령 블록에는 설명 줄을 넣지 않았습니다.

## 빠른 시작

이미 준비가 끝났다면 아래 순서만 따르면 됩니다. 자세한 설명은 이어지는 단계에 있습니다.

1. uv 설치 (처음 한 번)
2. 파이썬 패키지 설치
3. 검사
4. (관리자) 둥지 후보 보기

```bash
brew install uv
uv sync
python3 scripts/check_all.py
uv run python -m report.build --candidates
```

## 1단계: 저장소 받기 (누구나)

저장소는 비공개입니다. 관리자에게 GitHub 계정을 알려 초대를 받은 뒤 받습니다.

```bash
git clone https://github.com/seo9ky/kiwoot.git
cd kiwoot
```

Claude Code를 웹(claude.ai/code)에서 쓰는 팀원은 이 단계가 필요 없습니다. [`docs/start.md`](docs/start.md)를 따릅니다.

## 2단계: uv 설치 (누구나)

파이썬 도구는 [uv](https://docs.astral.sh/uv/)로 설치하고 실행합니다. 설치되어 있는지 확인합니다.

```bash
uv --version
```

버전이 나오지 않으면 설치합니다.

```bash
brew install uv
```

Homebrew를 쓰지 않으면 공식 스크립트로 설치합니다.

```bash
curl -LsSf https://astral.sh/uv/install.sh | sh
```

설치한 뒤 새 터미널을 엽니다.

## 3단계: 파이썬 패키지 설치 (누구나)

저장소 맨 위에서 실행합니다. `uv.lock`에 적힌 버전 그대로 `.venv`에 깔립니다(파이썬 3.12 이상).

```bash
uv sync
```

패키지를 더할 때는 [`pyproject.toml`](pyproject.toml)에 적고 `uv lock`으로 `uv.lock`을 다시 만들어 함께 올립니다. GitHub 검사가 두 파일이 맞는지 봅니다.

둥지 지킴이의 학습(`keeper/train/`)과 판정 함수(`keeper/serve/`)는 따로입니다. 각 폴더의 `requirements.txt`를 씁니다(GPU 노트북과 Vercel이 그 파일을 읽습니다).

## 4단계: `.env` 만들기 (관리자 · 키 필요)

[부록 A](#부록-a-env-만들기)를 따릅니다.

## 5단계: 검사와 시험 (누구나)

PR을 올리기 전에 돌립니다. GitHub에서도 같은 검사가 자동으로 돕니다.

```bash
python3 scripts/check_all.py
python3 -m unittest discover -s report/tests -t .
```

두 명령은 표준 라이브러리만 써서 uv 없이도 돕니다. 웹 검사는 `nest/` 폴더에서 돌립니다.

```bash
cd nest
npm run lint
npm run typecheck
npm test
```

## 6단계: 웹 띄우기 (누구나 · 값은 관리자)

```bash
cd nest
npm install
npm run dev
```

화면을 보려면 `nest/.env.local`에 `[웹]` 표시가 붙은 공개 값이 있어야 합니다. 채팅과 운영자 화면은 비밀 값도 필요해서 관리자 컴퓨터에서 확인합니다. 배포는 관리자가 Vercel에서 합니다.

## 7단계: 둥지 리포트 돌리기 (관리자 · 키 필요)

전체 순서와 명령은 [`report/CLAUDE.md`](report/CLAUDE.md)에 있습니다. 많이 쓰는 명령은 다음과 같습니다.

```bash
uv run python -m report.build --coverage
uv run python -m report.build --reactions
uv run python -m report.build --candidates
uv run python -m report.build --open 1234
```

- `--coverage`: 근거 수 점검 (DB에 쓰지 않음)
- `--reactions`: 과거 반응 판정을 계산해 DB에 넣음
- `--candidates`: 둥지를 열 만한 발언 목록 (DB에 쓰지 않음)
- `--open <발언 번호>`: 그 발언의 둥지를 24시간 열고 종목별 건수를 채움. 웹에 바로 보입니다

평일 장 마감 뒤(오후 4시 뒤)에는 하루 한 번 업데이트를 돌립니다. 새 일봉을 받고, 반응을 다시 계산하고, 열린 둥지를 다시 채웁니다.

```bash
uv run python -m report.update
```

맥에서 평일 16:30에 저절로 돌게 하려면 예약을 겁니다(관리자 컴퓨터, 한 번만). 풀 때는 `--uninstall`입니다.

```bash
uv run python -m report.schedule --install
```

## 부록 A: `.env` 만들기

키를 가진 관리자만 합니다. 저장소 맨 위에서 [`.env.example`](.env.example)을 복사합니다.

```bash
cp .env.example .env
```

- `.env`의 빈칸에 값을 채웁니다. `.env`는 `.gitignore`에 있어 저장소에 올라가지 않습니다.
- 파이썬 도구(`report/`)는 맨 위 `.env`를 읽습니다. 터미널에 이미 같은 이름의 값이 있으면 그 값을 먼저 씁니다.
- 웹은 `nest/.env.local`과 Vercel 환경 변수에서 읽습니다. `.env.example`에서 `[웹]` 표시가 붙은 이름을 그곳에 넣습니다.
- `NEXT_PUBLIC_`으로 시작하는 값만 브라우저에 나가도 됩니다. 나머지는 모두 비밀입니다.

## 부록 B: 자주 나는 오류

### `zsh: command not found: #` 또는 명령이 이상하게 동작함

- 명령 줄 끝이나 위에 붙인 `# 설명`을 zsh가 명령으로 읽었습니다. 설명을 지우고 명령만 붙여 넣습니다.

### `zsh: command not found: uv`

- [2단계](#2단계-uv-설치-누구나)로 uv를 설치하고 새 터미널을 엽니다.

### `VIRTUAL_ENV=… does not match the project environment path`

- conda 같은 다른 가상 환경이 켜져 있다는 경고입니다. uv는 저장소의 `.venv`를 쓰므로 무시해도 됩니다.

### `anthropic 패키지가 없어요` · `ModuleNotFoundError`

- 저장소 맨 위에서 `uv sync`를 돌린 뒤, 명령 앞에 `uv run`을 붙여 실행합니다.

### `… 값이 없어요. 석이가 저장소 맨 위 .env에 넣어요`

- `.env`에 그 이름의 값이 없습니다. 관리자가 [부록 A](#부록-a-env-만들기)대로 채웁니다. 다른 사람은 키를 구해 오지 않고 관리자에게 넘깁니다.

### Supabase `404` · `PGRST125`

- 주소가 잘못되었습니다. `NEXT_PUBLIC_SUPABASE_URL`에는 프로젝트 주소만 적습니다. 코드가 끝의 `/rest/v1/`와 `/`는 알아서 정리합니다.

### Supabase `403` · `42501`

- DB 권한이 없습니다. 필요한 DB 변경 파일이 아직 적용되지 않은 경우입니다. [`supabase/CLAUDE.md`](supabase/CLAUDE.md)의 적용 순서를 확인하고 관리자가 적용합니다.

### 키움 `한도 초과(429)` · `네트워크 오류(TimeoutError)`가 5번 계속돼요

- 코드가 쉬었다가 5번까지 다시 시도한 뒤 멈춘 것입니다. 잠시 뒤 같은 명령을 다시 돌리면 비어 있는 날짜만 이어서 받습니다.

## 부록 C: 보안 주의

- 키·토큰·비밀번호는 관리자 컴퓨터의 `.env`, `nest/.env.local`, Vercel 환경 변수에만 둡니다.
- 키를 화면 공유, 캡처, 메신저, 이슈, PR에 노출하지 않습니다. 버그 신고 양식에도 키를 지웠는지 확인하는 칸이 있습니다.
- 둥지 지킴이의 학습·평가 문장은 이슈, PR, 메신저, 문서에 옮겨 적지 않습니다. 건수와 번호로만 말합니다.
- 채팅 원문을 외부 API로 보내는 코드를 만들지 않습니다.
- DB 구조는 손으로 바꾸지 않고 [`supabase/migrations/`](supabase/migrations/)에 파일을 더합니다.

## 실행 순서 요약

1. `brew install uv`로 uv 설치
2. 저장소 맨 위에서 `uv sync`
3. (관리자) `cp .env.example .env` 후 값 채우기
4. (관리자) DB 변경 파일을 [`supabase/CLAUDE.md`](supabase/CLAUDE.md) 순서대로 적용
5. (관리자) 발언 넣기와 분류: `report/collect/`, `uv run python -m report.classify`
6. (관리자) 키움 일봉·지수·시가총액 받기: `uv run python -m report.kiwoom.load_daily --index`, `uv run python -m report.kiwoom.market_cap`
7. (관리자) 반응 계산: `uv run python -m report.build --reactions`
8. (관리자) 후보 보기와 둥지 열기: `uv run python -m report.build --candidates`, `--open <발언 번호>`
9. https://kiwoot.vercel.app 에서 둥지 확인
10. (관리자) 평일 장 마감 뒤 하루 한 번: `uv run python -m report.update`
