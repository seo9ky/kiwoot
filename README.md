<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/kiwoot-logo-dark.svg">
  <img src="docs/assets/kiwoot-logo.svg" alt="키웃키웃" height="64">
</picture>

### 정부가 한마디 했다. 지금 사? 말아?

정부 발언이 나오면 키무새가 **둥지**를 열어요.<br>
비슷한 발언 뒤 주가가 어땠는지 보고, 오를지 내릴지 투표하고, 함께 이야기해요.

**[시연 보기 → kiwoot.vercel.app](https://kiwoot.vercel.app)**

키움디지털아카데미 5기 최종 프로젝트 · 팀 석별이원수<br>
이승원 · 김민석 · 박한별 · 박현수 · 이도연

[![Claude API](https://img.shields.io/badge/Claude_API-claude--opus--5--5-d97757?logo=anthropic&logoColor=white)](report/)
[![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?logo=nextdotjs&logoColor=white)](nest/)
[![React](https://img.shields.io/badge/React-19.3-149eca?logo=react&logoColor=white)](nest/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.3-38bdf8?logo=tailwindcss&logoColor=white)](nest/)
[![python](https://img.shields.io/badge/python-3.12%2B-3776ab?logo=python&logoColor=white)](pyproject.toml)
[![uv](https://img.shields.io/badge/deps-uv-6340ac?logo=uv&logoColor=white)](https://docs.astral.sh/uv/)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres_17_·_Seoul-3ecf8e?logo=supabase&logoColor=white)](supabase/)
[![Vercel](https://img.shields.io/badge/Vercel-icn1_Seoul-000000?logo=vercel&logoColor=white)](https://kiwoot.vercel.app)

<img src="docs/assets/kimusae-poses.png" alt="키무새 기본 그림과 동작 8가지: 인사, 걷기, 날기, 둥지에 앉기, 알 들기, 가리키기, 깜짝 점프, 졸기" width="720">

</div>

<br>

## 왜 만들었나요

<img src="docs/assets/readme/problem.png" alt="속보: 한국, 아세안·APEC 정상회의 참석차 출국. 관련 종목 주가가 출렁일 때, 여러분은 뭘 보고 판단하나요? 지금까지 인터넷 → 커뮤니티 → 나의 직감, 아니셨나요?" width="600">

정부 발언 하나에 관련 종목이 출렁여요. 그런데 판단할 거리는 뉴스, 커뮤니티의 소문, 나의 직감 정도예요.<br>
**"지난번 비슷한 발언 뒤에는 어땠는지"** 를 한곳에서 볼 수 있다면 어떨까요?

<img src="docs/assets/readme/solution.png" alt="키웃키웃: 지난번 비슷한 발언 뒤엔 어땠는지 키무새가 물어다 줘요. 둥지, 둥지 리포트, 둥지 지킴이" width="600">

| | 서비스 | 하는 일 |
| :-: | --- | --- |
| 🪺 | **둥지** | 정부 발언 하나에 24시간 투표·채팅방이 열려요 |
| 📊 | **둥지 리포트** | 비슷한 발언 뒤 상승·하락·무반응 건수를 보여 줘요 |
| 🛡️ | **둥지 지킴이** | 투자 권유·리딩 제공·개인정보 공유·욕설을 막아 줘요 |

키웃키웃은 **키움증권 영웅문S# 앱 안에 들어가는 커뮤니티 서비스**예요. 커뮤니티 탭 맨 위 카드 자리에 들어가고, 나머지 앱 화면은 그대로 둬요.

<br>

## 화면으로 보기

### 1. 둥지 피드

<img src="docs/assets/readme/screen-1-feed.png" alt="영웅문S# 커뮤니티 탭 맨 위에 둥지가 스토리로 떠요" width="600">

새 발언이 나오면 커뮤니티 탭 맨 위에 둥지가 스토리로 떠요. 말풍선에는 관련 섹터가, 원 아래에는 나라와 열린 시각이 보여요.

### 2. 둥지

<img src="docs/assets/readme/screen-2-nest.png" alt="키무새가 정리한 발언, 관련 종목, 실시간 채팅을 한 화면에서" width="600">

키무새가 발언을 한 줄로 정리하고(원문 링크를 늘 같이 둬요), 관련 종목을 시가총액순으로 보여 줘요. 아래 채팅 시트를 끌어 올리면 실시간 채팅이에요.

### 3. 둥지 리포트

<img src="docs/assets/readme/screen-3-report.png" alt="과거 시그널을 보고 오를지 내릴지 투표해요" width="600">

종목을 누르면 **과거 시그널**(비슷한 발언 뒤 하락·무반응·상승 건수)이 나와요. 투표는 종목마다 한 표이고, 투표한 뒤에야 다른 사람들의 비율이 보여요.

### 4. 둥지 지킴이

<img src="docs/assets/readme/screen-4-keeper.png" alt="키무새가 클린한 커뮤니티 환경을 만들어요" width="600">

위험한 채팅은 보내는 순간 가려지고, 어긴 사람은 채팅 금지·정지를 받아요. 조치가 맞지 않으면 바로 이의제기할 수 있어요.

### 5. 둥지 보관함

<img src="docs/assets/readme/screen-5-box.png" alt="둥지 보관함에서 지난 둥지를 다시 봐요" width="600">

24시간이 지나 닫힌 둥지는 보관함에 모여요. 과거 시그널과 투표 결과를 한눈에 보고, 검색·필터와 스크랩으로 다시 찾아요.

<br>

## 둥지의 24시간

```mermaid
flowchart LR
    A["📢 발언<br/>정부 계정에<br/>새 글"] --> B["🐦 정리<br/>키무새가 요약하고<br/>섹터 분류"]
    B --> C["🪺 열림<br/>커뮤니티 탭에<br/>스토리로"]
    C --> D["🗳️ 둥지 안<br/>리포트 · 투표 · 채팅"]
    D --> E["🔒 닫힘<br/>24시간 뒤<br/>보관함으로"]
```

1. **발언** · 정부 계정에 새 글이 올라오면 API로 모아요.
2. **정리** · 키무새가 발언을 요약하고 관련 섹터를 나눠요.
3. **열림** · 둥지가 열리고 커뮤니티 탭 맨 위에 스토리로 떠요.
4. **둥지 안** · 리포트를 보고 투표하고 이야기해요. 채팅창은 둥지 지킴이가 지켜요.
5. **닫힘** · 24시간이 지나면 닫히고, 투표 결과와 채팅 기록이 보관함에 남아요.

<br>

## 과거 시그널은 이렇게 세요

둥지에서 보여 주는 숫자는 한 가지예요.

> **비슷한 발언 ○건 중 상승 ○ · 하락 ○ · 무반응 ○**

- **비슷한 발언** · 섹터·주제·방향이 같은 예전 발언이에요. 5건이 안 되면 조건을 조금씩 넓혀 찾고, 그래도 모자라면 '근거 부족'이라고 적어요.
- **상승·하락·무반응** · 발언 뒤 이틀 동안 종목이 시장 지수보다 얼마나 더 움직였는지 봐요. 평소 흔들림(표준편차)의 2.77배를 넘으면 상승 또는 하락, 넘지 않으면 무반응이에요.
- 모든 숫자는 DB에서 SQL이 계산한 값이에요. 언어 모델이 만든 숫자는 화면에 쓰지 않아요.

<br>

## 지키는 원칙

| | |
| :-: | --- |
| ✋ | **주가를 점치지 않아요.** 예측·추천·확률·목표가 없이, 있었던 일만 건수로 보여 줘요. |
| ⚖️ | **상승과 하락을 늘 함께 보여 줘요.** 한쪽만 돋보이게 하지 않고, 오른 순서로 줄 세우지 않아요. |
| 🙅 | **매수 버튼이 없어요.** 판단은 이용자가 해요. |
| 🔐 | **채팅은 밖으로 나가지 않아요.** 채팅 판정은 규칙과 우리가 학습한 모델로만 해요. |

<br>

## 어떻게 돌아가나요

```mermaid
flowchart LR
    X["정부 발언 (X)"] --> R["둥지 리포트<br/>분류 · 과거 시그널 계산"]
    K["키움 시세"] --> R
    R --> DB[("Supabase")]
    DB --> N["둥지<br/>kiwoot.vercel.app"]
    N <--> G["둥지 지킴이<br/>채팅 판정"]
```

| 서비스 | 하는 일 | 폴더 |
| --- | --- | --- |
| 🪺 둥지 | 커뮤니티 탭 카드, 둥지 화면, 투표, 실시간 채팅, 보관함, 운영자 화면 | [`nest/`](nest/) |
| 📊 둥지 리포트 | 발언 수집과 분류, 비슷한 발언 찾기, 상승·하락 판정, 종목별 건수 | [`report/`](report/) |
| 🛡️ 둥지 지킴이 | 증권 채팅에 맞춘 관리·감독. 규칙과 직접 학습한 분류 모델 | [`keeper/`](keeper/) |

이용자가 만나는 것은 둥지예요. 둥지 리포트는 과거 시그널을 미리 계산해 DB에 넣고, 둥지 지킴이는 둥지의 채팅창을 지켜요.

| 영역 | 사용 |
| --- | --- |
| 웹 | Next.js 16.5, TypeScript, Tailwind CSS 4, Vercel |
| 데이터 | Supabase (Postgres, Realtime) |
| 분석 | Python 3.12, uv, Claude API, 키움 REST API, X API |
| 채팅 관리 | 규칙과 분류 모델 (ONNX Runtime, Vercel 함수) |

<br>

## 개발자용

<details>
<summary><b>폴더 구조</b></summary>

```text
kiwoot/
├── nest/       둥지 · Next.js 웹 앱
├── report/     둥지 리포트 · 수집, 분류, 과거 시그널 계산
├── keeper/     둥지 지킴이 · 모델 학습(train/)과 판정 함수(serve/)
├── supabase/   DB 구조 변경 파일
├── scripts/    저장소 검사 (화면 문구, 비밀값, 데이터 모양)
└── docs/       개발 환경 준비, 결정 기록
```

섹터와 종목은 [`report/data/reference/`](report/data/reference/)의 섹터 DB(섹터 62개, 종목 1,505개)에서만 가져와요.

</details>

<details>
<summary><b>내 컴퓨터에서 띄우기</b></summary>

```bash
cd nest
npm install
npm run dev
```

http://localhost:3000 에서 열려요(Node.js 22). DB를 읽으려면 `nest/.env.local`에 공개 값이 있어야 해요. 검사, 둥지 리포트 실행, 환경 변수는 [개발 환경 준비](docs/setup.md)에 있어요.

</details>

<details>
<summary><b>함께 일하는 방식</b></summary>

- 사람과 Claude Code가 같이 지키는 약속은 [`CLAUDE.md`](CLAUDE.md)에 있어요. 폴더마다 하나씩 더 있어요.
- 정해진 것과 아직 안 정해진 것은 [`docs/decisions.md`](docs/decisions.md)에 적어요.
- 작업마다 새 가지에서 일하고 PR로 합쳐요. 올리기 전에 `python3 scripts/check_all.py`로 검사해요.
- 키·토큰·비밀번호는 코드, 문서, 이슈 어디에도 적지 않아요.
- 버그나 이상한 동작은 [이슈](https://github.com/seo9ky/kiwoot/issues/new/choose)로 남겨 주세요.

</details>
