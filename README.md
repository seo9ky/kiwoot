# 키웃키웃 Kiwoot

[![check](https://github.com/seo9ky/kiwoot/actions/workflows/check.yml/badge.svg)](https://github.com/seo9ky/kiwoot/actions/workflows/check.yml)
[![demo](https://img.shields.io/badge/demo-kiwoot.vercel.app-2ea44f?logo=vercel&logoColor=white)](https://kiwoot.vercel.app)
[![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?logo=nextdotjs&logoColor=white)](nest/)
[![React](https://img.shields.io/badge/React-19.3-149eca?logo=react&logoColor=white)](nest/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.3-38bdf8?logo=tailwindcss&logoColor=white)](nest/)
[![python](https://img.shields.io/badge/python-3.12%2B-3776ab?logo=python&logoColor=white)](pyproject.toml)
[![uv](https://img.shields.io/badge/deps-uv-6340ac?logo=uv&logoColor=white)](https://docs.astral.sh/uv/)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres_17_·_Seoul-3ecf8e?logo=supabase&logoColor=white)](supabase/)
[![Claude API](https://img.shields.io/badge/Claude_API-claude--opus--5--5-d97757?logo=anthropic&logoColor=white)](report/)
[![keeper model](https://img.shields.io/badge/keeper-KcELECTRA--small_·_ONNX-ffd21e?logo=huggingface&logoColor=black)](keeper/)
[![Vercel](https://img.shields.io/badge/Vercel-icn1_Seoul-000000?logo=vercel&logoColor=white)](https://kiwoot.vercel.app)
![final](https://img.shields.io/badge/final-2026--12--11-6e5cff)

**정부 발언이 나오면, 둥지가 열려요.**

키웃키웃은 키움증권 영웅문S# 앱의 커뮤니티 탭에 들어가는 서비스예요. 정부 발언 하나에 둥지 하나가 영업일 기준 24시간 동안 열리고, 같은 발언이 궁금한 사람들이 그 안에 모여요. 관련 종목이 예전에 비슷한 발언 뒤 어떻게 움직였는지 확인하고, 오를지 내릴지 투표하고, 실시간으로 이야기해요.

- 시연: https://kiwoot.vercel.app (휴대폰 화면 기준)
- 키움디지털아카데미(KDA) 5기 팀 프로젝트 · 최종 리허설 12/9 · 최종 발표 12/11

> 교육 과정에서 만든 팀 프로젝트예요. 키움증권의 공식 서비스가 아니며, 영웅문S# 안에 들어간다고 가정하고 만들었어요(명칭 표기는 준법 검토 필요). 화면의 건수는 지난 사례를 센 것일 뿐 투자 권유가 아니에요(가안 · 준법 검토 전).

## 둥지의 하루

1. **발언** · 정부 계정에 새 글이 올라오면 모아요.
2. **정리** · 키무새(키웃키웃의 AI 봇)가 발언을 번역하고 요약한 뒤 관련 섹터를 골라요.
3. **열림** · 둥지가 열리고, 커뮤니티 탭 맨 위 키웃키웃 카드에 동그라미로 나타나요.
4. **둥지 안** · 종목마다 지난 기록을 보고, 오른다·내린다에 한 표를 던지고, 실시간으로 채팅해요. 채팅은 둥지 지킴이가 지켜요.
5. **닫힘** · 24시간이 지나면 둥지가 닫히고 투표 결과와 채팅 기록이 남아요.

## 지난 기록을 세는 법

둥지에서 보여 주는 숫자는 한 가지예요.

> **비슷한 발언 ○건 중 상승 ○ · 하락 ○ · 무반응 ○**

- **비슷한 발언**: 섹터·주제·방향이 같은 예전 발언이에요. 5건이 안 되면 조건을 조금씩 넓혀 찾고, 그래도 모자라면 '근거 부족'이라고 적어요.
- **상승·하락**: 발언 뒤 이틀 동안 종목이 시장 지수보다 얼마나 더 움직였는지 봐요. 평소 흔들림(표준편차)의 2.77배를 넘으면 상승 또는 하락, 넘지 않으면 무반응이에요.
- **한 번씩만**: 같은 섹터에서 같은 날 나온 발언은 한 건으로 세요. 같은 이틀의 주가를 여러 번 세지 않으려는 거예요.

## 지키는 원칙

- **주가를 점치지 않아요.** 앞날을 말하는 숫자 없이, 있었던 일만 건수로 보여 줘요.
- **상승과 하락을 늘 함께 보여 줘요.** 한쪽만 돋보이게 하지 않고, 오른 순서로 줄 세우지 않고, 매수 버튼도 두지 않아요.
- **숫자는 코드가 세요.** Claude API는 번역·요약·섹터 고르기만 하고, 건수는 파이썬과 SQL이 계산해요.
- **채팅은 밖으로 나가지 않아요.** 채팅 판정은 규칙과 우리가 학습한 모델로만 해요.
- **투표와 기록은 섞지 않아요.** 투표 결과는 지난 기록 계산에 쓰지 않아요.

## 둥지와 그것을 받치는 두 서비스

```mermaid
flowchart LR
    X["정부 발언 (X)"] --> R["둥지 리포트<br/>분류 · 지난 기록 계산"]
    K["키움 시세"] --> R
    R --> DB[("Supabase")]
    DB --> N["둥지<br/>kiwoot.vercel.app"]
    N <--> G["둥지 지킴이<br/>채팅 판정"]
```

| 서비스 | 하는 일 | 폴더 |
| --- | --- | --- |
| 둥지 | 커뮤니티 탭 카드, 둥지 화면, 투표, 실시간 채팅, 운영자 화면 | [`nest/`](nest/) |
| 둥지 리포트 | 발언 수집과 분류, 비슷한 발언 찾기, 상승·하락 판정, 종목별 건수 | [`report/`](report/) |
| 둥지 지킴이 | 증권 채팅에 맞춘 관리·감독. 규칙과 직접 학습한 분류 모델 | [`keeper/`](keeper/) |

이용자가 만나는 것은 둥지예요. 둥지 리포트는 둥지에 보여 줄 지난 기록을 미리 계산해 DB에 넣고, 둥지 지킴이는 둥지의 채팅을 지켜요. 웹은 DB의 값을 읽기만 해요.

## 기술

| 영역 | 사용 |
| --- | --- |
| 웹 | Next.js 16.5, TypeScript, Tailwind CSS 4, Vercel |
| 데이터 | Supabase (Postgres, Realtime) |
| 분석 | Python 3.12, uv, Claude API, 키움 REST API, X API |
| 채팅 관리 | 규칙과 분류 모델 (ONNX Runtime, Vercel 함수) |

## 폴더

```text
kiwoot/
├── nest/       둥지 · Next.js 웹 앱
├── report/     둥지 리포트 · 수집, 분류, 지난 기록 계산
├── keeper/     둥지 지킴이 · 모델 학습(train/)과 판정 함수(serve/)
├── supabase/   DB 구조 변경 파일
├── scripts/    저장소 검사 (화면 문구, 비밀값, 데이터 모양)
└── docs/       개발 환경 준비, 결정 기록
```

섹터와 종목은 [`report/data/reference/`](report/data/reference/)의 섹터 DB(섹터 62개, 종목 1,505개)에서만 가져와요.

## 내 컴퓨터에서 보기

```bash
cd nest
npm install
npm run dev
```

http://localhost:3000 에서 열려요(Node.js 22). DB를 읽으려면 `nest/.env.local`에 공개 값이 있어야 해요. 검사, 둥지 리포트 실행, 환경 변수는 [개발 환경 준비](docs/setup.md)에 있어요.

## 함께 일하는 방식

- 사람과 Claude Code가 같이 지키는 약속은 [`CLAUDE.md`](CLAUDE.md)에 있어요. 폴더마다 하나씩 더 있어요.
- 정해진 것과 아직 안 정해진 것은 [`docs/decisions.md`](docs/decisions.md)에 적어요.
- 작업마다 새 가지에서 일하고 PR로 합쳐요. 키·토큰·비밀번호는 코드, 문서, 이슈 어디에도 적지 않아요.
- 버그나 이상한 동작은 [이슈](https://github.com/seo9ky/kiwoot/issues/new/choose)로 남겨 주세요. 키, 권한, DB 적용은 관리자에게 직접 말해요.
