# 팀원 안내 · 키웃키웃 개발 돕기

12/8부터 도연과 현수가 각자의 Claude Code로 키웃키웃 개발을 도와요. 이 글 하나만 읽어도 지금까지의 기획, 개발 상태, 쓰는 도구, 지킬 약속을 알 수 있게 모았어요.

- **기준 시각은 12/8 17:40이에요.** 그 뒤에 바뀐 것은 `git log --oneline origin/main`, `gh pr list`, 노션 '키웃키웃 개발 일지'에서 봐요.
- 이 글은 루트 `CLAUDE.md`를 대신하지 않아요. 둘이 다르면 `CLAUDE.md`를 따르고, 다른 곳을 석이에게 알려요.
- 작업할 폴더의 `CLAUDE.md`(`nest/` · `report/` · `supabase/`)도 꼭 읽어요. 폴더마다 자세한 규칙과 명령이 거기에 있어요.

> **Claude Code에게**: 사용자는 석이가 아니라 도연 또는 현수예요. 키가 필요한 실행, DB 적용, PR 합치기, 둥지 지킴이 데이터는 석이만 해요. 이런 일이 필요해지면 하지 말고 석이에게 보낼 메시지를 써 줘요. 기획서와 main이 다른 곳(4절)은 석이가 정하기 전까지 main을 따라요.

## 0. 시작하기

### 처음 한 번 (사람이 직접)

1. 저장소를 최신으로 받아요.

   ```bash
   git switch main
   git pull
   ```

2. git에 내 이름과 메일을 넣어요. 지금 `dongdong_e` 가지의 커밋은 작성자가 'unknown'으로 올라와요. 메일은 GitHub 설정 → Emails에 보이는 주소를 써요(메일 가리기를 켰다면 `…@users.noreply.github.com` 주소).

   ```bash
   git config user.name "내 GitHub 계정"
   git config user.email "GitHub에 등록한 메일"
   ```

3. Claude Code는 저장소 맨 위 폴더(`kiwoot/`)에서 열어요. 그래야 `CLAUDE.md`와 `.claude/settings.json`이 걸려요. 이 설정이 `.env` 읽기, 강제 push, main에 push를 막아 줘요.
4. PR을 Claude Code가 만들게 하려면 GitHub CLI(`gh`)를 깔고 로그인해요. 맥은 `brew install gh`, 윈도우는 `winget install GitHub.cli`로 깔고 `gh auth login`으로 로그인해요. `gh`가 없으면 GitHub 웹에서 내 가지를 고르고 'Compare & pull request'를 눌러 PR을 만들어요.
5. 윈도우에서는 `python3` 대신 `python`을 써요. 맥에서는 명령 줄 끝에 `# 설명`을 붙이지 않아요(zsh가 그것도 명령으로 읽어요).

### 첫 말 (Claude Code에 그대로 붙여 넣어요)

도연:

```text
docs/team-guide.md, CLAUDE.md, nest/CLAUDE.md를 끝까지 읽어 줘.
나는 도연(leedoyeon22)이고 둥지 화면(nest/)을 도와.
다 읽으면 짧게 알려 줘.
1) 내 가지(dongdong_e)와 main의 차이, PR을 열기 전에 할 일(team-guide.md 7절)
2) 오늘 할 만한 일 3개(team-guide.md 8절)
코드를 고치기 전에는 계획을 먼저 보여 줘.
```

현수:

```text
docs/team-guide.md, CLAUDE.md, report/CLAUDE.md, supabase/CLAUDE.md를 끝까지 읽어 줘.
나는 현수(hyeonsooPARK)이고 둥지 리포트(report/)를 도와.
다 읽으면 짧게 알려 줘.
1) PR #139가 main과 겹치거나 부딪히는 곳(team-guide.md 7절)
2) 석이가 정해야 하는 것과, 정하기 전에도 할 수 있는 일
3) 오늘 할 만한 일 3개(team-guide.md 8절)
코드를 고치기 전에는 계획을 먼저 보여 줘.
```

이어서 일할 때는 "team-guide.md 9절 순서대로 올려 줘"처럼 절 번호로 말하면 돼요.

## 1. 한눈에

### 키웃키웃

- 정부 발언이 나오면 그 발언의 '둥지'가 24시간 열려요. 이용자는 관련 섹터의 종목마다 "과거에 비슷한 발언 뒤에 주가가 어떻게 움직였는지"를 건수로 보고, 오른다 · 내린다에 투표하고, 실시간으로 채팅해요. AI 봇 '키무새'가 발언을 정리하고 채팅방을 관리해요.
- 키움증권 영웅문S# 앱 안에 들어가는 서비스예요. 커뮤니티 탭의 '키움증권알리미' 카드 자리에 키웃키웃 카드가 들어가고, 나머지 앱 화면은 그대로 둬요. 새 아이디어는 키웃키웃 화면 안에서 풀어요.
- 서비스 셋: **둥지**(화면 · 투표 · 채팅, `nest/`), **둥지 리포트**(발언 → 분류 → 비슷한 과거 발언 → 종목별 건수, `report/`), **둥지 지킴이**(증권 채팅 관리 · 감독 모델, `keeper/`). 둥지가 중심이고 나머지 둘이 받쳐요.
- 대표 주소: https://kiwoot.vercel.app (휴대폰 폭 화면)

### 일정

| 날 | 일 |
| - | - |
| 12/9 | 최종 리허설 |
| 12/11 | 최종 발표. 시연은 과거 발언을 다시 흘려 보내는 방식 |

남은 시간이 짧아요. 새 기능보다 시연 동선이 끊기지 않는 것이 먼저예요.

### 누가 무엇을 (12/8)

| 사람 | GitHub | 맡은 일 | 지금 가지 |
| - | - | - | - |
| 석이 | `seo9ky` | 전체 관리, 세 서비스 개발, 키가 필요한 실행, DB 적용, PR 합치기, 둥지 지킴이 데이터, 노션 개발 일지 | 작업마다 새 가지 |
| 도연 | `leedoyeon22` | 둥지 화면(`nest/`) 돕기 | `dongdong_e` (PR 없음) |
| 현수 | `hyeonsooPARK` | 둥지 리포트(`report/`) 돕기 | `hyeonsoo` → PR #139 (열림) |
| 발표 두 사람 | `star983055` · `swlee129-dev` | 발표. 코드는 쓰지 않아요 | - |

팀 전체의 역할은 기획서 10 Team에 있어요(3절).

### 지금 상태 (12/8 17:30, 실제 DB를 읽기만 해서 센 값)

| 무엇 | 상태 |
| - | - |
| 웹 | 01~14 화면, 커뮤니티 가입, 프로필 홈, 운영자 화면이 https://kiwoot.vercel.app 에 있어요 |
| 발언 | 1,390건(X 1,335 · 정책브리핑 11 · GovInfo 41 · 트루스소셜 3). 분류 1,387건, 섹터가 붙은 발언 351건 |
| 주가 · 반응 | 국내 종목 일봉 344,900줄(2025-06-02~2026-12-08), 과거 반응 10,757줄 |
| 둥지 | 7개. **지금 열린 둥지는 0개**(모두 닫혔거나 기간이 끝남). 종목 줄 385줄 |
| 채팅 · 투표 | 채팅 22건, 투표 8표, 프로필 18개(시험 · 시연용) |
| 공시 | 10,558건(DART · SEC 8-K), AI 요약 557건 |
| 둥지 지킴이 | 웹에서 규칙(0 · 1단계)이 돌아요. 판정 함수에는 학습 전 모델을 올려 크기와 속도만 쟀어요. 학습 문장과 평가 문장은 아직 0건이에요(석이가 평가 문장부터 써요) |

## 2. 꼭 지킬 것

원문은 루트 `CLAUDE.md` 3 · 4절이에요. 팀원 일에서 자주 걸리는 것만 모았어요.

1. **키는 석이만 다뤄요.** 키 · 토큰 · 비밀번호를 코드, 문서, 커밋, PR, 이슈, 대화에 적지 않아요. Claude는 `.env`, `.env.*`, `nest/.env.local`을 읽거나 만들지 않아요. 팀원에게는 키를 주지 않아요. 키가 필요한 실행(Claude API, DB에 쓰기, 키움, X · DART · SEC 수집)은 석이가 해요. 팀원 쪽 일은 코드와 가짜 응답(fixture) 시험까지예요.
2. **키움 API를 부르지 않아요.** 석이가 IP를 등록한 컴퓨터에서만 불러요.
3. **main에 직접 push하지 않아요.** 강제 push(`--force`, `-f`)도 하지 않아요. main에는 GitHub 보호 설정이 없어서, 쓰기 권한이 있으면 push가 그대로 들어가요. 그래서 더 조심해요. 합치기는 석이만 해요.
4. **DB는 손으로 바꾸지 않아요.** 팀원은 실제 DB(Supabase)에 연결하지 않아요. 구조를 바꿀 것이 있으면 `supabase/migrations/`에 새 파일을 더해 PR에 올리고, 적용은 석이가 해요.
   - 새 파일 이름의 시각은 main의 마지막 파일(`20261208140000`)보다 뒤여야 해요.
   - 이미 있는 테이블을 `create table`로 다시 만들지 않아요. `alter table`로 고쳐요. 이미 적용된 파일은 고치지 않아요.
   - 지우는 SQL(`drop`, `truncate`, 조건 없는 `delete`)이 있으면 PR 글 맨 위에 크게 적어요.
   - 새 테이블은 RLS를 켜고 GRANT를 같이 적어요(`supabase/CLAUDE.md`의 약속).
5. **종목코드 · 종목명 · 섹터는 기억으로 적지 않아요.** `report/data/reference/`의 섹터 DB 파일(섹터 62개, 종목 1,505개)에서만 가져와요.
6. **둥지 지킴이 문장은 석이가 다뤄요.** 학습 · 평가 문장을 옮겨 적지 않고, 팀원 세션은 `keeper/data/eval/`을 열지 않아요. 문장 이야기는 건수와 id로만 해요.
7. **채팅 원문을 밖으로 보내지 않아요.** Claude API를 포함해 외부 API로 채팅을 보내는 코드를 만들지 않아요.
8. **숫자를 지어내지 않아요.** 화면의 건수와 수익률은 DB에서 SQL이 계산한 값만 써요. 언어 모델이 만든 숫자는 화면에 쓰지 않아요. 시연용 가짜 값에는 '시연용' 표시를 남겨요.
9. **실존 인물의 발언을 지어내지 않아요.** 실존 인물의 그림 · 사진을 넣지 않고, 이용자의 정치 성향을 추정하거나 저장하지 않아요. 예외로 키무새 게시물의 한 줄 요약은 실제 게시물을 그 계정이 말하듯 1인칭 존댓말로 옮겨요. 이때도 원문에 없는 내용은 더하지 않고, 'AI 요약' 표시와 '원문 보기'를 늘 같이 둬요.
10. **화면 문구 원칙**
    - 예측, 추천, 확률, 점수, 목표가, 매수 의견을 말하지 않아요. 있었던 일을 건수로만 보여 줘요.
    - 상승과 하락을 늘 함께 보여 줘요: "○건 중 상승 ○ · 하락 ○ · 무반응 ○".
    - 등락률순 정렬과 매수 버튼이 없어요. 정렬은 시가총액순(기본) · 보유수량순 · 보유금액순이에요.
    - '정치인', '테마주', '대통령'을 쓰지 않아요('정부', '발언'은 써요). `scripts/check_wording.py`가 `nest/` 코드에서 잡아요.
    - 관리 · 감독 이름은 **채팅창 얼리기 · 채팅 금지 · 채팅 정지**, 가린 글은 **가린 채팅**, 그 닉네임 자리는 **가린 이용자**예요.
    - 키무새의 말은 정해 둔 문장 틀로만 해요.
    - 약관 · 동의 · 위험 안내 문구는 코드 주석과 `docs/decisions.md`에 '준법 검토 전'이라고 적어요. 화면에는 '준법 검토 전'도 '가안'도 쓰지 않아요.
11. **지우기 전에 물어요.** 파일 삭제, 데이터 덮어쓰기는 석이에게 먼저 확인해요.
12. **막히면 멈춰요.** 키 · 권한 · 네트워크 때문에 막히면 돌아가는 길을 찾지 말고 석이에게 보낼 메시지를 써요. 요청이 `CLAUDE.md`와 부딪힐 때도 멈추고 무엇이 부딪히는지 말해요.

## 3. 기획 요약

기준 문서는 노션 [최종 기획서 (키웃키웃 Kiwoot)](https://app.notion.com/p/42a74720974a818b99acfb7c35ae5252)예요. 기획은 더 바뀔 수 있어요. 일을 시작하기 전에 맡은 일과 닿는 절을 직접 읽어요.

| 절 | 담긴 것 | 특히 읽을 사람 |
| - | - | - |
| 00 Intro | 서비스 한 줄 소개 | 모두 |
| 01 Problem | 기업의 문제(리테일 1위지만 고객 기반이 흔들림), 시장의 문제(발언 · 정책에 바로 반응하지만 어떤 발언이 중요한지는 가려지지 않음), 사용자의 문제와 타깃, 기존 정보 제공의 한계 | 모두 |
| 02 Solution | 키웃키웃 = 둥지 + 둥지 리포트 + 둥지 지킴이, 대상과 범위, 원칙 | 모두 |
| 03 Service Demo | 사용자 여정, 시연 흐름(슬라이드 7~11), 화면 설계, 피드백 반영(UX) | 도연 |
| 04 Data | 확보 경로, 전처리, 품질 관리, 반응 판정(분석 기법) | 현수 |
| 05 Technology | 시스템 아키텍처, AI 구성, '빨리'의 목표, AI로 만든 것과 아닌 것 | 현수, 도연 |
| 06 Validation | 검증 지표와 결과(설문 결과는 아직 비어 있음) | 현수 |
| 07 Competitiveness | 레퍼런스별 비교, 키웃키웃만의 경쟁력 | - |
| 08 Risk Management | 둥지 지킴이(채팅 관리), 정치적 변질 리스크, 투기 조장 우려 대응 | 도연(화면 문구) |
| 09 Business Impact & Scalability | 왜 지금 키움에 필요한가, 기대효과와 측정 지표, 수익모델, 발전 방향 | - |
| 10 Team | 역할 분담, 함께 푼 문제, 협업 방식 | 모두 |
| Appendix | Q&A 대비(타깃, 비슷한 서비스, 발언과 주가, 2일 판정, 24시간, 투표 조작, 정치 성향 등), 법적 리스크별 대응 | 모두 |

기획서와 저장소에 같이 있는 핵심은 1절(한눈에)과 2절(꼭 지킬 것)에 옮겨 두었어요. 기획서의 04 · 05는 12/8에 고쳐져서 main과 다른 곳이 있어요(4절).

## 4. 기획서와 main이 다른 곳 (12/8 17시 확인)

기획서의 04 Data와 05 Technology는 12/8에 고쳐졌어요. main의 코드는 12/6에 정한 방식을 따르는 곳이 있어요. **석이가 정하기 전까지 main의 방식을 그대로 둬요.** 기획서 쪽으로 바꾸는 코드는 '가안'으로 PR에 올리고 석이의 결정을 기다려요. PR #139가 그런 PR이에요.

| 주제 | 기획서 | main |
| - | - | - |
| 비슷한 과거 발언 찾기 | 임베딩(BGE-M3) → BERTScore → Claude 확인 | 유형 라벨(인물 · 주제 · 방향 · 단계)과 섹터로 SQL 검색. 12/8 석이가 임베딩을 쓰기로 정함: SQL 거름 → BGE-M3 코사인 → Claude 확인, BERTScore는 빼고 유형 라벨은 대체 길(`docs/decisions.md`) |
| 주가 영향 판별 | 분류 1단계에서 시장과 상관있는 발언을 고름 | 따로 없음. 섹터가 0개면 둥지를 열지 않는 것으로 대신함 |
| 발언 묶기 | 같은 일을 다룬 발언을 한 이벤트로 묶음 | 같은 계정이 사흘 안에 거의 같은 글(90% 이상)을 올린 때만 분류를 맞춤 |
| 공시 연결 | 발언 전 최근 공시를 종류 · 시점으로 걸러 붙임 | 종목 시트 '관련 공시': 둥지가 닫힌 때까지 60일 안의 새 공시 3개와 AI 요약(12/8 석이 결정) |
| 리포트 글 | 언어 모델이 과거 패턴을 글로 요약 | 정해 둔 문장 틀과 건수만(키무새의 말은 정해 둔 틀로만) |
| 제재 이름 | 채팅 일시정지 · 영구정지 | 채팅 금지 · 채팅 정지(루트 `CLAUDE.md` 4절의 이름) |
| 닫힌 둥지 | 5일 동안 보여 줌 | 04 스토리 줄은 최근 5개, 08 둥지 보관함은 닫힌 둥지 모두 |
| 미국 종목 | 반응 판정 | 아직 계산하지 않음(미국 일봉 요청 미확인, 기준일 규칙 미정) |
| 분봉 교차 확인, D-5~D+5 그래프 | 있음 | 없음(분봉 요청 ka10080은 응답 모양 보기 도구에만 있음) |
| 둥지가 열리는 시간 | 영업일 기준 24시간 | 연 때부터 24시간(`now() + 24시간`, 가안) |

표에 없는 차이를 찾으면 코드부터 바꾸지 말고 석이에게 알려요.

## 5. main의 지금 모습

### 폴더

```text
kiwoot/
├── nest/       둥지 · Next.js 웹 앱
├── report/     둥지 리포트 · 수집, 분류, 지난 기록 계산(파이썬)
├── keeper/     둥지 지킴이 · 모델 학습(train/)과 판정 함수(serve/)
├── supabase/   DB 구조 변경 파일(migrations/)과 기준 데이터(seed/)
├── scripts/    저장소 검사(화면 문구, 비밀값, 데이터 모양), 문장 변환 도구
├── docs/       개발 환경 준비(setup.md), 결정 기록(decisions.md), 이 글
└── .claude/    Claude Code 설정(settings.json)과 명령(skills/)
```

### 둥지 (`nest/`)

- Next.js 16.5(App Router) + TypeScript + Tailwind CSS 4, Node.js 22. 이 Next.js는 예전 판과 다른 곳이 많아요. 코드를 쓰기 전에 `nest/node_modules/next/dist/docs/`의 해당 글을 먼저 읽어요(`nest/AGENTS.md`).
- 화면은 휴대폰 폭 하나예요(피그마 프레임 440×956 기준, 360px까지 넘치지 않게).

| 번호 | 화면 | 주소 |
| - | - | - |
| 01 · 02 · 03 | 휴대폰 홈 · 영웅문S# 로딩 · 영웅문S# 홈 | `/` · `/heroes/loading` · `/heroes` |
| 04 | 커뮤니티 탭(키웃키웃 카드, 둥지 스토리) | `/community` |
| 05 · 06 | 열린 둥지 · 실시간 채팅 | `/nest/[id]` |
| 05-1 · 05-2 | 종목 시트 · 투표(관련 공시는 과거 신호와 투표 사이) | `/nest/[id]` 안 |
| 07 | 닫힌 둥지(읽기만) | `/nest/[id]` |
| 08 · 09~13 | 둥지 보관함 · 조회 조건 | `/nests` (`/nests/closed`는 `/nests`로 보내요) |
| 가입 1~6 | 커뮤니티 가입 | `/join` |
| 가입 7 | 프로필 홈 | `/profile` |
| (피그마에 없음) | 운영자 화면(암호로 들어옴) | `/operator` |
| (리허설 도구) | 이 브라우저의 '들어가 봄' 표시 지우기 | `/reset-seen` |

- 자주 여는 파일
  - `app/`: 주소마다 화면 폴더. 채팅 보내기 서버 함수는 `app/nest/[id]/chat-actions.ts`
  - `components/`: `ChatSheet.tsx`(채팅 시트), `SignalBoard.tsx`(종목 목록), `NestPost.tsx`(키무새 게시물), `StockDisclosures.tsx`(관련 공시), `community/`(영웅문S# 화면 부품)
  - `lib/`: `room.ts`, `nests.ts`, `keeper/rules.ts`(둥지 지킴이 규칙), `keeper/judge.ts`(모델 부르기), `clock.ts`(서비스의 '지금'. 시간을 다루는 코드는 여기에 모아요), `*.test.mjs`(시험)
- 채팅 한 건이 가는 길: 보내기 → 서버 함수(로그인, 둥지가 열렸는지, 채팅 금지 · 정지, 얼림, 속도 확인) → 둥지 지킴이 판정(규칙 → 모델) → DB 함수 하나가 글 · 벌점 · 조치를 한 번에 저장 → 가린 뒤의 글만 Supabase Realtime Broadcast로 보내요. 화면은 채팅 테이블을 직접 읽거나 쓰지 않아요.
- 로그인은 시연용 익명 로그인이에요. 닉네임은 서버가 규칙으로 본 뒤에만 프로필이 돼요.
- 명령(`nest/`에서): `npm install`(처음 한 번), `npm run dev`(http://localhost:3000), `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`
- 팀원 컴퓨터에는 DB 값(`nest/.env.local`)이 없어서 DB를 읽는 화면은 제대로 나오지 않아요. 화면 모양과 시험으로 확인하고, 실제 데이터가 든 화면은 Vercel 미리보기나 석이에게 확인을 부탁해요(6절).
- 피그마와 일부러 다르게 한 곳(머리 줄 높이 44px, 줄 높이 `leading-[1.2]` 등)과 화면별 규칙은 `nest/CLAUDE.md`에 있어요.

### 둥지 리포트 (`report/`)

```text
수집(report/collect/) → 분류(classify.py, Claude API) → 비슷한 과거 발언(similar.py, SQL)
→ 과거 반응 판정(reaction.py) → 둥지 채우기(build.py) → 하루 한 번 갱신(update.py)
```

- **수집**: X(`x_live.py`, 팀 파일은 `x_file.py`), 정책브리핑(`policy_kr.py`), GovInfo 백악관 문서(`govinfo.py`), 트루스소셜(`truth_social.py`), 공시 DART(`dart.py`) · SEC 8-K(`sec_8k.py`). 원문은 고치지 않아요. `role`은 9월 30일(한국시간)까지 `base`(근거), 10월부터 `replay`(백테스트 점검 · 시연)예요.
- **분류**: Claude API(`claude-opus-5-5`)로 번역 · 제목 · 한 줄 요약 · 주제 · 단계 · 섹터 0~3개와 섹터마다 방향을 받아요. 답은 정해 둔 JSON 모양으로만 받고 코드가 다시 검사해요. 섹터가 0개면 그 발언으로는 둥지를 열지 않아요. 4,000자가 넘는 문서는 번역을 받지 않아요.
- **비슷한 과거 발언**: 유형 라벨(인물 · 주제 · 방향 · 단계)과 섹터가 같은 과거 발언을 SQL로 찾아요. 5건이 안 되면 단계 → 인물 → 주제 순으로 넓혀요(`match_level` 0~3). 섹터와 방향은 넓히지 않아요. 근거용 발언(`base`) 가운데 기준일이 앞선 것만 쓰고, 같은 섹터 · 유형 · 기준일의 발언은 한 건으로 세요. 12/8 석이가 임베딩을 쓰기로 정했어요: SQL로 거른 뒤 BGE-M3 코사인 순 후보를 Claude가 확인하고, 모자라면 이 유형 라벨 방식으로 넓혀요(PR #139를 고쳐 합친 뒤부터).
- **반응 판정**(기획서 04): 발언일과 다음 거래일의 2일 누적 초과수익률을 봐요. 추정 구간(발언 20거래일 전부터 그 앞 120거래일)의 σ로 ±2.77σ(1.96×√2×σ)를 넘으면 상승 · 하락, 아니면 무반응이에요. 쓸 수 있는 날이 80일 미만이면 근거 부족, 거래정지 · 상장 140거래일 미만은 제외예요. 가격은 수정주가예요. 이 규칙은 Claude가 임의로 바꾸지 않아요.
- **공시**: `disclosures` 테이블에 따로 두고, 신호 계산에는 쓰지 않아요. 종목 시트 '관련 공시'에만 써요. AI 요약(`disclosure_summary.py`)은 사실만, 숫자 없이 받아요.
- **그 밖**: 04 스토리 원 안 그림(`thumbnail.py`), 백테스트 점검(`backtest.py`, 화면과 DB에 쓰지 않음), 평일 16:30 예약 실행(`schedule.py`)
- **시험**: `python3 -m unittest discover -s report/tests -t .` (표준 라이브러리만 써서 uv 없이도 돌아요). 실제 시세와 원문은 저장소에 올리지 않고 지어낸 값으로 시험해요.
- 설치할 것이 생기면 `pyproject.toml`에 적고 `uv lock`으로 `uv.lock`을 다시 만들어요. 새 코드는 `report/CLAUDE.md`의 '코드 작성 약속'(설명 글 틀, 단계 주석, 오류 문구)을 따라요.
- `report/` 명령은 거의 다 키가 필요해요. `--dry-run`도 DB를 읽는 것이 많아요. 실제로 돌려 볼 것은 PR 글에 적으면 석이가 돌려요.

### 둥지 지킴이 (`keeper/`)

- 판정 단계: 0 전처리 → 1 규칙(`nest/lib/keeper/rules.ts`) → 2 분류 모델 → 사람(운영자 화면). 3단계 맥락 판단은 만들지 않아요(12/6).
- 2단계 모델은 `beomi/KcELECTRA-small-v2022`를 미세 조정하고, ONNX(8비트)로 바꿔 Vercel 함수 `kiwoot-keeper`(`keeper/serve/`) 안에서 CPU로 돌려요. 그래서 채팅이 우리 서버 밖으로 나가지 않아요.
- 구분 넷: `solicit` 리딩 · 외부 유도, `rumor` 허위정보 · 풍문, `incite` 투자 권유 · 매매 선동, `abuse` 욕설 · 혐오. 개인정보와 도배는 규칙이 맡아요. 기준서는 `keeper/LABELING.md`예요.
- 순서: 석이가 평가 문장을 먼저 씀 → 고정(`--freeze-eval`) → 학습 문장 초안(Claude가 쓰고 사람이 한 줄씩 확인) → 학습(`keeper/train/train.py`, 석이 컴퓨터) → 비교표(`keeper/train/evaluate.py`: 규칙만 · 일반 모델 · 특화 모델 · Claude API 기준선) → 웹에서 `KEEPER_MODEL_ACTS=on`
- Claude API는 채팅 밖에서만 써요: 기준서 점검, 학습 문장 초안, 비교표의 기준선(직접 만든 평가 문장으로만).
- 지금은 석이 일이에요. 고칠 것이 보이면 석이에게 말해요.

### DB (`supabase/`)

- 프로젝트 `kiwoot`(서울, Postgres 17, 무료 요금제: DB 0.5GB, 실시간 동시 접속 200)
- DB 변경 1~30번을 적용했어요. 번호는 `supabase/CLAUDE.md`의 적용 순서예요(migration 파일 28개와 seed 파일 2개). 마지막 30번은 `20261208140000_gov_sources_disclosures.sql`(12/8 15:08 적용)이에요.

| 묶음 | 테이블 |
| - | - |
| 기준 | `sectors`, `markets`, `stocks` |
| 발언 | `statements`, `statement_sectors` |
| 주가 · 반응 | `prices_daily`, `index_daily`, `reactions` |
| 둥지 | `nests`, `nest_sectors`, `nest_similar`, `nest_signals`, `nest_likes` |
| 참여 | `profiles`, `holdings`(시연용), `votes`, `chat_messages`, `chat_message_edits`, `chat_reports`, `chat_feeds`, `chat_feed_cancels` |
| 관리 · 감독 | `penalties`, `sanctions`, `nest_freezes` |
| 공시 | `disclosures` |

- 화면은 채팅 · 벌점 · 조치 테이블을 직접 읽지 않고 DB 함수로만 다뤄요(`post_chat()`, `chat_page()`, `cast_vote()`, `vote_tally()`, `stock_room_brief()`, `stock_disclosures()` 등).
- 신호에는 건수 칸만 있어요(점수 · 확률 칸 없음). 투표와 신호는 서로 읽지 않아요. 이용자의 성향을 담는 칸을 만들지 않아요.

### 검사

- `python3 scripts/check_all.py`: 화면 문구, 비밀값, 둥지 지킴이 데이터 모양, 검사 도구의 자체 시험을 한 번에 봐요. 문구 검사는 `nest/` 코드만 봐요(`.md`는 안 봐요).
- PR을 올리면 GitHub Actions `check`가 넷을 돌려요: 문구 · 비밀값 · 데이터 / 둥지 지킴이 판정 함수 / 둥지 리포트 계산 / 웹(lint · typecheck · test).
- 검사를 통과시키려고 검사 자체를 느슨하게 고치지 않아요.

## 6. 도구별 안내

### GitHub

- 저장소 `seo9ky/kiwoot`(비공개). 쓰기 권한: `seo9ky`(관리자), `leedoyeon22`, `hyeonsooPARK`, `star983055`, `swlee129-dev`
- PR → 검사 넷 → 석이가 'Squash and merge'로 합쳐요. PR 하나가 main의 커밋 하나가 되고, PR 제목이 커밋 제목이 돼요. 합친 가지는 저절로 지워져요.
- 이슈 틀: 작업 지시서(`.github/ISSUE_TEMPLATE/task.md`), 버그(`bug_report.yml`)
- Claude Code 명령: `/start-task <이슈 번호>`(작업 지시서로 시작), `/check`(검사 결과를 쉬운 말로), `/finish-task`(검사 → 커밋 → push → PR 글). `/new-task`는 석이용이에요.
- `.claude/settings.json`이 막는 것: `.env` 읽기, 강제 push, main에 push. 먼저 묻는 것: 평가 문장 고정, `rm -rf`, `supabase db`, `vercel`

### Supabase

- 프로젝트 `kiwoot`(id `nrcpneanjwpgpgodbunt`). 대시보드와 키는 석이만 써요.
- 팀원 컴퓨터와 Claude Code는 실제 DB에 연결하지 않아요. 팀원이 실제 DB를 읽게 할지는 아직 정하지 않았어요(`docs/decisions.md`). 테이블 모양은 `supabase/migrations/`의 파일을 읽어서 알아요.
- 적용 순서와 상태는 `supabase/CLAUDE.md`에 있어요.

### Vercel

- 팀 `seo9ky-team`(Pro). 프로젝트 둘:

| 프로젝트 | 무엇 | Root Directory |
| - | - | - |
| `kiwoot-nest` | 웹. 대표 주소 https://kiwoot.vercel.app | `nest` (함수 지역 서울 `icn1`) |
| `kiwoot-keeper` | 둥지 지킴이 판정 함수(Flask + onnxruntime) | `keeper/serve` |

- main에 합쳐지면 실제 주소에 배포돼요. 다른 가지를 push하면 웹 미리보기가 만들어지는데, `report/**` · `keeper/**` 가지는 웹을 만들지 않아요(`nest/vercel.json`). 12/8에 `hyeonsoo` 가지도 웹 미리보기를 만들었어요. 리포트 일은 `report/` 가지에서 해요.
- 미리보기 주소에는 Vercel 로그인 보호가 걸려 있어요. 팀원 계정으로 열리지 않으면 석이에게 화면 확인을 부탁해요.
- 환경 변수는 석이만 넣어요.

### Figma

- 파일: https://www.figma.com/design/qsnhg2CUrJ6sUKCxF7qARE/app?node-id=177-38338
- 화면 번호(01~14, 05-1 · 05-2 · 05-6 · 05-9, 가입 1~7)를 코드와 PR에서도 그대로 불러요.
- Claude Code에 Figma MCP가 연결돼 있으면 피그마 화면을 읽어 코드와 견줄 수 있어요.
- 키움 로고, 회사 로고, 공식 캐릭터, 실존 인물 그림은 새로 만들지 않아요. 석이가 준 파일만 써요.

### 구글폼 설문

- 문항은 노션 '설문조사 구글폼'에 있어요(버전 1 사용자용, 버전 2 현직자용): https://app.notion.com/p/42e74720974a8006acb5d24a47bd62ee
- 실제 폼(사용자용) 제목은 '정부가 한마디 했다. 지금 사? 말아?'이고, 시안 그림 5장을 보여 줘요. 그림 파일은 `nest/survey-assets` 가지의 `docs/survey/`에 있어요(main에는 없어요).
- 결과는 아직 기획서 06 Validation에 채우지 않았어요. 발표에 쓰는 숫자는 폼 응답에서 센 값만 써요. 폼 링크와 응답 시트는 석이에게 받아요.
- 둥지 지킴이 구분의 화면 이름은 설문에서 쓴 말과 맞춰요(`keeper/LABELING.md` 1절의 '화면 · 설문' 칸).

### 노션

| 페이지 | 무엇이 있나 |
| - | - |
| [최종 기획서 (키웃키웃 Kiwoot)](https://app.notion.com/p/42a74720974a818b99acfb7c35ae5252) | 기준 문서. 00 Intro ~ 10 Team, Q&A(3절에 요약) |
| [키웃키웃 개발 일지](https://app.notion.com/p/42d74720974a817eba87d67fc33d5a8d) | 지금 상태, 구조, 날짜별 기록 |
| [원문 보관 · 12/6 15:41까지](https://app.notion.com/p/42e74720974a812f95fbed0baa5c682b) | 저장소 글의 '노션 개발 페이지 N절'. 0절 세 서비스 계획, 15절 테이블, 17절 채팅과 둥지 지킴이, 18절 일하는 방식 |
| [설문조사 구글폼](https://app.notion.com/p/42e74720974a8006acb5d24a47bd62ee) | 설문 문항과 결과 정리 틀 |

- 개발 일지는 석이 쪽에서 PR을 합칠 때 고쳐요. 팀원은 PR 글에 무엇을 했는지 자세히 적어 주면 돼요. `/finish-task`의 노션 단계는 팀원 세션에서는 건너뛰어요(가안).
- 기획서와 저장소가 다르면 고치기 전에 석이에게 알려요.

### Claude API · Hugging Face

- Claude API는 석이 계정의 크레딧을 써요. 모델은 `claude-opus-5-5`예요. 지금 쓰는 곳: 발언 분류 · 번역 · 요약(`report/classify.py`), 원 안 그림(`report/thumbnail.py`), 공시 요약(`report/disclosure_summary.py`), 둥지 지킴이(채팅 밖 일만)
- 언어 모델이 필요한 일은 Claude API를 먼저 써요. 허깅페이스의 오픈소스 모델은 둥지 지킴이 2단계와 비슷한 발언 후보 찾기의 임베딩(BGE-M3)에만 써요(루트 `CLAUDE.md` 4절, 12/8).
- 팀원 코드는 Claude 응답을 가짜 응답으로 시험해요. 실제 호출은 석이가 해요.

## 7. 열려 있는 가지와 PR (12/8 17:40)

### `dongdong_e` · 도연 · PR 없음

- 한 일(커밋 6개, 파일 12개)
  - `/kimusae` 키무새 프로필 화면(새 주소)
  - 영웅문S# 화면을 누르면 반응하게(`nest/components/community/HostControls.tsx`): 종 아이콘 알림 켜고 끄기와 2초 안내, 새로 고침 돌기, 채팅 미리보기 → 종목방, 하트 · 스크랩, 내 계좌 눈 아이콘
  - 머리 줄 로고를 누르면 `/community`로
  - `nest/CLAUDE.md`에 설명 15줄
- main과 부딪히는 곳은 없어요(12/8 17시 확인). Vercel 미리보기 3번이 모두 잘 만들어졌어요.
- PR을 열기 전에
  1. git 이름과 메일을 넣어요(0절). 이미 올린 커밋의 'unknown'은 그대로 둬요. 고치려면 강제 push가 필요해서 하지 않아요.
  2. main을 받아요: `git fetch origin` → `git merge origin/main`
  3. 검사: `python3 scripts/check_all.py`, `nest/`에서 `npm run lint`, `npm run typecheck`, `npm test`
  4. PR 제목 예: `영웅문S# 화면 누르는 반응과 키무새 프로필 추가`. 글에 바꾼 화면의 피그마 번호를 적어요.
- 다음 일부터는 main에서 `nest/<짧은-영문>` 가지를 새로 만들어요. `dongdong_e`는 PR이 합쳐지면 저절로 지워져요.

### `hyeonsoo` → PR #139 · 현수 · 열림

- 한 일(커밋 1개, 파일 42개): 고친 기획서(04 · 05)에 맞춘 가안이에요.
  - 팀 파일 넣기: `report/collect/truth_file.py`, `policy_file.py`
  - 같은 일을 다룬 발언 묶기(`report/events.py`), 분류 1단계 주가 영향 판별(`report/classify.py`)
  - 의미 검색: 임베딩(BGE-M3, pgvector) → BERTScore → Claude 확인(`report/embed.py`, `report/semantic.py`, `match_level` 4)
  - 공시: `report/disclosure/`(DART · SEC 받기, 둥지 종목에 발언 전 최근 공시 하나 붙이기, Claude 풀이)
  - 둥지 리포트 글: `report/brief.py`(`nest_briefs`)
  - DB 변경 `supabase/migrations/20261208100000_report_events_similar_disclosures.sql`(적용 안 됨)
- 현수가 PR 글에 적은 대로, 12/6 결정('임베딩과 벡터 검색은 쓰지 않아요')과 루트 `CLAUDE.md` 4절('있었던 일을 건수로만', '키무새의 말은 정해 둔 문장 틀로만')과 부딪혀요. 그래서 **석이가 먼저 정해요.**
  1. 비슷한 발언 찾기에 임베딩을 쓸지 → **12/8 정함: 써요.** SQL로 같은 섹터 · 방향 · 앞선 기준일 · 이벤트 대표를 먼저 거르고(지금 PR은 방향을 파이썬에서 걸러요), BGE-M3 코사인 순 후보를 Claude가 확인해요. BERTScore 단계는 빼요. 문턱 값은 정답 세트로 정해요(`docs/decisions.md`)
  2. Claude가 쓰는 리포트 글과 공시 풀이를 화면에 낼지
  - 공시를 보여 주는 방식은 12/8에 석이가 이미 정했어요(`docs/decisions.md`): 종목 시트 '관련 공시'에 둥지가 닫힌 때까지 60일 안의 새 공시 3개. PR의 '발언 전 최근 공시 하나'는 이것과 달라요.
- **정하는 것과 상관없이 합치기 전에 고칠 것**
  1. **DB 변경 파일**: PR 파일의 시각(`20261208100000`)이 main의 30번(`20261208140000`, 12/8 15:08 적용)보다 앞이고, 이미 있는 `disclosures`를 다시 만들어요. main을 합친 뒤 30번보다 뒤 시각의 새 파일로 다시 써요. `disclosures`는 `alter table`로 필요한 칸만 더하고, `statements.source` 제약은 30번이 이미 `truth`를 더한 것 위에서 고쳐요.
  2. **main과 같은 일을 하는 코드**: main에 이미 들어간 #138(수집기 다섯), #140(종목 시트 관련 공시), #141(공시 요약 직책 표기), #144(긴 문서 번역 안 받음)와 겹쳐요. 같은 일을 하는 파일이 두 벌 생기지 않게 main 것을 쓰고, 다른 점만 더해요.

     | PR #139 | main에 이미 있는 것 |
     | - | - |
     | `report/disclosure/dart.py` · `sec.py` · `files.py` | `report/collect/dart.py` · `sec_8k.py` |
     | `report/disclosure/explain.py` | `report/disclosure_summary.py` |
     | `report/disclosure/link.py` | DB 함수 `stock_disclosures()`와 `nest/components/StockDisclosures.tsx` |
     | `report/collect/truth_file.py` · `policy_file.py`(팀 파일 넣기) | `truth_social.py` · `policy_kr.py` · `govinfo.py`(API로 받기). 파일 넣기는 main에 없어서 살릴 수 있어요 |

  3. **충돌 나는 파일**: `.env.example`, `report/classify.py`, `supabase/CLAUDE.md`
  4. **같은 발언이 두 번 들어가지 않게**: 파일 넣기와 API 수집이 같은 `source` · `source_ref`를 써야 해요. 정책브리핑(NewsItemId)과 GovInfo(packageId)는 main과 같아요. 트루스소셜도 게시물 번호가 같은지 실제 파일로 한 번 확인해요.
  5. **비용**: 팀 파일을 넣으면 발언이 크게 늘어요(PR의 `--dry-run`: 트루스소셜 5,257건, 정책 자료 3,591건). 분류에 드는 Claude API 비용이 커지니 넣을 범위를 석이와 먼저 정해요.
- 석이가 정한 뒤에는 큰 PR 하나보다 작게 나눠요. 예: ① 팀 파일 넣기 ② 발언 묶기 ③ 의미 검색. 다음 가지는 `report/<짧은-영문>`으로 만들어요.

### `nest/survey-assets` · 석이 · PR 없음

- 설문 시안 그림(`docs/survey/`)이 있는 가지예요.

## 8. 12/11까지 남은 일

| 서비스 | 남은 일 | 누가 |
| - | - | - |
| 둥지 | 시연 동선 점검, 시연에 쓸 둥지 열기(지금 열린 둥지 0개), `dongdong_e` 합치기 | 석이, 도연 |
| 둥지 리포트 | PR #139 방향 결정과 정리, 시연에 쓸 발언 고르기(`report.build --candidates`), 분류 안 된 발언 3건, 미국 종목(기준일 규칙 미정), 06 Validation에 넣을 백테스트 건수 | 석이, 현수 |
| 둥지 지킴이 | 평가 문장 → 고정 → 학습 초안 → 학습 → 비교표 → 모델 켜기 | 석이 |
| 공통 | 설문 결과를 기획서 06에 넣기, 12/9 리허설, 최종 오류 검증 | 모두 |

**팀원이 도울 수 있는 일 후보**예요. 석이가 고르거나 이슈로 줘요. 후보에 없는 일은 먼저 석이에게 물어요.

- 도연
  1. `dongdong_e` PR 올리기(7절)
  2. 시연 동선(01 → 03 → 04 → 05 → 05-1 · 05-2 → 06 → 07 · 08)을 피그마와 견주어 다른 곳 목록 만들기. 폭 360 · 390 · 440px에서 봐요. 고칠 것은 작은 PR로 나눠요.
  3. 화면 문구 점검: 2절 10번에 어긋나는 말, 상승 · 하락 중 한쪽만 보이거나 강조되는 곳
  4. 누르는 곳이 44px보다 작거나, 눌러도 반응이 없는 곳 찾기
- 현수
  1. PR #139를 main에 맞추기(7절 '정하는 것과 상관없이 합치기 전에 고칠 것')
  2. 석이가 정한 뒤 PR을 작게 나누기
  3. 06 Validation에 넣을 백테스트 표의 모양 제안(실행은 석이. 발표에서는 '맞힌 확률'로 말하지 않아요)
  4. 미국 종목의 기준일 규칙 초안을 글로 쓰기(코드 전에 석이 확인)

## 9. 일하는 순서

1. **가지 만들기**: main에서 새 가지를 만들어요.

   ```bash
   git switch main
   git pull
   git switch -c nest/bell-toast
   ```

   - 이름은 `<서비스>/<이슈 번호>-<짧은-영문>`이에요. 이슈가 없으면 번호를 빼요(예: `nest/bell-toast`, `report/12-truth-file`).
   - 웹(`nest/`)과 공통 폴더(`docs/`, `supabase/`, `scripts/`)를 고치면 `nest/`, 리포트 일은 `report/`예요.
   - 내 폴더 밖을 꼭 고쳐야 하면 PR 글에 무엇을 왜 고쳤는지 적어요.
2. **작게 만들고 자주 확인해요.**

   ```bash
   python3 scripts/check_all.py
   python3 -m unittest discover -s report/tests -t .
   ```

   웹은 `nest/`에서 `npm run lint`, `npm run typecheck`, `npm test`를 돌려요.
3. **커밋**: 파일을 골라 `git add 파일이름`으로 넣어요. `git add -A`, `git add .`, `git commit -a`는 쓰지 않아요(다른 변경이 섞여 들어가요).
   - 제목은 무엇을 했는지 한 줄로 쓰고 명사로 맺어요: 추가 · 구현 · 개선 · 수정 · 정리 · 제거 · 변경 · 기록. 예: `종 아이콘 알림 안내 추가`
   - 제목에 `[ ]` 말머리, 괄호 속 설명, 화살표, 내부 번호를 넣지 않아요. '~하기'처럼 말하듯 쓰지 않아요. 더 적을 것은 한 줄 띄고 본문에 써요.
   - Claude Code가 만든 커밋은 본문 끝에 `Co-Authored-By:` 줄이 붙어요. 그대로 둬요.
4. **push와 PR**: PR을 올릴 준비가 됐을 때 한 번에 push해요. `/finish-task`가 검사 → 커밋 → push → PR 글까지 도와줘요.
   - PR 제목도 커밋 제목과 같은 규칙이에요.
   - PR 글: 무엇을 했나 · 어떻게 확인했나 · 확인하지 못한 것 · 석이가 해야 할 일(키가 필요한 실행, DB 적용, 정할 것). 지우는 SQL이 있으면 맨 위에 적어요. 화면을 바꿨으면 피그마 화면 번호를 적어요.
5. **석이가 보고 합쳐요.** 고칠 것이 오면 같은 가지에 커밋을 더해 push해요. 강제 push는 하지 않아요.
6. **main이 앞서가면** merge로 받아요. rebase한 뒤 강제 push하지 않아요.

   ```bash
   git fetch origin
   git merge origin/main
   ```

7. **합쳐진 뒤**에는 main을 받고, 다음 일은 새 가지에서 해요.

둘이 같은 파일을 동시에 고치지 않게 나눠요. 도연은 `nest/`, 현수는 `report/`와 새 DB 변경 파일이에요. 함께 쓰는 파일(`docs/decisions.md`, `.env.example`, `pyproject.toml`, `uv.lock`, 루트 `CLAUDE.md`)을 고치면 PR 글에 적고, 크게 고칠 일은 석이에게 먼저 물어요.

## 10. 이름과 용어

서비스 이름은 한국어 **키웃키웃**, 영어 **Kiwoot**(첫 글자만 대문자)예요. 주소, 패키지, 코드 식별자, 브라우저 저장 키처럼 소문자만 쓰는 곳은 `kiwoot`이에요.

| 화면 · 기획의 말 | 코드 · DB의 말 |
| - | - |
| 둥지 · 둥지 리포트 · 둥지 지킴이 | Nest(`nest/`) · Nest Report(`report/`) · Nest Keeper(`keeper/`) |
| 발언 | statement (`statements`) |
| 섹터 / 종목 | sector / stock (`sectors`, `stocks`) |
| 과거 반응 | reaction: `up` · `down` · `none` · `insufficient`(근거 부족) · `excluded`(제외) |
| 신호(종목별 건수) | `nest_signals`: `cases`, `up_count`, `down_count`, `none_count` |
| 넓혀 찾은 단계 | `match_level` 0~3 |
| 근거용 발언 / 다시 흘려 보낼 발언 | `role`: `base` / `replay` |
| 발언 출처 | `source`: `x` · `policy_kr` · `policy_us` · `truth` |
| 투표 | vote (`votes`) |
| 키무새 | kimusae |
| 가린 채팅 | 채팅 상태 `hidden`, 일부만 가리면 `partly_masked` |
| 채팅창 얼리기 | freeze (`nest_freezes`) |
| 채팅 금지 / 채팅 정지 | mute / stop (`sanctions.kind`) |
| 벌점 | penalty (`penalties`) |
| 모이 주기 | feed (`chat_feeds`) |
| 공시 | disclosure (`disclosures`) |
| 보유 종목(시연용) | holdings |

- **가안**: 석이가 확정하기 전의 규칙 · 문구 · 숫자예요. 코드 주석과 `docs/decisions.md`에만 '가안'이라고 적어요.
- 옛 이름('둥지 커뮤니티', '접기', '둥지 내보내기', '느리게')은 쓰지 않아요.

## 11. 자주 묻는 것

- **키가 없는데 어떻게 시험해요?** 가짜 응답과 지어낸 숫자로 해요. 본보기는 `report/tests/`(가짜 Claude 답, 지어낸 가격)와 `nest/lib/*.test.mjs`예요. 실제로 돌려 볼 것은 PR 글에 적으면 석이가 돌리고 결과를 PR에 적어 줘요.
- **웹을 띄웠는데 둥지가 안 보여요.** 팀원 컴퓨터에는 DB 값이 없어요. 그리고 지금은 열린 둥지가 0개라 실제 주소에서도 열린 둥지는 안 보여요. 둥지는 석이가 시연 준비 때 열어요.
- **기획서와 코드가 달라요.** 4절을 보고, 표에 없는 것이면 석이에게 알려요. 코드부터 바꾸지 않아요.
- **Claude Code가 "CLAUDE.md와 부딪혀요"라며 멈췄어요.** 맞게 동작한 거예요. Claude가 써 준 메시지를 석이에게 보내요.
- **`/start-task`는 언제 써요?** 석이가 GitHub 이슈(작업 지시서)로 일을 줄 때 `/start-task 12`처럼 써요. 이슈 없이 받은 일은 Claude Code에 말로 시키면 돼요.
- **`docs/start.md`, `start-member1.md`, `start-member2.md`는요?** 12/6 오전 계획으로 쓴 글이라 지금은 쉬어요. 이 글을 따라요.
- **리허설 전에 둥지 스토리의 '들어가 봄' 표시를 지우려면요?** 시연할 브라우저에서 https://kiwoot.vercel.app/reset-seen 을 한 번 열어요. 그 브라우저의 쿠키만 지워요.

## 12. 링크

- 웹: https://kiwoot.vercel.app
- 저장소: https://github.com/seo9ky/kiwoot
- 노션: [최종 기획서](https://app.notion.com/p/42a74720974a818b99acfb7c35ae5252) · [개발 일지](https://app.notion.com/p/42d74720974a817eba87d67fc33d5a8d) · [원문 보관](https://app.notion.com/p/42e74720974a812f95fbed0baa5c682b) · [설문조사 구글폼](https://app.notion.com/p/42e74720974a8006acb5d24a47bd62ee)
- 피그마: https://www.figma.com/design/qsnhg2CUrJ6sUKCxF7qARE/app?node-id=177-38338
- Supabase 대시보드(석이만): https://supabase.com/dashboard/project/nrcpneanjwpgpgodbunt
- Vercel(석이만): https://vercel.com/seo9ky-team
- 저장소 안: `CLAUDE.md`(약속) · `docs/setup.md`(개발 환경) · `docs/decisions.md`(정해진 것) · 폴더마다 `CLAUDE.md`
