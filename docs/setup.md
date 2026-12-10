# 개발 환경 준비

키웃키웃을 내 컴퓨터에서 돌리는 방법이에요. macOS 기준이에요.

단계마다 누가 하는지 붙였어요. **누구나**는 키 없이 할 수 있고, **관리자**(12/9부터 석이 · 도연 · 현수, 12/10부터 `star983055` · `swlee129-dev`도)는 키가 있는 관리자 컴퓨터에서만 해요. 관리자 일은 [`docs/admin-guide.md`](admin-guide.md)에 모았어요.

> 터미널에 명령을 붙여 넣을 때 줄 끝에 `# 설명`을 붙이지 마세요. zsh는 그것도 명령으로 읽어요.

## 1. 저장소 받기 · 누구나

저장소는 공개라 누구나 받을 수 있어요. 가지를 올리려면 석이에게 쓰기 권한 초대를 받아요.

```bash
git clone https://github.com/seo9ky/kiwoot.git
cd kiwoot
```

## 2. 파이썬 준비 · 누구나

파이썬 도구는 [uv](https://docs.astral.sh/uv/)로 설치하고 실행해요. `uv --version`으로 버전이 나오지 않으면 설치한 뒤 새 터미널을 열어요.

```bash
brew install uv
```

Homebrew가 없으면 공식 스크립트로 설치해요.

```bash
curl -LsSf https://astral.sh/uv/install.sh | sh
```

저장소 맨 위에서 패키지를 깔아요. `uv.lock`에 적힌 버전 그대로 `.venv`에 깔려요(파이썬 3.12 이상).

```bash
uv sync
```

- 패키지를 더할 때는 `pyproject.toml`에 적고 `uv lock`으로 `uv.lock`을 다시 만들어 함께 올려요. GitHub 검사가 두 파일이 맞는지 봐요.
- 둥지 지킴이의 학습(`keeper/train/`)과 판정 함수(`keeper/serve/`)는 각 폴더의 `requirements.txt`를 따로 써요.

## 3. 환경 변수 · 관리자

```bash
cp .env.example .env
```

- `.env`의 빈칸을 채워요. `.env`는 저장소에 올라가지 않아요.
- 파이썬 도구는 맨 위 `.env`를 읽어요. 터미널에 같은 이름의 값이 있으면 그 값을 먼저 써요.
- 웹은 `nest/.env.local`과 Vercel 환경 변수에서 읽어요. `.env.example`에서 `[웹]` 표시가 붙은 이름을 그곳에 넣어요.
- 브라우저에 나가도 되는 값은 `NEXT_PUBLIC_`으로 시작하는 것뿐이에요. 나머지는 모두 비밀이에요.

## 4. 검사 · 누구나

PR을 올리기 전에 돌려요. GitHub에서도 같은 검사가 돌아요.

```bash
python3 scripts/check_all.py
python3 -m unittest discover -s report/tests -t .
```

두 명령은 표준 라이브러리만 써서 uv 없이도 돌아요. 웹 검사는 `nest/`에서 돌려요.

```bash
cd nest
npm run lint
npm run typecheck
npm test
```

## 5. 웹 띄우기 · 누구나 (값은 관리자)

```bash
cd nest
npm install
npm run dev
```

http://localhost:3000 에서 열려요. 화면이 DB를 읽으려면 `nest/.env.local`에 `[웹]` 공개 값이 있어야 해요. 채팅과 운영자 화면은 비밀 값도 필요해서 관리자 컴퓨터에서 확인해요. 배포는 관리자가 Vercel에서 해요.

## 6. 둥지 리포트 돌리기 · 관리자

전체 순서와 명령은 [`report/CLAUDE.md`](../report/CLAUDE.md)에 있어요. 자주 쓰는 명령이에요.

```bash
uv run python -m report.build --coverage
uv run python -m report.build --reactions
uv run python -m report.build --candidates
uv run python -m report.build --open 1234
```

| 옵션 | 하는 일 |
| --- | --- |
| `--coverage` | 근거 수 점검 (DB에 쓰지 않음) |
| `--reactions` | 과거 반응을 계산해 DB에 넣음 |
| `--candidates` | 둥지를 열 만한 발언 목록 (DB에 쓰지 않음) |
| `--open <발언 번호>` | 그 발언의 둥지를 24시간 열고 종목별 건수를 채움. 웹에 바로 보여요 |

평일 장 마감 뒤(16시 이후)에는 하루 한 번 업데이트해요. 새 일봉을 받고, 반응을 다시 계산하고, 열린 둥지를 다시 채워요.

```bash
uv run python -m report.update
```

맥에서 평일 16:30에 저절로 돌게 하려면 한 번만 예약을 걸어요. 풀 때는 `--uninstall`이에요.

```bash
uv run python -m report.schedule --install
```

### 처음부터 끝까지

1. 저장소 맨 위에서 `uv sync`
2. `.env` 채우기
3. DB 변경 파일을 [`supabase/CLAUDE.md`](../supabase/CLAUDE.md)의 순서대로 적용
4. 발언 넣기와 분류: `report/collect/`, `uv run python -m report.classify`
5. 키움 일봉·지수·시가총액 받기: `uv run python -m report.kiwoom.load_daily --index`, `uv run python -m report.kiwoom.market_cap`
6. 반응 계산: `uv run python -m report.build --reactions`
7. 후보 보고 둥지 열기: `uv run python -m report.build --candidates`, `--open <발언 번호>`
8. https://kiwoot.vercel.app 에서 둥지 확인
9. 평일 장 마감 뒤 하루 한 번: `uv run python -m report.update`

## 자주 나는 오류

| 이런 오류가 나면 | 이렇게 해요 |
| --- | --- |
| `zsh: command not found: #` 또는 명령이 이상하게 돌아요 | 줄 끝의 `# 설명`을 지우고 명령만 붙여 넣어요 |
| `zsh: command not found: uv` | 2단계대로 uv를 설치하고 새 터미널을 열어요 |
| `VIRTUAL_ENV=… does not match the project environment path` | conda 같은 다른 가상 환경이 켜져 있다는 경고예요. uv는 저장소의 `.venv`를 쓰니 넘어가도 돼요 |
| `anthropic 패키지가 없어요` 또는 `ModuleNotFoundError` | 저장소 맨 위에서 `uv sync`를 돌리고, 명령 앞에 `uv run`을 붙여요 |
| `… 값이 없어요. 관리자가 저장소 맨 위 .env에 넣어요` | `.env`에 그 값이 없어요. 관리자가 3단계대로 채워요 |
| Supabase `404` · `PGRST125` | `NEXT_PUBLIC_SUPABASE_URL`에는 프로젝트 주소만 적어요. 끝의 `/rest/v1/`는 코드가 정리해요 |
| Supabase `403` · `42501` | 필요한 DB 변경 파일이 아직 적용되지 않았어요. [`supabase/CLAUDE.md`](../supabase/CLAUDE.md)의 순서를 보고 관리자가 적용해요 |
| 키움 `429` · 한도 초과 · `TimeoutError`가 5번 이어져요 | 5번 다시 시도한 뒤 멈춘 거예요. 잠시 뒤 같은 명령을 다시 돌리면 빠진 날짜만 이어서 받아요 |

## 지킬 것

- 키·토큰·비밀번호는 관리자 컴퓨터의 `.env`, `nest/.env.local`, Vercel 환경 변수에만 둬요. 화면 공유, 캡처, 메신저, 이슈, PR에 나오지 않게 해요.
- 키움 API는 관리자가 IP를 등록한 컴퓨터에서만 불러요.
- 둥지 지킴이의 학습·평가 문장은 어디에도 옮겨 적지 않아요. 건수와 번호로만 말해요.
- 채팅 원문을 외부 API로 보내는 코드를 만들지 않아요.
- DB 구조는 손으로 바꾸지 않고 [`supabase/migrations/`](../supabase/migrations/)에 파일을 더해요.
