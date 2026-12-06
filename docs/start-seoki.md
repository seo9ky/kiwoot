# 시작하기 · 석이 (전체 관리, 축 1 둥지 커뮤니티)

12/6 02:40에 확인한 것을 바탕으로 썼어요. 요금제와 한도는 바뀔 수 있어요.

## 0. 한눈에

- 석이가 하는 일은 네 가지예요: **뼈대와 키를 세우기**, **축 1(`nest/`) 만들기**, **키가 필요한 실행**, **팀원의 PR을 보고 합치기**.
- 팀원 둘은 브라우저의 Claude Code(claude.ai/code)로 일해요. 컴퓨터에 깔 것이 없어요. 키도 주지 않아요.
- 새로 드는 돈은 계획대로면 없어요. Vercel과 Supabase는 무료, Claude API는 월 크레딧, RunPod는 예비예요(12/6 04:42).
- 저장소는 **석이 개인 계정의 비공개 저장소**(`seo9ky/kiwoot`)로 정해졌어요(12/6 03:26). 1절의 '가'예요.

## 1. 저장소 위치 (정해짐: '가')

확인한 사실이에요.

- Vercel 무료(Hobby)는 **개인 계정의 저장소**(공개·비공개)만 배포해요. **GitHub 조직의 비공개 저장소는 배포하지 않아요**(Pro가 필요하다는 안내가 나와요).
- Hobby에서는 **커밋을 쓴 사람이 Vercel 계정 주인**이어야 배포돼요. 팀원의 커밋은 배포를 만들지 못해요. 화면(`nest/`)은 석이만 고치니 문제가 작아요. 석이가 PR을 합친 커밋이 배포되는지는 확인하지 못했어요. 안 되면 석이가 `nest/`에 커밋을 하나 더 하면 돼요.
- GitHub 무료에서는 **비공개 저장소에 가지 보호 규칙을 걸 수 없어요.** `main`에 바로 올리는 것을 GitHub이 막아 주지 못해요. 약속과 Claude 설정으로만 막아요.
- 12/6 03:30 기준으로 Claude에서는 `seo9ky/kiwoot`가 아직 보이지 않았어요. Claude GitHub 앱을 이 저장소에 설치해야 보여요.

| 선택 | Vercel 무료 배포 | `main` 보호 | 둥지 지킴이 문장 |
| - | - | - | - |
| **가. 석이 개인 계정 · 비공개 (권장)** | 됨 (석이 커밋만) | 약속과 Claude 설정으로 | 저장소에 둘 수 있음 |
| 나. 조직 · 비공개 | **안 됨** → Vercel Pro(월 20달러, 14일 체험 있음) | 약속과 Claude 설정으로 | 저장소에 둘 수 있음 |
| 다. 공개 | 됨 (석이 커밋만) | GitHub 규칙으로 막을 수 있음 | **둘 수 없음**(따로 비공개 저장소 필요). 코드가 모두에게 보임 |

- '가'로 가려면: 저장소 Settings 맨 아래의 Transfer로 석이 개인 계정에 옮겨요. 주소가 바뀌어요. 팀원은 Collaborators에 초대해요.
- `kiwoot`가 이미 석이의 개인 계정이면 그대로 '가'예요.
- Vercel Hobby는 개인의 비상업 용도만 허용해요. 이 프로젝트가 거기에 드는지는 확인이 필요해요.

## 2. 지금 상태

| 무엇 | 상태 |
| - | - |
| Supabase 프로젝트 `app` | 켜져 있음(서울, Postgres 17). **테이블 0개** |
| GitHub 저장소 | 내용을 확인하지 못함(Claude에 GitHub이 연결돼 있지 않음) |
| Vercel `seo9ky` | 주소만 받음. 프로젝트가 있는지는 확인하지 못함 |
| 피그마 프로토타입 | 화면 32개. 옛 섹터 이름과 '54개 섹터' 표기가 남아 있음 |
| 섹터 DB | v12 완성(섹터 62개, 종목 1,505개). 저장소에는 아직 없음 |

## 3. 세팅 순서

### ① 뼈대 올리기 (10분)

```bash
git clone https://github.com/seo9ky/kiwoot.git
cd kiwoot
git status                       # 이미 파일이 있으면 겹치는 이름(README.md, .gitignore)을 먼저 확인
cp -R ~/Downloads/kiwoot/. .     # 숨김 파일(.claude, .github 등)까지 복사
python3 scripts/check_all.py     # '결과: 모두 통과'가 나와야 해요
git add -A
git commit -m "[공통] 저장소 뼈대: 약속, 설정, 작업 지시서 틀, 처음 따라 하기"
git push origin main
```

- 숨김 파일은 Finder에서 `Cmd + Shift + .`으로 보여요.
- push가 workflow 권한 때문에 거절되면 `gh auth refresh -s workflow` 뒤에 다시 해요.
- 올린 뒤 GitHub의 Actions 탭에서 `check`가 초록인지 봐요. 이 파일은 실제 GitHub에서 돌려 보지 못했어요.
- 섹터 DB `kimusae_stocks.csv`를 `report/data/reference/`에 넣어 같이 올려요(저장소가 비공개일 때. 공개로 둘 거면 올리기 전에 준법 검토 필요).

### ② GitHub (10분)

- 팀원 둘을 저장소에 초대해요(쓰기 권한).
- **Claude GitHub 앱**을 저장소 주인 계정에 설치해요: https://github.com/apps/claude/installations/new → 저장소 `kiwoot`만 고르기. 조직이면 조직 소유자가 승인해야 해요. 이 앱이 없으면 팀원의 claude.ai/code에 비공개 저장소가 보이지 않아요.
- 이 대화의 Claude에게 저장소를 보여 주려면: Claude 앱 설정의 커넥터에서 GitHub을 연결해요. 그러면 제가 저장소를 읽고 PR을 올릴 수 있어요.

### ③ 웹 앱과 Vercel (30분)

- 앱 뼈대는 12/6에 `nest/`에 만들었어요(Next.js 16.5, App Router, TypeScript). 명령은 `nest/CLAUDE.md`에 있어요.
  - 손으로 할 때 `create-next-app`이 폴더가 비어 있지 않다고 하면 `nest/CLAUDE.md`를 잠깐 옮겼다가 되돌려요.
- Vercel에서 저장소를 가져오고 **Root Directory를 `nest`**으로 해요.
- 함수 지역을 **서울(icn1)**로 바꿔요. 기본은 미국(iad1)이고 Hobby는 한 곳만 돼요.
- 환경 변수는 저장소 맨 위 `.env.example`의 이름대로(`[웹]` 표시가 붙은 것) Vercel 프로젝트 설정에 넣어요. 같은 값을 내 컴퓨터의 `nest/.env.local`에도 넣어요.

### ④ Supabase (20분)

- 키는 프로젝트 설정의 API Keys에 있어요. 공개용 키와 비밀 키를 구분해 넣어요.
- **팀원을 Supabase에 초대하지 않는 쪽을 권해요.** 초대하면 쓰기 권한까지 갈 수 있어요(무료 요금제에 읽기 전용 역할이 있는지는 확인이 필요해요).
- Supabase MCP는 각자 내 컴퓨터에 붙여요(12/6부터 저장소에 `.mcp.json`을 두지 않아요). 아래 명령 뒤 `/mcp`에서 로그인하면 **읽기 전용**으로 붙어요.
  ```
  claude mcp add --transport http supabase "https://mcp.supabase.com/mcp?project_ref=nrcpneanjwpgpgodbunt&read_only=true"
  ```
- 구조는 `supabase/migrations/`의 SQL 파일로만 바꾸고, 적용은 석이가 해요.

### ⑤ Claude API (10분)

- Claude 앱 설정의 결제 화면에서 **API credits → Link organization**으로 Console 조직을 한 번 연결해요. 해당 요금제를 쓴 지 7일이 지나야 크레딧이 들어와요.
- 크레딧은 Claude API(Messages, Batches)에 쓰여요. 대화형 Claude Code에는 쓰이지 않아요. 다음 달로 넘어가지 않고, 다 쓰면 충전하지 않는 한 API가 멈춰요.
- Console에서 키를 만들고 작업 공간에 지출 한도를 걸어요. 키는 내 컴퓨터의 저장소 맨 위 `.env`에만 넣어요.
- 번역·요약·분류는 Batch로 돌리면 절반 값이에요.

### ⑥ 둥지 지킴이 모델: 학습과 돌리는 곳 (12/6 04:42에 바뀜)

- **RunPod 결제는 미뤄요.** 모델을 Vercel 함수 안에서 CPU로 돌리기로 했어요. 계획대로 되면 새로 드는 돈이 없어요.
- 학습: 석이 컴퓨터나 무료 GPU 노트북에서 해요. 작은 모델(`beomi/KcELECTRA-small-v2022`, MIT)부터 시작해요.
- 돌리기: 학습한 모델을 ONNX로 바꿔 Vercel에 작은 파이썬 앱으로 올려요. 코드는 `keeper/serve/`에 있고, **시험 순서는 `keeper/serve/README.md`**예요. 웹과 따로 둔 Vercel 프로젝트로 시작해요(가안). PyTorch는 올리지 않아요.
- 확인한 한도: 함수 묶음 250MB(파이썬 함수는 500MB), Hobby 메모리 2GB.
- **12/7까지 먼저 재 볼 것**(학습 전의 모델로 해도 돼요): ① 묶음 크기 ② 쉬다가 처음 부를 때 걸리는 시간 ③ 한 줄 판정 시간(목표 0.3초)
- 12/7 밤에 결과를 보고 다시 정해요. 안 되면 시연 시간에만 RunPod를 켜거나(몇 달러), 석이 컴퓨터에서 모델 서버를 띄워요.
- 판정 함수는 주소만 알면 누구나 부를 수 있어요. 비밀 토큰(`KEEPER_ENDPOINT_TOKEN`)이 맞을 때만 답하게 해요.
- 시연 전에는 함수를 한 번 불러 깨워 둬요.
- Hugging Face: 토큰을 만들고 모델 보관용 비공개 저장소를 하나 만들어요.
- Hugging Face Spaces의 무료 CPU는 예비로 세지 않았어요. 문서에 Gradio·Docker Space는 유료 요금제가 필요하다고 적혀 있어요.

### ⑦ 키움

- IP를 등록한 컴퓨터에서만 불러요. 수집 코드는 `report/kiwoom/`에 두고, 받은 원본은 `report/data/raw/`에 둬요(저장소에 올라가지 않아요).

### ⑧ 팀원에게 넘기기

- `시작하기 - 팀원1`, `시작하기 - 팀원2` 파일을 보내요(저장소의 `docs/start-member1.md`, `docs/start-member2.md`와 같아요).
- 각자 "claude.ai/code에서 저장소가 보여요"라는 답을 받아요.
- 첫 작업 지시서를 이슈로 올려요. 각자의 파일 끝에 첫 작업 초안이 있어요. Claude Code에서 `/new-task <시킬 일>`로도 만들 수 있어요.

## 4. 석이만 하는 일

| 일 | 까닭 |
| - | - |
| Supabase에 migration 적용, 데이터 넣기 | 비밀 키, DB 쓰기 |
| Claude API로 번역·요약·분류 돌리기 | API 키, 돈 |
| 키움 수집 | 등록한 IP, 앱 키 |
| 둥지 지킴이 모델 학습, ONNX로 바꿔 배포 | 석이 컴퓨터, 배포 권한 |
| 평가 문장 고정(`check_data.py --freeze-eval`), 평가 점수 재기 | 비교표의 믿음 |
| Vercel 배포, 환경 변수 | 계정 주인만 배포됨 |
| PR 합치기, `main` 관리 | |

팀원의 코드가 "실행해 봐야 아는" 단계에 오면 석이가 돌리고 결과를 PR에 적어 줘요. 이 몫이 밀리면 팀원 일이 멈춰요. 하루에 두 번(낮, 밤) 시간을 정해 두는 쪽을 권해요.

## 5. PR을 볼 때

- [ ] GitHub의 검사(check)가 초록인가
- [ ] 바뀐 파일이 지시서의 '건드릴 곳' 안인가
- [ ] 키, `.env`, 큰 데이터·모델 파일이 없는가
- [ ] PR 글과 커밋 메시지에 둥지 지킴이 문장이 옮겨져 있지 않은가
- [ ] 숫자를 만드는 코드에 손계산과 견주는 테스트가 있는가
- [ ] migration이면: 지우는 SQL이 있는가, RLS를 켰는가
- [ ] '확인하지 못한 것'에 적힌 일을 내가 해야 하는가

## 6. 설정 파일이 하는 일과 한계

- `CLAUDE.md`(루트와 폴더별): Claude가 세션마다 읽는 약속이에요. **권고**라서 어길 수 있어요.
- `.claude/settings.json`: **강제**돼요.
  - 막는 것(deny): `.env` 읽기·쓰기, `secrets/` 읽기, 강제 push, `main`으로 push
  - 물어보는 것(ask): `rm -rf`, `supabase db …`, `vercel …`, 평가 문장 고정
  - 묻지 않는 것(allow): 검사 스크립트, `git add`·`commit`·`switch`
  - **석이도 Claude로는 `main`에 올릴 수 없어요.** 터미널에서 직접 `git push` 하거나 PR을 합쳐요. 답답하면 deny의 `origin main` 네 줄을 빼요.
- 한계(공식 문서에 적힌 것):
  - Bash 규칙은 Claude가 보통 쓰는 모양만 막아요. 같은 일을 다른 모양으로 쓰면 지나가요. 보안 장치가 아니에요.
  - `.env` 읽기 금지는 Claude의 파일 도구와 `cat` 같은 명령에 걸려요. 스크립트가 파일을 직접 여는 것까지는 못 막아요.
  - 클라우드 세션은 저장소를 하나만 붙였을 때 이 설정과 스킬을 읽어요. '프로젝트' 기능의 스레드는 덜 읽어요.
  - 클라우드 세션의 push는 가지 이름을 가리지 않아요. `main`을 막는 것은 위의 deny 규칙과 약속뿐이에요.
- 그래서 진짜 안전장치는 두 가지예요: **키를 저장소와 팀원 환경에 두지 않는 것**, **PR을 보고 합치는 것**.
- Supabase MCP: 저장소에 두지 않고 각자 `claude mcp add`로 읽기 전용으로 붙여요(④ 참고). 클라우드 세션에서 쓰려면 환경의 허용 도메인에 `mcp.supabase.com`을 더해야 할 수 있어요(확인하지 못함).
- 스킬 네 개: `/start-task`, `/finish-task`, `/check`, `/new-task`(석이용).

## 7. 병목이 되면 (선택)

- 팀원2가 Claude API를 직접 돌려야 할 만큼 밀리면: 지출 한도를 건 작업 공간의 키를 따로 만들어, 팀원2의 클라우드 환경에 '네트워크 비밀값'으로 넣는 방법이 있어요. 세션 안에서는 키가 보이지 않아요. 키를 건네는 일이라 석이가 정해요.

## 8. 첫 작업 (12/6 목표: 휴대폰으로 배포 주소를 열면 05 화면에 DB의 둥지 1개가 보인다)

1. ①~② (뼈대, 초대, 앱 설치)
2. ⑧ 팀원에게 파일 보내기 → 둘이 준비하는 동안
3. ③ 웹 앱과 Vercel, ④ Supabase 키
4. 1차 테이블 15개의 migration → 적용 → 섹터 DB 넣기
5. 가짜 둥지 1개를 넣고 05 화면에 보이기
6. (12/7까지) 작은 모델을 ONNX로 바꿔 Vercel 함수에 올리고 크기와 속도 재기(`keeper/serve/README.md`. 내 컴퓨터 시험은 VS Code의 Claude Code에 README 맨 위 지시문을 붙여 넣으면 돼요)

## 9. 근거 (12/6 확인)

- Vercel Hobby와 조직 저장소: Vercel 커뮤니티의 안내와 답변(2025-07 ~ 2026)
- GitHub 무료 비공개 저장소의 가지 보호: GitHub 문서(요금제), 커뮤니티 답변
- Claude Code 클라우드 세션, 권한 규칙, 스킬, MCP 붙이기: code.claude.com 문서
- Supabase 프로젝트 상태: 연결된 도구로 직접 조회
- Vercel 함수의 한도(묶음 크기, 메모리): Vercel 문서
- Hugging Face Spaces의 요금 조건: Hugging Face 문서와 포럼
