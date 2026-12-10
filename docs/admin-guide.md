# 관리자 안내 · 계정 · 키 · DB · 시연 준비

12/9 저녁부터 석이 · 도연 · 현수, 12/10부터 `star983055` · `swlee129-dev`까지 다섯 사람이 같은 권한의 관리자예요(석이가 정함, `docs/decisions.md`). 석이가 하던 일을 다섯 누구나 해요. 이 글에는 그 일에 필요한 계정, 키, 순서를 모았어요.

- 약속은 루트 `CLAUDE.md`, 개발 흐름(가지 · PR · 검사)은 `docs/team-guide.md`, 개발 환경 준비는 `docs/setup.md`가 기준이에요.
- 저장소는 **공개**예요. 키 · 토큰 · 비밀번호가 한 번이라도 올라가면 바로 새어 나가요.

> **Claude Code에게**: 사용자가 관리자(`seo9ky` · `leedoyeon22` · `hyeonsooPARK` · `star983055` · `swlee129-dev`, `gh api user --jq .login`으로 확인)면 이 글의 일을 시키는 대로 해요. 방법은 루트 `CLAUDE.md` 3절 그대로예요. `.env`는 열지 않고 명령이 읽게 하고, DB 적용은 `main`에 합쳐진 파일만 하고, 지우는 일은 매번 다시 물어요. 키움 API는 사용자가 누구든 부르지 않아요.

## 1. 누가 무엇을

| 일 | 누가 |
| - | - |
| 코드 · 문서, PR 만들기 · 합치기 | 관리자 누구나 |
| 키가 필요한 실행: 분류 · 원 안 그림 · 공시 요약(Claude API), DB에 쓰기, 발언 · 공시 수집 | 키를 받은 관리자 누구나 |
| DB 변경 적용 | 관리자 누구나(직접, 또는 Claude에게 시킴) |
| 시연 데이터 준비: 둥지 열기 · 채우기 · 닫기 · 다시 열기 · 시각 맞추기 · 지우기 | 관리자 누구나 |
| 가안 확정, 기획서와 main이 다른 곳 정하기 | 관리자 누구나. 팀 메신저에서 맞춘 뒤 `docs/decisions.md`에 정한 사람과 같이 적어요 |
| 둥지 지킴이 데이터 · 학습 | 관리자 누구나(`keeper/CLAUDE.md`의 평가 문장 약속 그대로) |
| 노션 개발 일지 | PR을 합친 관리자 |
| **키움 API**: 일봉 · 지수 · 시가총액 받기, 평일 16:30 예약 실행 | **석이만**. 석이의 증권 계좌 키와 IP 등록이라 나누지 않아요 |
| **계정 주인 일**: GitHub 저장소 설정(보호 규칙 · 초대), Supabase · Vercel · Claude Console · 노션의 초대와 결제 | **석이** |

## 2. 계정 (처음 한 번)

석이가 초대하고, 받은 사람이 메일에서 수락해요.

| 곳 | 쓰는 일 | 12/9 저녁 | 할 일 |
| - | - | - | - |
| GitHub `seo9ky/kiwoot` | 가지 · PR · 합치기 | 도연 · 현수 · `star983055` · `swlee129-dev` 쓰기 권한 있음(12/10 확인) | 없어요. 개인 계정 저장소라 설정은 석이만 바꿔요 |
| Supabase 프로젝트 `kiwoot` | 대시보드, Supabase MCP(DB 적용 · 읽기) | 석이만 | 석이가 조직에 초대해요. 역할은 Developer면 DB 일에 충분하고, 프로젝트 설정까지 맡기려면 Administrator예요 |
| Vercel 팀 `seo9ky-team` | 배포 기록 · 로그 · 미리보기, 환경 변수 | 석이만 | 석이가 팀에 초대해요. Pro 팀이라 자리값이 붙을 수 있으니 초대 화면에서 금액을 확인해요 |
| Claude Console(Anthropic) | Claude API | 석이 조직 · 석이 크레딧 | 석이가 조직에 초대해요(Developer). 쓰는 돈 한도를 걸어 두면 좋아요 |
| 노션 | 최종 기획서 · 개발 일지 | 석이 | 석이가 두 페이지를 편집 권한으로 공유해요 |

- 12/10에 더한 두 사람(`star983055` · `swlee129-dev`)도 Supabase · Vercel · Claude Console · 노션 초대가 필요하면 위 표대로 석이가 해요.
- 초대를 받은 뒤 자기 claude.ai 설정의 커넥터에서 Supabase · Vercel · Notion을 자기 계정으로 연결하면, 같은 계정으로 로그인한 Claude Code에서도 써요.
- Supabase MCP는 DB 변경 적용과 시연 데이터 준비에만 쓰고, 그 밖에는 읽기만 해요(루트 `CLAUDE.md` 3절 4번).

## 3. 키 받기와 `.env`

1. 키는 사람이 사람에게 1:1로 건네요. 저장소 · 이슈 · PR · 노션 · Claude 대화 · 단체방에 붙여 넣지 않아요. 받은 뒤에는 그 메시지를 지워요.
2. 받은 사람이 직접 만들어요. 저장소 맨 위에서 `cp .env.example .env`를 돌리고, 편집기로 `.env`를 열어 빈칸을 채워요. Claude에게 만들거나 읽게 하지 않아요(`.claude/settings.json`이 막아요).
3. `NEXT_PUBLIC_SUPABASE_URL`은 `https://<프로젝트>.supabase.co`까지만 적어요. 끝에 `/rest/v1/`을 붙이면 파이썬은 되지만 웹이 DB를 못 읽어요.

| 이름 | 쓰는 곳 | 얻는 법 |
| - | - | - |
| `NEXT_PUBLIC_SUPABASE_URL` · `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | 웹 · 리포트 | Supabase 대시보드(공개 값) |
| `SUPABASE_SECRET_KEY` | 리포트 적재, 웹 서버 함수 | Supabase 대시보드 또는 석이 |
| `SUPABASE_DB_URL` | DB에 바로 붙을 때만 | 보통 비워 둬요 |
| `OPERATOR_PASSCODE` | 운영자 화면 `/operator` | 석이(바꾸면 들어와 있던 운영자가 모두 나가요) |
| `CRON_SECRET` | 가상 이용자 활동 엔진(Vercel 예약 실행) | 관리자가 무작위 글을 만들어 Vercel에만 넣어요(아래 7절 9번). 내 컴퓨터 `.env`에는 필요 없어요 |
| `KEEPER_ENDPOINT_URL` · `KEEPER_ENDPOINT_TOKEN` | 웹 → 둥지 지킴이 판정 함수 | 석이 |
| `KEEPER_MODEL_ACTS` | 모델 판정으로 실제로 가릴지 | 비워 둬요(대표 주소는 Vercel 값을 써요) |
| `HF_TOKEN` | 지킴이 모델을 Hugging Face에서 받거나 올릴 때 | 필요할 때 석이 |
| `ANTHROPIC_API_KEY` | Claude API | 아래 'Claude API' |
| `X_BEARER_TOKEN` · `GROUNDSOCIAL_API_KEY` | X · 트루스소셜 수집(돈이 들어요) | 석이 |
| `POLICY_BRIEFING_SERVICE_KEY` · `GOVINFO_API_KEY` · `DART_API_KEY` | 정책브리핑 · GovInfo · DART 수집 | 석이, 또는 각자 무료로 발급(공공데이터포털 · api.data.gov · OpenDART) |
| `SEC_USER_AGENT` | SEC 수집 | 각자 '이름 메일' 한 줄 |
| `KIWOOM_*` | 키움 | 넣지 않아요(석이만) |

**Claude API**: 석이의 Claude Console 조직에 초대받은 뒤, 맥이면 `brew install --cask anthropics/tap/ant`로 깔고 `ant auth login`으로 로그인해요. 브라우저가 열리면 석이의 조직을 골라요. 키를 주고받지 않아도 돼요. 윈도우이거나 `ant`가 없으면 Console에서 자기 API 키를 만들어 `.env`의 `ANTHROPIC_API_KEY`에 넣어요. Claude Code가 자기 `/login`이 끝나 간다고 알리면 먼저 `/login`을 다시 해요. 그러지 않으면 Claude Code가 묻지 않고 이 Console 로그인으로 바꿔, 대화가 석이의 Console 조직으로 청구될 수 있어요.

**키가 새면**: 팀 메신저에 바로 알리고, 그 키를 만든 사람(계정 주인)이 새로 발급해요. 공개 저장소에 올라갔으면 커밋을 지우는 것보다 키 바꾸기가 먼저예요.

## 4. DB 변경 적용

1. 새 파일은 `supabase/migrations/`에 더하고(시각은 main의 마지막 파일보다 뒤), `supabase/CLAUDE.md`의 순서표에 번호와 설명을 더해 PR로 올려요. 지우는 SQL이 있으면 PR 글 맨 위에 적어요.
2. PR이 `main`에 합쳐지면 팀 메신저에 "N번 적용할게요"라고 알려요. 둘이 같이 돌리지 않게요.
3. Claude Code에 시켜요: "main에 합쳐진 `supabase/migrations/<파일>`을 Supabase MCP로 적용해 줘". Claude는 `list_migrations`로 이미 적용됐는지 보고, `apply_migration`으로 돌린 뒤 테이블 · 건수 · 점검 경고를 알려 줘요. 지우는 SQL이 든 파일은 돌리기 전에 한 번 더 물어요.
4. 적용한 시각을 `supabase/CLAUDE.md` '지금 상태'에 적어 다음 PR에 넣고, 팀 메신저에 알려요.

웹은 적용 전후 어느 쪽에서도 돌아가게 만들어요(새 함수가 없으면 옛 함수로 읽어요). 그래서 PR이 먼저 합쳐지고 적용이 조금 늦어도 화면이 깨지지 않아요.

## 5. 리포트 · 수집 돌리기

저장소 맨 위에서 돌려요. 처음 한 번 `brew install uv` → `uv sync`(`docs/setup.md` 2절). 명령이 맨 위 `.env`를 스스로 읽어요. 명령 줄 끝에 `# 설명`을 붙이지 않아요(zsh가 인자로 읽어요). 자세한 것은 `report/CLAUDE.md`예요.

| 하는 일 | 명령 | 돈 |
| - | - | - |
| 발언 · 공시 수집(건수만) | `uv run python -m report.collect.policy_kr --dry-run` (`govinfo` · `truth_social` · `dart` · `sec_8k`도 같은 모양) | 트루스소셜 크레딧 |
| X 수집(건수만) | `uv run python report/collect/x_live.py --once --dry-run` | X API |
| 분류 · 번역 · 요약 | `uv run python -m report.classify --limit 20 --dry-run` → `--limit 20` → 모두 | Claude API |
| 저절로 둥지 열기 | `uv run python -m report.watch --once --dry-run` → `--once` → 옵션 없이 계속 | Claude API |
| 시연 둥지 후보 · 열기 | `uv run python -m report.build --candidates` → `--open <발언 번호>` | 없음 |
| 원 안 그림 | `uv run python -m report.thumbnail` | Claude API |
| 지난 둥지 | `uv run python -m report.past_nests --dry-run` | Claude API(같은 사건 견주기) |
| 공시 요약 | `uv run python -m report.disclosure_summary --limit 5 --dry-run` | Claude API |
| 반응 다시 계산 · 열린 둥지 다시 채우기 | `uv run python -m report.update --skip-prices` | 없음(키움을 부르지 않아요) |

- `report.watch`와 `x_live.py --every`는 **한 컴퓨터에서만** 켜요. 켜고 끌 때 팀 메신저에 알려요.
- `report.update`를 `--skip-prices` 없이 돌리면 키움을 불러요. 그건 석이만 해요.
- 돌린 결과는 건수만 PR이나 노션에 적어요. 원문과 키는 적지 않아요.

## 6. 내 컴퓨터에서 웹을 DB와 함께 띄우기

- 윈도우 · 맥 모두: `nest/.env.local`에 `.env.example`에서 `[웹]` 표시가 붙은 이름을 넣고 `nest/`에서 `npm run dev`(`docs/setup.md` 3 · 5절).
- 맥에서 맨 위 `.env`를 그대로 쓰려면 `nest/`에서:

  ```bash
  set -a && . ../.env && set +a && export NEXT_PUBLIC_SUPABASE_URL="${NEXT_PUBLIC_SUPABASE_URL%/rest/v1/}" && npm run dev
  ```

  주소 끝의 `/rest/v1/`을 떼는 부분이 빠지면 '둥지를 불러오지 못했어요'가 떠요.
- Vercel 미리보기 주소는 로그인 보호가 걸려 있어서 Vercel 팀에 초대받은 사람만 열려요.

## 7. 시연 준비

1. 그날 시연을 맡을 관리자 한 사람을 정해요. 둥지 열기 · 닫기는 그 사람만 해요.
2. 열린 둥지를 확인해요. 운영자 화면(`/operator`)에서 보거나, Claude에게 "Supabase MCP로 열린 둥지 목록 읽어 줘"라고 해요.
3. 열린 둥지가 없으면:
   - 닫힌 둥지를 다시 열어요. 운영자 화면의 '다시 열기'(DB 함수 `reopen_nest`)를 쓰면 연 시각이 지금으로 바뀌고 24시간 열려요.
   - 다시 연 둥지는 연 시각이 발언의 게시 시각과 달라져요(원문 보기의 게시 시각과 어긋나 보여요). 리허설이 끝나면 `retime_nest`(DB 변경 50번, 12/11)로 게시 시각에 되돌려요. Claude에게 "○번 둥지 시각을 게시 시각에 맞춰 줘"라고 하거나, SQL Editor에서 `select public.retime_nest(둥지 번호, null, true);`로 먼저 어떻게 바뀔지 보고 `select public.retime_nest(둥지 번호);`로 맞춰요. 게시한 지 24시간이 지난 둥지는 맞추는 순간 닫힌 둥지가 돼요.
   - 새로 열려면 `report.build --candidates`로 고르고, `--open <발언 번호>` 뒤에 `report.thumbnail`을 돌려요.
4. 시연할 브라우저에서 https://kiwoot.vercel.app/reset-seen 을 한 번 열어 '들어가 봄' 표시를 지워요.
5. 시험 채팅을 치우던 `supabase/seed/clear_demo_chat.sql`은 이제 없어요. '시연용' 둥지(1번)만 비우던 파일이라 12/9 석이가 그 둥지를 지우면서 같이 지웠어요.
6. 시연에 쓰지 않을 둥지를 지울 때는 함께 사라지는 줄을 세어 보여 준 뒤 매번 다시 물어요(루트 `CLAUDE.md` 3절 4번).
7. 가상 이용자 300명은 한 번만 만들어요(12/9, '시연 커뮤니티 채우기 기획서' 3절). `nest` 폴더에서 `npm run crowd:users -- --dry-run`으로 몇 명을 새로 만들지 먼저 보고, `npm run crowd:users`로 만들어요. 명령이 루트 `.env`를 스스로 읽어요. 다시 돌려도 이미 있는 계정 · 닉네임은 그대로예요. Claude에게 시켜도 돼요(루트 `CLAUDE.md` 3절 4번 '가상 이용자 데이터'). 12/9 21:52에 300명을 만들었어요.
8. 닫힌 둥지와 종목방에 가상 이용자의 지난 활동을 채워요(12/9, 기획서 5 · 7절). `nest` 폴더에서 `npm run crowd:backfill -- --dry-run`으로 넣을 줄 수를 먼저 보고, `npm run crowd:backfill -- --limit 1`로 둥지 1개 · 종목방 1개만 넣어 화면(07 · 08 · 종목 시트의 종목방 칸)을 본 뒤, `npm run crowd:backfill`로 나머지를 넣어요. 명령이 루트 `.env`를 스스로 읽어요. 가상 채팅이 있는 둥지와 가상 글이 있는 종목방은 건너뛰니 다시 돌려도 두 번 들어가지 않아요. 새로 닫힌 둥지가 생기면(예: 12/10 아침) 한 번 더 돌려요. 아무것도 지우지 않고, 실제 이용자의 줄은 건드리지 않아요. Claude에게 시켜도 돼요(위 7번과 같음). 12/9 22:44에 처음 돌렸어요: 닫힌 둥지 312개(1분도 안 열린 8 · 9 · 10번은 비움) · 종목방 473개. 활동 엔진(아래 9번)이 돌던 때 열려 있던 둥지는 닫힌 뒤 가상 채팅이 있어 건너뛰니, `npm run crowd:backfill -- --engine-from 2026-12-09T16:35:00Z`로 돌려요. 그 둥지는 연 때부터 엔진을 처음 켠 시각(12/10 01:35)까지만 채우고 엔진이 넣은 줄은 그대로 둬요. 엔진을 껐다가 다시 켠 둥지는 빈 구간이 생겨요.
   - 표 채우기(12/10 석이 요청): 처음 채우기는 종목마다 0~60표라 시가총액 아래쪽 종목에 '표 없음'이 남아요. 보통 채우기를 돌린 뒤 `npm run crowd:backfill -- --top-up-votes --dry-run`으로 0표인 종목 수와 더할 표 수를 먼저 보고, `npm run crowd:backfill -- --top-up-votes --limit 1`로 최근 둥지 1개만 넣어 07 · 08을 본 뒤, `npm run crowd:backfill -- --top-up-votes`로 나머지를 넣어요. 닫힌 둥지에서 보이는 표가 3표보다 적은 종목에만 가상 표를 더해 5~25표로 맞춰요(가안, 1분도 안 열린 8 · 9 · 10번도 채움). 끝에 '아직 0표인 종목' 수가 나와요(0이면 끝). 투표 결과는 화면처럼 루트 `.env`의 `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`로 읽어요(비밀 키에는 표를 읽는 권한이 없어요). 다시 돌려도 이미 채운 종목은 건너뛰어요. 지우는 것은 없어요.
9. 열린 둥지의 가상 이용자 활동 엔진(12/10, 기획서 3 · 4절). Vercel 예약 실행이 1분마다 `/api/crowd/tick`을 부르고, 켜져 있으면 50초 동안 열린 둥지마다 채팅 · 투표 · 모이 · 하트 · 스크랩 · 종목방 글을 흩어 넣어요. 채팅은 실제 이용자와 같이 둥지 지킴이 판정과 `post_chat()`을 거쳐요.
   - 처음 한 번: 관리자가 무작위 글(예: 터미널에서 `openssl rand -hex 32`)을 만들어 Vercel `kiwoot-nest` 환경 변수 `CRON_SECRET`(Production)에 직접 넣고 다시 배포해요. 비밀 값이라 Claude는 넣지 않아요. 없으면 예약 실행이 엔진을 부르지 못해요(운영자 화면에서 켜도 돌지 않아요).
   - 켜고 끄기 · 세기: 운영자 화면 '가상 이용자 활동'. 꺼진 채로 시작해요. 세기는 빈도에 곱하는 수(0.25~3, 기본 1)예요. 마지막 바퀴의 수(채팅 · 투표 · 막힌 채팅)가 같은 칸에 보여요.
   - 폭주 장면: 운영자 화면 둥지 목록에서 열린 둥지의 '폭주 장면'. 40초 동안 가상 이용자 12~15명이 채팅 25~30줄(같은 글 4~6줄, 걸리는 글 3~4줄)을 보내요. 엔진이 꺼져 있어도 돼요. 발표 전에 리허설해요.
   - 발표 전날 밤이나 당일 아침에 열린 둥지가 있는지 봐요(없으면 운영자 화면 '다시 열기'). 발표 뒤에는 꺼요.

## 8. Vercel

| 프로젝트 | 무엇 | Root Directory |
| - | - | - |
| `kiwoot-nest` | 웹, 대표 주소 https://kiwoot.vercel.app | `nest` |
| `kiwoot-keeper` | 둥지 지킴이 판정 함수 | `keeper/serve` |

- `main`에 합쳐지면 저절로 배포돼요. 배포가 실패하면 PR 화면의 Vercel 줄이나 Vercel의 빌드 기록을 봐요. Claude에게 "Vercel MCP로 마지막 배포 오류 봐 줘"라고 해도 돼요.
- 대표 주소가 깨졌으면 고치는 PR이나 되돌리는 PR(PR 화면의 Revert)을 올려요. 급하면 Vercel 화면에서 이전 배포로 되돌려요(Instant Rollback).
- 환경 변수는 공개 값(`NEXT_PUBLIC_`)이면 관리자가 시켜서 Claude가 넣고, 비밀 값이면 관리자가 Vercel 화면에서 직접 넣어요. 바꾼 뒤에는 다시 배포해야 걸려요.

## 9. 노션 개발 일지

PR을 합치거나 DB를 적용한 뒤 '키웃키웃 개발 일지'(루트 `CLAUDE.md` 9절)를 고쳐요: 맨 위 '마지막 업데이트' 시각, 지금 상태 표, 날짜별 기록에 한 줄. 숫자는 git · DB에서 센 실제 값만 적어요. 키, 둥지 지킴이 문장 원문, 채팅 원문은 적지 않아요. `/finish-task` 6단계가 이 일을 해요.

## 10. 셋이 같이 일할 때

- 겹치기 쉬운 일은 시작 전에 팀 메신저에 한 줄 알려요: DB 적용, 둥지 열기 · 닫기 · 지우기, 실시간 수집 켜기, 큰 약속 바꾸기.
- DB 변경 · 약속과 검사(`CLAUDE.md` · `.claude/` · `.github/` · `scripts/`) · 둥지 지킴이 데이터 · `.env.example`을 고친 PR도 검사가 통과하면 저절로 합쳐져요. 합쳐지기 전에 팀 메신저에 알려요.
- 검사 이름(`.github/workflows/check.yml`의 `name`)을 바꾸려면 석이와 먼저 맞춰요. GitHub 보호 설정에 적힌 이름과 달라지면 모든 PR이 합쳐지지 않아요.
- 가안을 확정하거나 기획을 바꾸면 `docs/decisions.md`에 날짜, 정한 사람과 같이 적어요.

## 11. 석이에게 부탁할 일

- 키움: 일봉 · 지수 · 시가총액 받기, 평일 16:30 예약 실행(`report.update`, `report.schedule`)
- GitHub: 보호 규칙 · 초대 바꾸기
- 계정: Supabase · Vercel · Claude Console · 노션 초대와 결제, 돈이 드는 키(X · 트루스소셜) 건네기
