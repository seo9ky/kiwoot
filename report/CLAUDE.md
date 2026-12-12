# report/ — 축 2 · 둥지 리포트 (주로 석이 · 현수. 키가 필요한 실행은 키를 받은 관리자, 키움만 석이)

발언을 받아 "과거에 비슷한 발언 뒤에 종목이 어떻게 움직였는지"를 건수로 만드는 곳이에요. 파이썬으로 미리 계산해서 DB에 넣어 두고, 시연 때는 넣어 둔 값을 읽어요.

## 흐름

1. **발언 넣기**: 팀이 모은 발언 파일을 `statements` 모양으로 정리
2. **번역·요약·섹터 분류**: Claude API. 결과는 정해 둔 JSON 모양으로만 받고, 모양이 틀리면 버려요. 섹터는 62개 가운데 1~3개를 골라요. 맞는 섹터가 없으면 0개로 두고, 그 발언으로는 둥지를 열지 않아요(12/6 확정)
3. **비슷한 과거 발언 찾기**: SQL로 같은 섹터·방향·앞선 기준일만 거른 뒤, BGE-M3 벡터의 코사인 순으로 후보를 뽑고 Claude API가 같은 정책 대상인지 확인해요(12/8 석이가 정함). 모자라면 아래 유형 라벨 방식으로 넓혀요
4. **과거 반응 판정**: 발언마다, 종목마다 아래 규칙으로 up · down · none · insufficient · excluded
5. **신호 집계**: 둥지의 종목마다 "○건 중 상승 ○ · 하락 ○ · 무반응 ○" (SQL)

## 실시간 수집 (12/6, 석이가 정함)

- `report/collect/x_live.py`: X API v2로 정해 둔 계정(가안: 이재명·트럼프 두 개)의 새 게시물을 가져와 `statements`에 넣어요(`source='x'`, `source_ref`=게시물 번호, `collected_at`=가져온 시각).
- 계정마다 DB의 가장 새 게시물 번호 다음 것만 물어요. 처음엔 최근 24시간 것만. 리트윗·답글은 빼고 인용 글은 넣어요. 긴 글은 전문(note_tweet).
- 원문은 고치지 않아요. 번역·요약·섹터는 다음 단계가 채워요. 시장과 상관없는 글은 섹터 분류에서 0개가 나와 둥지가 열리지 않아요.
- 돌리기(키를 받은 관리자, 한 컴퓨터에서만): `--check`(계정 확인) → `--once --dry-run`(건수만) → `--once` → `--every 120`(계속). 값은 저장소 맨 위 `.env`의 `X_BEARER_TOKEN`, `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY`.
- 넣는 글의 `role`은 엑셀 파일과 같은 규칙이에요: 9월 30일(한국시간)까지 `base`, 10월 1일부터 `replay`. 규칙은 `x_live.py`의 `BASE_UNTIL_KST` 한 곳에 있어요.
- 빈 기간 채우기: `--once --from 2026-11-01`처럼 날짜를 주면 DB의 마지막 글과 상관없이 그날(한국시간 0시)부터 다시 받아요. 이미 있는 글은 건너뛰어요. X는 계정마다 최근 3,200개까지만 줘요.
- 화면과 기록에는 건수, 게시물 번호, 지연 초만 찍어요. 원문은 찍지 않아요.
- 시험: `report/tests/test_x_live.py`(가짜 응답, 지어낸 시험 계정, 자리표시 글).
- 팀원이 X API로 모아 둔 파일(12/6): `report/data/raw/x/`(저장소에 올리지 않음)에 1~11월 게시물. `report/collect/x_file.py`가 실시간 수집기와 같은 모양으로 `statements`에 넣어요. **게시 시각으로 나눠요: 9월 30일(한국시간)까지 `role='base'`(근거), 10월부터 `role='replay'`(백테스트 점검·시연).** 먼저 `--dry-run`으로 건수만 봐요.

## 저절로 둥지 열기 (`report/watch.py`, 12/8 석이가 정함)

기획대로 **새 발언에서 섹터가 나오면 사람 확인 없이 바로 열린 둥지가 생겨요.** 04 스토리 줄 맨 왼쪽에 새 둥지가 나타나요(`nest/` 쪽).

- 한 바퀴(기본 120초): ① 수집(X는 매 바퀴, 정책브리핑 · 백악관 문서 · 트루스소셜은 30분마다) → ② 최근 6시간 안에 가져온 미분류 발언만 `report.classify --redo <번호>` → ③ 분류됨 · 섹터 1개 이상 · 게시한 지 24시간 안 · 둥지 없음이면 `report.build --open <번호>` → ④ 새로 연 둥지가 있으면 `report.thumbnail`.
- 섹터가 0개인 발언은 열지 않아요(12/6 확정 그대로). 예전에 쌓인 미분류 발언, 지난 글 채우기(`--from`)로 들어온 하루 넘은 발언은 열지 않아요(분류 비용 · 엉뚱한 둥지를 막으려고).
- **같은 사건 거르기**(12/9 석이, `report/same_event.py`): 같은 발표가 정부 계정 게시물 · 보도자료 · 재게시처럼 여러 출처로 들어와도 둥지는 하나예요. 열기 직전에 최근 48시간 안에 연 둥지(와 이번 바퀴에 먼저 연 둥지)에 견줘요.
  - 1차로 좁히기: 같은 정부 쪽 · 섹터 1개 이상 겹침 · 게시 시각 48시간 안.
  - 글자가 90% 넘게 같으면(주소 빼고) 같은 사건이에요. 아니면 Claude API에 두 발언의 제목 · 한 줄 요약 · 게시 날짜만 보내 예/아니오로 받아요(원문 · 건수 · 종목은 보내지 않아요).
  - 같은 사건인데 그 둥지가 열려 있으면 열지 않아요. 닫혔으면 단계가 올라갔을 때(언급 → 계획 → 확정 → 시행)만 새로 열어요. 같은 공약의 되풀이는 열지 않아요(가안).
  - Claude를 부르지 못하면 그 바퀴에는 열지 않고 다음 바퀴에 다시 봐요. `--dry-run`은 돈이 들지 않게 글자로만 견줘요.
  - 묶은 기록은 아직 DB에 남기지 않아요(기록에 번호만 찍어요). 둥지 화면에 '같은 발표 다른 출처'를 보이려면 DB 변경이 따로 필요해요.
- **종목 0개면 열지 않아요**(12/9 석이): `report.build --open`이 열기 전에 종목 줄 수를 세어, 근거 있는 섹터가 없어 0줄이면 열지 않고 끝 코드 3을 돌려줘요(그래도 열려면 `--force`). 이미 둥지가 있는 발언(다시 채우기)은 그대로예요.
- 같은 사건 · 종목 0개로 열지 않기로 한 발언은 watch가 켜져 있는 동안 기억해서 바퀴마다 다시 묻지 않아요. watch를 다시 켜면 한 번 더 봐요.
- 수집기 하나가 실패해도(키 없음 · 한도) 다음 단계는 돌아요. 열기에 실패한 발언은 다음 바퀴에 다시 해요.
- 키는 맨 위 `.env`(각 명령이 스스로 읽어요). 키움은 부르지 않아요. 켜는 것은 키를 받은 관리자가 자기 컴퓨터 한 곳에서 해요. 두 컴퓨터에서 같이 켜지 않게 켜고 끌 때 팀 메신저에 알려요(12/9). 맥이 잠들면 멈춰요.
- 화면에는 건수와 번호만 찍어요. 시험: `report/tests/test_watch.py`(가짜 DB · 가짜 명령), `report/tests/test_same_event.py`(지어낸 발언 · 가짜 Claude).
- 자식 명령(수집 · 분류 · 열기 · 그림)에는 표준 입력을 비워서 넘겨요(12/9). 켠 터미널이 닫히면 물려받은 입력이 끊겨 자식 파이썬이 시작하자마자 죽었어요(12/9 09:42부터 수집이 바퀴마다 실패, 기록에는 `Bad file descriptor`). 터미널을 닫아도 돌게 하려면 아래 마지막 줄처럼 켜요. 기록은 `report/data/cache/watch.log`에 쌓여요.

```bash
uv run python -m report.watch --once --dry-run
uv run python -m report.watch --once
uv run python -m report.watch
nohup caffeinate -i uv run python -u -m report.watch < /dev/null >> report/data/cache/watch.log 2>&1 &
```

## 지난 발언의 닫힌 둥지 (`report/past_nests.py`, 12/9 석이 요청)

08 둥지 보관함에 2026년 1월부터 어제까지의 둥지를 채워요. 정부 계정 게시물(기본 출처 X · 트루스소셜) 가운데 분류됐고 섹터가 있는 발언마다 '그때 열렸다 24시간 뒤 닫힌' 둥지를 만들고(DB 함수 `open_past_nest`, DB 변경 33번), 리포트는 지금 둥지와 같은 규칙(`run_nest`)으로 채워요. 그 발언보다 앞선 기준일의 근거용 발언만 써서 답을 미리 보지 않아요.

- 10월부터의 발언(`role='replay'`)도 만들어요(12/9 석이). replay는 근거로 쓰지 않을 뿐이고(백테스트 점검용), 둥지는 똑같이 있어야 해요. 기본 기간은 1/1부터 게시한 지 24시간이 지난 발언까지(`--to`를 빼면)이고, 그 뒤 발언은 watch가 열린 둥지로 열어요.
- 시연에서 다시 흘려 보낼 발언에 닫힌 둥지가 이미 있으면 운영자 화면 '다시 열기'(`reopen_nest`)로 열어요(`open_nest`는 둥지가 있으면 막아요).
- watch와 같은 거르기: 같은 사건(`same_event.py`, 그 발언이 올라온 때 앞 둥지가 24시간 안이면 막고, 지났으면 단계가 올라갈 때만), 종목 0개.
- 지금 열리지 않아서 04 실시간 줄에 '뿅' 생기지 않아요. 스토리 줄은 최근에 연 10개라 지난 둥지는 08에서만 보여요.
- 12/9 DB: 1~9월 X는 한국 정부 계정 746건(섹터 있음 235건) · 미국 정부 계정 27건(섹터 있음 2건). 미국 쪽은 트루스소셜이 주 계정이라 1~9월 트루스소셜을 받아야 해요(`truth_social --from 2026-01-01`, 부를 때마다 1크레딧 · 20개씩) → 분류(`report.classify`) 뒤에 이 명령을 다시 돌려요.
- 12/9 Claude가 돌린 결과(한국 정부 계정 X): 대상 236건 → 둥지 70개(2/5~9/30, 모두 24시간 뒤 닫힘 · 종목 줄 1,511 · 원 안 그림 70), 같은 사건으로 뺀 것 25, 종목 0개로 뺀 것 141. 같은 날 10/1~12/8 발언으로 44개를 더 만들었어요(10월 21 · 11월 20 · 12월 3, 모두 24시간 뒤 닫힘 · 원 안 그림 44, 같은 사건 29 · 종목 0개 179). 미국 쪽은 아직 0개예요(12/9 오전 기준. 12/10 20:50 DB에는 1~9월 발언의 닫힌 둥지 266개 · 10월부터 발언의 닫힌 둥지 59개가 있어요). 백악관 문서(`report.collect.govinfo --from 2026-01-01`) → 분류 → `report.past_nests --sources policy_us`로 채울 수 있어요(GovInfo 게시 시각은 13:00으로 고정돼 있어요).
- 원 안 그림은 따로(`report.thumbnail`, 둥지마다 Claude API 한 번).
- 시험: `report/tests/test_past_nests.py`.

```bash
uv run python -m report.past_nests --dry-run
uv run python -m report.past_nests --limit 5
uv run python -m report.past_nests
uv run python -m report.thumbnail
```

## 발언 · 공시 수집 넓히기 (12/8, 석이 요청)

X 말고도 아래 일곱 곳에서 받아요(정책뉴스는 12/10부터 받지 않아요). 모두 `report/collect/`에 있고, 같은 명령 틀(`feeds.py`의 `run_cli`)을 써요. 실행은 키를 받은 관리자예요.

| 파일 | 받는 곳 | 넣는 곳 | 키(.env) |
| - | - | - | - |
| ~~`policy_kr.py`~~ | **12/10 석이가 뺌**: 정책브리핑 정책뉴스 API(공공데이터포털, 편집진 기사). 뉴스는 둥지를 여는 기준이 아니라 `watch`가 부르지 않고 손으로도 돌리지 않아요. 그날 정책뉴스로 연 둥지 20개는 지웠어요(발언 줄은 남김) | `statements` (`source='policy_kr'`, `source_ref`가 숫자만) | `POLICY_BRIEFING_SERVICE_KEY` |
| `press_kr.py` | 정책브리핑 보도자료 공개 목록 화면(경제 쪽 부처 일곱 곳, 가안, 12/10) | `statements` (`source='policy_kr'`, `source_ref='press-…'`, 한국 정부) | 없음 |
| `whitehouse.py` | 백악관 발표 RSS(whitehouse.gov/news/feed, 행정명령 · 팩트시트 · 성명 등, 인사 발표는 뺌, 12/10) | `statements` (`source='policy_us'`, `source_ref='wh-…'`, 미국 정부) | 없음 |
| `govinfo.py` | GovInfo 백악관 발표 문서(컬렉션 CPD, 문서 번호 DCPD-). 12/10 저녁부터 `watch`가 부르지 않아요(약 3주 늦게 올라옴, 석이). 지난 글을 손으로 받을 때만 | `statements` (`source='policy_us'`, 미국 정부) | `GOVINFO_API_KEY` |
| `truth_social.py` | groundsocial(트루스소셜 공개 게시물, 외부 서비스) | `statements` (`source='truth'`, 미국 정부) | `GROUNDSOCIAL_API_KEY` |
| `dart.py` | OpenDART 공시검색 | `disclosures` (`source='dart'`, 우리 국내 종목만) | `DART_API_KEY` |
| `sec_8k.py` | SEC EDGAR 회사별 공시 목록의 8-K | `disclosures` (`source='sec'`, 우리 해외 종목만) | `SEC_USER_AGENT`(이름 · 이메일) |

- **공시는 발언이 아니에요.** 회사가 낸 사실 기록이라 `disclosures`에 따로 두고, 둥지 열기 · 반응 판정 · 신호 계산에 쓰지 않아요. 둥지의 종목 시트 '관련 공시'(과거 신호와 투표 사이)에서 그 종목의 최근 30일 공시를 알려 주는 데만 써요(12/8 석이). 수집기는 제목 · 접수일 · 원문 주소만 넣고 본문은 DB에 두지 않아요.
- **공시 AI 요약**(`report/disclosure_summary.py`): 둥지에 나온 종목마다 새 공시 3개 가운데 요약이 빈 것만(화면은 12/9부터 30일 안 공시를 모두 보이지만, 요약은 비용 때문에 새것 3개만. 늘리려면 `PER_STOCK`) 원문(SEC 8-K 본문 + 보도자료 첨부 EX-99, DART 공시서류원본)을 받아 Claude API로 제목(`headline`) · 요약(`summary`, 해요체 2~3문장)을 받아요. 사실만, **숫자 없이**(숫자가 있으면 버려요. 언어 모델이 만든 숫자를 화면에 쓰지 않는 약속, 숫자는 '원문 보기'에서), 판단 · 권유 · 전망 말이 있으면 버려요(가안). 사람 이름은 쓰지 않고 대표이사 · 최대주주처럼 직책으로만 써요(12/8 석이, 지시로만 지킴). `--dry-run`은 DB에 쓰지 않고 `report/data/cache/disclosures/index.html`에 미리보기를 남겨요. 시험 `report/tests/test_disclosure_summary.py`.
- 발언 셋은 X처럼 원문을 고치지 않고 넣어요(HTML은 글자로만 바꿈). 이미 있는 글은 건너뛰어요(`source, source_ref` 유일). `role`은 X와 같은 규칙(9월 30일까지 `base`, 10월부터 `replay`).
- 명령: `--dry-run`(DB에 안 넣고 건수만, 읽기는 해요) · `--from YYYY-MM-DD`(그날부터 다시) · `--every 초`(계속). 처음 돌리면 정책브리핑 3일 · GovInfo 60일(백악관 문서가 6~7주 늦게 올라와요) · 트루스소셜 1일 · DART 60일 · SEC 60일(관련 공시가 60일을 보여요) 전부터 받아요.
- 확인한 근거와 확인하지 못한 것은 파일 맨 위 머리말에 적었어요. 확인 안 된 것: 정책브리핑 날짜 범위의 최대 길이(그래서 하루씩)와 시간대(한국시간으로 읽음), SEC 접수 시각(접수일만 씀).
- **보도자료**(`press_kr.py`, 12/10): 정책뉴스 API는 하루 11건쯤의 편집진 기사만 오후에 줘서, 부처가 아침부터 내는 보도자료가 빠졌어요(12/9 저녁~12/10 낮 새 둥지 0개의 한 원인). 공개 목록 화면(`pressReleaseList.do`)을 부처마다 날짜로 물어 제목 · 앞부분 · 날짜 · 부처만 넣어요. 받는 부처는 산업통상부 · 재정경제부 · 금융위원회 · 과학기술정보통신부 · 국토교통부 · 기후에너지환경부 · 공정거래위원회(가안, `DEPTS`). 목록에 시각이 없어, 새로 넣을 글은 본문 화면의 `datePublished`(초까지)를 게시 시각으로 둬요(12/12, 목록의 날짜와 같은 날이고 지금보다 앞일 때만). 못 읽으면 오늘 글은 가져온 시각, 지난날 글은 그날 09:00(추정)이에요. 처음 돌리면 오늘 것만 받아요. 화면 모양이 바뀌면 0건이 나오니 기록의 '받은 글' 건수를 봐요. watch가 30분마다 같이 불러요.
- **보도자료 본문**(12/10 도연 요청, 석이 · 현수 확인 필요): 목록의 앞부분은 말줄임('...')으로 끝나서 원문 화면에서 글이 중간에 끊겨 보였어요(12/10 DB: 보도자료 38건 가운데 25건, 그중 둥지가 열린 것 13개). 그래서 새로 넣을 글만 본문 화면을 한 번 더 받아요. 본문 화면의 '문서 보기' 틀이 첨부 문서를 쪽마다 HTML로 바꿔 둔 것이라(`<fn>.xml`의 쪽 수 → `<fn>.files/<쪽>.html`), 문단 글자만 모아 이어요(`fetch_body`). 글자는 고치지 않아요. 앞은 목록의 앞부분이 시작하는 자리부터(머리 표는 뺌), 뒤는 담당자 표 · 붙임 문서 앞까지예요(담당자 이름 · 전화번호 표와 그 뒤 붙임 문서는 넣지 않아요. 표의 머리는 부처마다 '담당 부서' · '담당부서' · '담당' · '책임자'로 달라 `is_end`가 함께 봐요. 자른 뒤에도 전화번호만 있는 문단이 남으면 그 본문은 쓰지 않아요). 본문을 못 받으면(문서 보기 틀이 없는 글 포함. 12/10 25건 가운데 1건) 전처럼 목록의 앞부분을 넣어요. `--refill`이 맨 위 `.env`를 읽지 않던 것은 12/10 밤에 고쳤어요. 이미 DB에 있는 글은 다시 받지 않아요(`Sink.known_refs`). 이미 앞부분만 들어간 글은 `uv run python -m report.collect.press_kr --refill`이 원문 칸을 전체 본문으로 채워요(먼저 `--refill --dry-run`. 원문 칸을 덮어쓰는 일이라 관리자가 시킬 때만, 우리말 칸이 원문과 같으면 같이 채우고 요약 · 분류 · 둥지는 그대로). 정책브리핑 화면은 글자를 공공누리 제1유형(출처표시)이라고 안내해요. 전체 글을 옮겨 싣는 쓰임은 준법 검토 필요예요.
- **백악관 발표**(`whitehouse.py`, 12/10): 미국 쪽은 GovInfo 문서가 6~7주 늦게 올라오고 정부 계정 게시물은 섹터가 거의 나오지 않아(12/10 트루스소셜 19건 중 섹터 2건, 미국 X 268건 중 3건) 실시간 미국 둥지가 열리지 않았어요. 한국 보도자료(`press_kr.py`)와 같은 자리로, 백악관이 그날 올리는 발표를 공개 RSS에서 받아요. 게시 시각은 RSS의 시각 그대로예요(지어낸 값 아님). 인사 발표(Nominations & Appointments)는 빼요. 처음 돌리면 하루 전부터 받아요. watch가 30분마다 같이 불러요. 화면의 출처 이름은 GovInfo 문서와 같이 '백악관'이에요.
- 비용 · 한도: 보도자료는 고른 일곱 부처만 해도 하루 수십 건이라 분류(Claude API) 비용이 늘어요(12/10 낮까지 산업통상부만 8건). 부처를 늘리려면 `press_kr.DEPTS`에 더해요. 트루스소셜은 부를 때마다 1크레딧이라 `--every`는 30분 이상만 받아요. SEC는 초당 8번 안으로 불러요.
- DB 변경 30번(`20261208140000_gov_sources_disclosures.sql`)이 먼저 필요해요(트루스소셜 `source`, `disclosures` 테이블).
- 시험: `report/tests/test_gov_sources.py`(가짜 응답, 지어낸 번호 · 회사 · 계정, 자리표시 글).

순서(관리자): DB 변경 30번 적용 → 하나씩 `--dry-run`으로 건수 보기 → 넣기 → 분류(`report.classify`) · 공시 요약(`report.disclosure_summary --limit 5 --dry-run` → 미리보기 확인 → `report.disclosure_summary`)

12/8 Claude가 석이 컴퓨터에서 돌린 `--dry-run`(DB에 안 넣음): 정책브리핑 12/7 11건 · GovInfo 60일 41건(목차 3건 뺌) · 트루스소셜 하루 3건(받은 20건 중, 남은 크레딧 98) · DART 12/7~8 공시 726건 중 우리 종목 250건 · SEC 12/1 뒤 해외 종목 548곳 8-K 93건.

```bash
uv run python -m report.collect.policy_kr --dry-run
uv run python -m report.collect.govinfo --dry-run
uv run python -m report.collect.truth_social --dry-run
uv run python -m report.collect.dart --dry-run
uv run python -m report.collect.sec_8k --dry-run
```

## 발언 분류 (`report/classify.py`, 12/6)

- 주제(`topic`)가 빈 발언만 Claude API(`claude-opus-5-5`)로 보내요. 한 번 분류한 발언은 다시 보내지 않아요.
- 받는 것: 한국어 번역(미국 발언만. 한국 발언은 원문을 그대로 써요), 제목, 한 줄 요약, 주제, 단계, 섹터 0~3개와 섹터마다 방향.
- 답은 정해 둔 JSON 모양으로만 받고, 코드가 한 번 더 검사해요(섹터가 62개 안에 있나, 3개 이하인가, 겹치지 않나, 값 목록 안인가). 틀리면 DB에 쓰지 않고 다음에 다시 해요.
- 섹터가 0개면 그 발언으로는 둥지를 열지 않아요. 인사·일정·선거 이야기처럼 산업에 닿는 정책이 없는 글이 그래요.
- DB에는 `statement_sectors`를 먼저 쓰고 `statements.topic`을 나중에 써요. 중간에 끊겨도 다시 돌리면 이어서 해요.
- 계정이 빈 발언('시연용')은 분류하지 않아요.
- 원문이 4,000자보다 긴 발언(백악관 발표 문서 등)은 통째 번역을 받지 않고 `korean_text`를 비워 둬요(12/8). 1만 자가 넘는 문서는 번역이 답 길이 한도를 넘어 잘렸어요. 분류 · 제목 · 한 줄 요약은 원문 전체를 읽고 만들어요. 기준은 `classify.py`의 `LONG_TEXT_CHARS`.
- 한 줄 요약 말투(12/7 석이가 정함): 게시물을 올린 정부 계정이 직접 말하듯 1인칭 존댓말('~하겠습니다', '~합니다', '~했습니다')로, 60자 안팎 한 문장이에요. 느낌표 · 감탄 · 구호 · 과장 없이 담담하게, 원문에 없는 사실 · 숫자 · 약속 · 해석은 더하지 않아요. 이름과 직함은 쓰지 않아요. 규칙은 `classify.py`의 `ONE_LINE_RULE` 한 곳에 있어요. 제목은 전처럼 3인칭이에요.
- 한 줄 요약만 다시 받기: `--resummarize nests`(둥지가 열린 적 있는 발언 모두) 또는 `--resummarize 7,12`. 섹터 · 유형 · 제목 · 번역은 그대로 두고 `statements.one_line`과, 둥지를 열 때 복사해 둔 `nests.one_line`을 같이 고쳐요. 느낌표나 쓰지 않는 말이 든 답은 버려요. `--dry-run`이면 Claude만 부르고 DB에 쓰지 않아요(건수만 찍어요).
- 긴 요약(12/9 도연 요청, 가안): `--summarize nests`(둥지를 연 발언 가운데 아직 없는 것, `--limit`을 주면 새것부터) 또는 `--summarize 7,12`(다시 받기). 둥지 게시물 '원문 보기' 화면의 'AI 요약' 칸에 쓰는 서너 문장(300자 안팎, 400자 넘으면 버림)이고 `statements.summary`에만 써요(DB 변경 35번 뒤). 한 줄 요약과 달리 3인칭 해요체로 내용만 간추려요. 원문에 없는 숫자, 느낌표, 쓰지 않는 말이 든 답은 버려요(`check_summary`). 규칙은 `classify.py`의 `SUMMARY_RULE`. `--dry-run`이면 Claude만 부르고 DB에 쓰지 않아요.
- 제목·한 줄 요약에 화면에 쓰지 않는 말(`scripts/check_wording.py`의 목록, 예: '대통령')이 있으면 그 답을 버리고 다음에 다시 해요. X의 HTML 기호(`&lt;` 등)는 되돌려서 보내요.
- 같은 계정이 사흘 안에 거의 같은 글(90% 이상 같음, 주소 빼고)을 올리면 번역·요약은 글마다 받고, 주제·단계·섹터·방향은 먼저 올린 글에 맞춰요. 고쳐 다시 올린 글이 다른 칸으로 세어지지 않게 하려는 것이에요.
- 세금: 깎거나 감면·보조금이면 `subsidy_tax`, 늘리거나 감면·유예를 끝내면 `reg_tighten`으로 고르게 했어요(값 목록은 그대로, 고르는 기준만 적음. 12/6 20건·50건 시험에서 갈려서).
- 정한 발언만 다시 분류: `uv run python -m report.classify --redo 7,12`. 예전 섹터가 새 답에 없으면 그 줄을 지우고 몇 줄 지웠는지 알려 줘요(DB 변경 16번의 지우기 권한이 필요해요).
- 화면에는 건수만 찍어요(주제·단계 분포, 섹터 0개 건수, 섹터·주제·방향 칸 중 5건 이상인 칸 수). 원문과 요약은 찍지 않아요.
- 키: 루트 `.env`의 `ANTHROPIC_API_KEY`(또는 `ant auth login`), `SUPABASE_SECRET_KEY`. 실행은 관리자.
- 시험: `report/tests/test_classify.py`(가짜 답).

순서: 설치 → 20건 건수만 보기(DB에 안 씀) → 20건 쓰고 눈으로 확인 → 남은 것 모두. 명령 줄 끝에 `#` 설명을 붙이지 않아요(zsh가 인자로 읽어요).

```bash
uv sync
uv run python -m report.classify --limit 20 --dry-run
uv run python -m report.classify --limit 20
uv run python -m report.classify
uv run python -m report.classify --resummarize nests --dry-run
uv run python -m report.classify --resummarize nests
```

## 스토리 원 안 그림 (`report/thumbnail.py`, 12/6)

04 커뮤니티 탭 키웃키웃 카드의 원 안 그림이에요. 피그마 04 메모: "원 안의 그림은 발언의 주요 섹터 키워드로 만든 생성 이미지예요(글자·로고·얼굴 없음)".

- 그림이 빈 둥지(`nests.thumbnail_svg`가 null)만 골라 Claude API(`claude-opus-5-5`)에 SVG를 받아요. 한 번 그린 둥지는 다시 보내지 않아요(`--redo 4,7`로 다시).
- 보내는 것은 그 둥지 섹터의 이름과 설명뿐이에요. 발언 원문·제목·말한 사람은 보내지 않아요.
- 그림 규칙: 정사각형(viewBox 0 0 56 56) 평면 일러스트. 글자·숫자·로고·국기·사람·얼굴, 주가 방향을 떠올리게 하는 표시(화살표 그래프 등)는 넣지 않아요.
- 받은 SVG는 코드가 허용 목록(태그 14개, 속성 목록, 같은 그림 안의 `url(#id)`만)으로 걸러요. 하나라도 벗어나면 버리고 다음에 다시 해요. 화면은 `<img>`로만 그려요.
- `--dry-run`은 Claude를 부르지만 DB에 쓰지 않고, `report/data/cache/thumbnails/index.html`에 미리보기를 남겨요(저장소에 올리지 않음).
- DB 변경 18번(`20261206230000_nest_thumbnails.sql`)이 먼저 필요해요. 키는 분류와 같아요. 실행은 관리자.
- 시험: `report/tests/test_thumbnail.py`(가짜 답).

```bash
uv run python -m report.thumbnail --limit 3 --dry-run
uv run python -m report.thumbnail --limit 3
uv run python -m report.thumbnail
```

## 비슷한 과거 발언 찾기 규칙 (12/6 확정, 12/8 임베딩을 더함)

**12/8 석이가 정함: 임베딩을 써요.** 먼저 SQL로 같은 섹터 · 같은 방향 · 근거용 · 앞선 기준일 · 이벤트 대표만 남기고, BGE-M3(우리 컴퓨터에서 돎) 벡터의 코사인 순으로 후보를 뽑은 뒤, Claude API가 후보마다 같은 정책 대상 · 방향인지 확인해요. 코사인은 순서를 정하는 데만 쓰고, 문턱 값은 사람이 단 정답 세트로 정해요(가안). 유사도 값은 화면에 내지 않아요. BERTScore는 쓰지 않아요(BLEU · ROUGE · BERTScore는 번역 · 요약 평가에만). 무엇을 벡터로 만들지(원문 앞부분 또는 요지 한 줄), 재정렬 모델을 넣을지는 정답 세트로 견줘 정해요. 확인한 기준일이 5개가 안 되면 아래 유형 라벨 방식으로 넓혀요. 코드는 PR #139(`report/embed.py`, `report/semantic.py`)를 이 결정에 맞춰 고쳐 합쳐요.

**12/10 저녁 견주기**(`report/similar_compare.py`, DB에 쓰지 않음): 위 방식(같은 섹터 · 같은 방향 · 근거용 · 앞선 기준일 → BGE-M3 코사인 상위 20개 → Claude 확인 → 확인한 기준일이 5개 미만이면 지금 방식)을 열린 둥지 19개의 섹터 30개에 돌려 지금 방식과 견줬어요. 모집단 1~25건, Claude 확인 30번(답 없음 0). 같은 정책으로 확인된 과거 발언이 30개 섹터 모두 0건이라 모두 지금 방식으로 넓혔고, 건수가 바뀐 종목은 0개예요. 근거용 발언(1~9월) 가운데 세부 정책까지 같은 발언이 적어서로 보여요(추정). 그래서 화면의 건수는 지금 방식 그대로예요. 표는 `report/data/cache/similar_compare/`(저장소에 올리지 않음)에 남고, 화면에는 번호와 건수만 찍어요. BGE-M3는 `torch`가 딸려 와 무거워서 따로 깔아요.

```bash
uv sync --group similar
uv run --group similar python -m report.similar_compare --limit 2
uv run --group similar python -m report.similar_compare
```

아래는 12/6에 정한 유형 라벨 방식이에요. Claude API가 발언마다 유형을 붙이고, SQL로 찾아요.

| 유형 | 어디에 붙나 | 값 (초안. 실제 발언을 보고 고쳐요) |
| - | - | - |
| 인물 `actor` | 발언 | 한국 정부 `kr_gov` · 미국 정부 `us_gov` |
| 주제 `topic` | 발언 | 관세·무역 `trade` / 보조금·세제 지원 `subsidy_tax` / 규제 강화 `reg_tighten` / 규제 완화 `reg_ease` / 공공 투자·산업 육성 `public_invest` / 금융·통화 `finance` / 외교·안보 `security` / 그 밖 `other` |
| 단계 `stage` | 발언 | 언급·검토 `mention` / 계획 발표 `plan` / 확정·서명 `confirmed` / 시행 `in_effect` |
| 방향 `direction` | 발언과 섹터의 짝 | 지원 `support` · 부담 `burden` · 중립 `neutral` |

- 방향은 발언이 그 섹터를 돕는 내용인지 누르는 내용인지예요. 주가가 오를지를 뜻하지 않아요.
- **찾는 순서** (둥지의 섹터마다 한 번 정해요. **기준은 5건**)
  - 0번째: 섹터·주제·방향·단계·인물이 모두 같은 과거 발언
  - 1번째: 5건 미만이면 단계를 넓혀요 (섹터·주제·방향·인물이 같은 발언)
  - 2번째: 그래도 5건 미만이면 인물도 넓혀요 (섹터·주제·방향이 같은 발언)
  - 3번째: 그래도 5건 미만이면 주제도 넓혀요 (섹터·방향이 같은 발언). **12/6 더함**: 분류 1,296건으로 세어 보니 백테스트 발언·섹터 짝 137개 중 2번째까지 5건을 찾은 것은 24개(18%), 3번째까지는 63개(46%)였어요. 주제를 6묶음으로 합쳐도 29개(21%)라 효과가 작았어요. 그래서 5건 기준은 낮추지 않고 단계를 하나 더했어요(석이가 Claude에게 맡김. 팀원2 확인)
  - 그래도 5건 미만이면 그 섹터는 '근거 부족'이에요
- 섹터와 방향은 넓히지 않아요.
- 몇 번째에서 찾았는지(`match_level` 0·1·2·3)를 저장해요. 넓혀 찾았으면 화면에 밝혀요.
- **종목마다**: 판정이 나온 사례(상승·하락·무반응)가 5건 미만이면 그 종목 줄만 '근거 부족'이에요.
- 과거 사례는 근거용 발언(`role='base'`)만, 그리고 **기준일이 대상 발언의 기준일보다 앞선 것**만이에요. 같은 기준일이면 같은 이틀의 주가를 보게 되어 답을 미리 보는 셈이라 빼요. 자기 자신과 뒤의 발언도 넣지 않아요.
- **세는 법**(12/6 확정): 같은 섹터·같은 유형·같은 기준일의 발언은 한 건으로 세요. 같은 이틀의 주가 움직임을 여러 번 세지 않으려는 것이에요. 종목의 사례도 기준일마다 한 건이에요. 5건 기준은 이렇게 센 건수에 걸어요.
- 5건은 데이터 양을 어림해 정한 값이에요. 발언을 분류한 뒤 칸마다의 건수 분포를 뽑아 다시 확인해요. '근거 부족'이 너무 많으면 기준을 낮추지 말고 주제를 합쳐요.
- 값의 영문 이름과 `match_level`은 초안이에요. migration을 쓸 때 관리자가 확정해요. 노션 15절의 `statements`에는 이미 `speaker`·`country`·`topic`·`direction`·`stage` 칸이 있어요. 인물은 `country`와 겹치니 하나로 정하고, 방향은 `statement_sectors`로 옮겨요.

## 리포트 만들기 (`report/similar.py`, `report/build.py`, 12/6)

- `similar.py`의 `find_similar()`가 위 규칙(0~3단계, 기준일 5개)으로 찾아요.
- `build.py`
  - `--coverage`: 근거 수 점검. 주가가 없어도 돼요. DB에 쓰지 않고 단계별 건수만 찍어요.
  - `--reactions`: 분류된 발언 × 그 섹터의 **국내** 종목마다 `judge()`로 판정해 `reactions`에 넣어요. 키움 일봉·지수 일봉이 DB에 있어야 해요.
  - `--nest <둥지 id>`: 그 둥지의 `nest_sectors`(match_level), `nest_similar`(최근 20개), `nest_signals`(종목마다 건수)를 채워요. 근거 부족 섹터는 종목 줄을 만들지 않아요.
  - `--candidates`: 둥지를 열 만한 발언 목록(백테스트 발언). 발언 번호, 게시일, 근거 있는 섹터 수, 사례 5건 이상인 종목 수만 찍어요. DB에 쓰지 않아요.
  - `--open <발언 id>`: DB 함수 `open_nest`로 그 발언의 둥지를 24시간 열고, 바로 `--nest`처럼 채워요. 이미 둥지가 있으면 그 둥지를 다시 채워요. 열린 둥지는 웹(kiwoot.vercel.app)에 바로 보여요.
- 거래일 달력은 KOSPI 지수 일봉의 날짜예요. 지수 자료가 없는 날(앞으로의 날)은 평일로 어림하고, 그날의 반응은 계산하지 않아요.
- 미국 종목도 국내와 같은 규칙으로 계산해요(12/10 석이 요청). 다른 것은 셋뿐이에요(가안): 기준일은 미국 정규장 마감 16:00(뉴욕시간, 서머타임 반영) 전이면 그날 · 아니면 다음 거래일, 거래일 달력은 SPY 일봉 날짜, 시장 지수는 SPY(키움에 미국 지수 일봉 TR이 없어 S&P 500 ETF로 대신). SPY 일봉이 없으면 미국 종목은 모두 '근거 부족'으로 남아요. 가격은 달러 그대로(수익률이라 단위는 상관없어요).
- 시험: `report/tests/test_similar.py`, `report/tests/test_build.py`.

순서(관리자): DB 변경 16번 적용 → 근거 수 점검 → (키움 일봉·지수를 받은 뒤) 반응 계산 → 후보 보기 → 둥지 열고 채우기.

```bash
uv run python -m report.build --coverage
uv run python -m report.build --reactions
uv run python -m report.build --candidates
uv run python -m report.build --open 1234
```

12/6 실행 결과: 국내 957종목 일봉(2025-06-02~2026-12-04)과 코스피·코스닥 지수를 넣고 반응을 계산했어요. 판정 none 8,381 · up 470 · down 468 · excluded 345 · insufficient 171.

## 하루 한 번 업데이트 (`report/update.py`, 12/6)

'키움 주가 받기'의 (3)이에요. 평일 장 마감 뒤(오후 4시 뒤) 석이 컴퓨터에서 한 번 돌려요.

1. 지수 일봉: DB의 마지막 날 10일 앞부터 받아 덮어써요.
2. 국내 종목 일봉: 종목마다 DB의 마지막 날부터 이어 받아요(`load_daily`와 같음. 수정주가가 바뀐 종목은 처음부터).
3. 과거 반응: 전체를 다시 계산해요. 이틀 창이 끝나지 않아 '근거 부족(다음 거래일 자료가 아직 없음)'이던 발언이 이때 판정돼요. 바뀐 줄을 '전→후'로 세어 찍어요.
4. 지금 열린 둥지(닫히지 않았고 닫힐 시각 전)를 다시 채워요. 섹터가 없는 시연용 둥지는 건너뛰어요.
5. 분류 안 된 발언 수를 알려 줘요. 분류는 Claude API 비용이 들어 따로 돌려요(`uv run python -m report.classify`).

- 오후 4시(한국시간) 전에 돌리면 어제까지만 받아요. 장중에 받으면 끝나지 않은 오늘 값이 종가로 들어가요.
- `--dry-run`은 키움을 부르지 않고 DB에 쓰지 않아요(마지막 날짜, 열린 둥지, 분류 안 된 발언 수만). `--skip-prices`는 1·2를 건너뛰어요.
- 시험: `report/tests/test_update.py`(지어낸 시각·둥지·판정).

```bash
uv run python -m report.update --dry-run
uv run python -m report.update
```

### 예약 실행 (`report/schedule.py`, 12/6)

맥의 예약 실행(launchd)으로 평일 16:30에 `uv run python -m report.update`를 저절로 돌려요. 거는 것은 석이가 해요(Claude는 걸지 않아요. 예약이 키움을 부르기 때문이에요).

- 그 시각에 맥이 잠들어 있으면 깨어난 뒤 한 번 돌아요. 다음 날 오전에 깨도 update.py가 어제까지만 받아요.
- 키움은 IP를 등록한 곳에서만 받아요. 다른 와이파이에 있으면 일봉 받기가 실패하고, 반응·둥지 단계는 돌아요.
- 기록은 `report/data/cache/update.log`(저장소에 올리지 않음). 설정 파일은 저장소 밖 `~/Library/LaunchAgents/com.kiwoot.update.plist` 하나예요.
- 시험: `report/tests/test_schedule.py`(설정 내용만. launchctl은 부르지 않아요).

```bash
uv run python -m report.schedule
uv run python -m report.schedule --install
uv run python -m report.schedule --status
uv run python -m report.schedule --run-now
uv run python -m report.schedule --uninstall
```

## 백테스트 점검 (`report/backtest.py`, 12/6)

기획서 06 Validation의 '일치율'(인물별·주제별)에 쓰는 내부 점검이에요. 화면에 쓰지 않고 DB에도 쓰지 않아요.

- 대상: 10·11월 발언(`replay`)마다 근거 있는 섹터의 국내 종목 중 과거 사례가 5건 이상인 종목. 과거 사례는 화면과 똑같이 근거용 발언의 앞선 기준일로만 세요.
- 견주는 것: 과거 쏠림(상승이 많음·하락이 많음·같음) × 그 발언 뒤 실제 판정(상승·하락·무반응). 과거에 움직인 비율(0%·1~19%·20% 이상) × 실제로 움직였나. 인물별·주제별로도 나눠요.
- 같은 종목·같은 기준일은 한 번만 세요. 겹치면 가장 좁은 단계에서 찾은 발언의 건수를 써요.
- ⑤ 날짜 단위: 같은 날·같은 섹터 종목은 함께 움직여 독립된 사례가 아니라서 (기준일, 섹터)를 한 묶음으로 다시 세요. 묶음의 과거 쏠림은 상승·하락 건수의 합, 실제는 그날 오른 종목이 많으면 상승·내린 종목이 많으면 하락·같으면 엇갈림·없으면 무반응. 12/6 첫 결과(종목 단위)는 움직인 45줄 중 과거 쏠림과 방향이 같은 줄이 13줄이었어요.
- 실제 판정이 근거 부족·제외면 표에서 빼고 따로 세요. 12/5 이후 발언은 아직 지수 자료가 없어 빠져요.
- 결과는 건수 표예요. 화면·발표에서 '맞힌 확률'로 말하지 않아요. 발표에 쓸 때 문장은 팀과 정해요.
- `--csv report/data/cache/backtest.csv`: 줄마다의 번호·날짜·건수(원문 없음). `report/data/cache/`는 저장소에 올리지 않아요.
- 시험: `report/tests/test_backtest.py`(지어낸 판정).

```bash
uv run python -m report.backtest
uv run python -m report.backtest --csv report/data/cache/backtest.csv
```

## 과거 반응 판정 규칙 (기획서 04가 기준)

- 재는 것: 발언일과 다음 거래일의 **2일 누적 초과수익률**(지수 대비. 정확한 식은 기획서 04를 따라요)
- 기준선: 추정 구간에서 구한 σ. **±1.41σ**를 넘으면 상승·하락, 안 넘으면 무반응
  - σ는 추정 구간 일별 초과수익률의 표준편차, 기준선은 √2 × σ(≈ 1.41σ, 이틀 초과수익률의 1표준편차)예요.
  - 12/9 석이가 바꿨어요. 처음 기준은 1.96 × √2 × σ(≈ 2.77σ, 95%)였는데 무반응이 약 90%라 상승·하락이 거의 보이지 않았어요. 그래서 '상승·하락'의 뜻이 '통계적으로 드문 움직임'에서 **'그 종목이 평소 이틀 동안 움직이는 폭을 넘은 날'**로 바뀌었어요. 화면 · 발표 · 기획서 04에서도 '의미 있는 반응'이 아니라 '평소보다 크게 움직인 날'이라고 말해요. 둥지 · 종목마다 기준을 다르게 두지 않아요. 같은 섹터 발언의 판정 날짜(발언일과 다음 거래일)는 추정 구간에서 빼요.
- 추정 구간: 발언 **20거래일 전**부터 과거로 **쓸 수 있는 날 120거래일**. 같은 섹터 발언의 판정 날짜처럼 뺀 날이 있으면 **뺀 만큼 더 과거로** 늘려 채워요(12/10 석이가 바꿈, 최대 240거래일 앞까지는 가안). 그래도 쓸 수 있는 날이 **80일 미만**이면 '근거 부족'(insufficient)
  - 처음 규칙은 '그 앞 120거래일'에서 빼기만 했어요. 발언이 많은 섹터는 남은 날이 80일 아래로 떨어져, 12/10 반응 판정 32,724건 가운데 4,324건이 이 이유로 '근거 부족'이었어요(예: 둥지 357번 운송 섹터, 7 · 8월 발언의 남은 날 69 · 70일). 뜻(평소 움직임을 같은 섹터 발언 날을 뺀 깨끗한 날로만 잰다)은 그대로예요.
- 빼는 것(excluded): 거래정지, 상장 140거래일 미만
- 가격은 수정주가

이 규칙이 바뀌면 이 글, 코드, 테스트를 같이 고쳐요. 규칙을 Claude가 임의로 바꾸지 않아요.

코드(12/6): `report/reaction.py`의 `judge()`가 종목 하나를 판정하고, `count_signal()`이 기준일마다 한 건으로 세요(5건 미만이면 `enough=False`). 기준일은 `base_date_for()`(시장의 마감 시각·시간대를 넘겨요). 시험은 `report/tests/test_reaction.py`(지어낸 가격, 손 계산 값), 돌리기: `python3 -m unittest discover -s report/tests -t .` (GitHub 검사에서도 돌아요). 기획서 04의 식(시장모형 α·β, 같은 섹터 판정 날짜를 뺀 추정 구간, σ)을 따르고 기준선은 12/9부터 ±√2×σ, 추정 구간은 12/10부터 뺀 날만큼 과거로 늘리며, 글이 정하지 않은 곳은 코드 맨 위에 '코드로 정한 해석'으로 적었어요. 팀원2가 확인해요.

## 키움 주가 받기 (`report/kiwoom/`, 12/6)

정한 흐름: (1) 처음 한 번 국내 종목 전체와 지수의 일봉을 2025-06-01부터 받아 `prices_daily`·`index_daily`에 넣고 과거 반응을 계산해요. (2) 새 발언이 오면 DB에 있는 값으로 둥지를 바로 열고, 그 섹터 종목만 키움으로 빠진 날을 채워요(둥지 열기를 막지 않아요). (3) 장 마감 뒤 하루 한 번 새 날짜와, 이틀 창이 끝난 발언의 반응을 채워요.

- 키는 루트 `.env`에 석이가 넣어요: `KIWOOM_APP_KEY`, `KIWOOM_SECRET_KEY`, `KIWOOM_MOCK`(1이면 모의투자 주소). DB 적재에는 `SUPABASE_URL`(또는 `NEXT_PUBLIC_SUPABASE_URL`), `SUPABASE_SECRET_KEY`도 써요.
- 실행은 석이가 IP를 등록한 컴퓨터에서만 해요. Claude는 부르지 않아요.
- 파일: `client.py`(토큰, 이어받기 `cont-yn`·`next-key`, 429 · 한도 초과 다시 시도, 0.4초 간격으로 초당 2.5번 이하. 키움 시세 · 차트 TR 한도가 12/9부터 임시로 초당 3번이라서예요. 키움을 부르는 명령은 한 번에 하나만 돌려요), `daily.py`(일봉 모양), `probe.py`(응답 모양만 보기), `load_daily.py`(DB 넣기). 시험은 `report/tests/test_kiwoom.py`(가짜 응답).
- 확인된 것: 토큰 발급 au10001, 종목 일봉 ka10081(`/api/dostk/chart`, 수정주가 `upd_stkpc_tp=1`, 목록 `stk_dt_pole_chart_qry`). 12/6 키움 공식 저장소(Kiwoom-REST-API `9234fda`)의 예제·스펙과 대조해 같았어요.
- 지수 일봉 ka20006(목록 `inds_dt_pole_qry`): 12/6 석이가 probe로 응답 모양을 확인해서 풀었어요. 공식 스펙에서 코드 001=종합(KOSPI)·101=종합(KOSDAQ), 지수 값은 소수점을 뗀 100배 값인 것을 확인했어요(수익률에는 영향 없음).
- 미국 종목 일봉(12/10): '미국주식 일 차트' usa06012(`POST /api/us/chart`, 몸통 `stex_tp`(NA AMEX · ND NASDAQ · NY NYSE) · `stk_cd` · `strt_dt` · `upd_stkpc_tp=1` · `exrt_appl_tp=0`, 목록 `result_list`, 가격 USD)를 공식 저장소 9234fda의 예제 · 스펙과 대조해 `daily.py`의 `fetch_us_daily`로 썼어요. `strt_dt`(시작일자)가 과거로 가는지 앞으로 가는지는 스펙에 없어서 두 경우 모두 맞게 모아요(추정 전). 거래소 구분은 섹터 DB의 `kiwoom_market`(AMEX · NYSE · NASDAQ)에서 바꿔요. 미국 지수 일봉 TR은 없고(지수 목록 usa10102만 있음) SPY 일봉을 `index_daily`의 `SPY`로 넣어요(SPY의 거래소 구분은 NA → NY → ND 차례로 물어요, 추정). 시가총액은 `market_cap --us`가 usa20100의 `mac`(천USD)을 같은 응답의 `base_exrt`(키움 환율)로 원화 억원에 바꿔 넣어요(억원 = mac × 1,000 × 환율 ÷ 1억). 국내와 단위가 같아 한 목록에서 시가총액순으로 섞여요. 시험은 `report/tests/test_kiwoom.py`(가짜 응답).
- 12/10 석이 확인: NVDA `--us --code NVDA --dry-run`이 요청 5번에 385일(2025-06-02~)을 받았어요. 날짜는 **미국 날짜**예요(2025-07-04 · 11-27 휴장일이 비고 07-03 · 11-28이 있음). 다만 뉴욕 장이 열리기 전에도 그날 줄이 와서(한국 12/10 오후에 12/10 줄), 정규장(뉴욕 16:00)이 끝난 날까지만 써요(`us_last_complete_day`).
- 시가총액(12/6): `market_cap.py`가 주식기본정보 ka10001(`/api/dostk/stkinfo`)의 `mac` 칸을 `stocks.market_cap`에 넣어요(단위 억원은 공식 스펙으로 확인, 화면은 정렬에만 써요. DB 칸 설명의 '추정'은 DB 변경 17번 그대로예요). 12/6 석이가 `--code 005930 --dry-run`으로 값이 나오는 것을 확인했어요(삼성전자 1,116조 원 규모, 억원 단위와 맞음). `mac` 칸이 없으면 응답 칸 이름만 찍고 멈춰요. DB 변경 17번(그 두 칸 고치기 권한)이 먼저 필요해요. 시험은 `report/tests/test_market_cap.py`.
- 12/6 확인: 삼성전자(005930) 2025-06-02~2026-12-04 370일이 DB에 들어갔어요(요청 2번).
- 수정주가가 바뀌면(분할 등) 겹치는 날의 종가가 0.5% 넘게 다르니 그 종목을 처음부터 다시 받아요.
- 실시간 체결(12/10 석이 요청, `realtime.py`): `quotes.py`를 대신해요(둘을 같이 돌리지 않아요). 키움 웹소켓(`wss://api.kiwoom.com:10000/api/dostk/websocket`)에 LOGIN → REG(0B 주식체결, KRX 종목코드)를 보내고, 체결마다 오는 `values`의 10(현재가) · 12(등락율)를 받아요. 공식 저장소 9234fda의 `ws_client.py` · `packets.py` · 스펙 '주식체결(0B)'과 대조했어요(실제 연결은 석이가 처음 돌릴 때 확인). 현재가 · 등락율이 한 체결에서 같이 와서 둘의 기준이 같아요. 1초에 한 번 바뀐 종목만 `live_quotes`에 넣고 Supabase Realtime 공개 채널 `live-quotes`(알림 `quotes`)로 보내요. PING은 받은 그대로 돌려보내고, 끊기면 5초 뒤 다시 붙어요. 처음 붙을 때 ka10001로 한 번 값을 채워요(`--no-seed`면 안 함). 장 밖에는 체결이 오지 않아요. `websockets` 패키지가 필요해 `uv sync`를 먼저 해요. 시험은 `report/tests/test_realtime.py`.
- 현재가 중계(12/10 석이 요청, `quotes.py`): 03 · 04 영웅문S# 영역의 가격 · 등락률을 실제 값으로 보여 주려고, 주식기본정보 ka10001의 `cur_prc`(현재가, 부호를 뗌) · `flu_rt`(등락률, 부호 그대로)를 10초마다 받아 `live_quotes`(DB 변경 40번)에 덮어써요. 화면은 Vercel에서 돌아 키움을 부를 수 없어서 석이 컴퓨터가 중계해요. 받는 종목은 `nest/lib/demo-community.ts`에 `stockId`가 적힌 국내 종목(지금 11개, 종목코드는 섹터 DB 파일)이고 미국 종목은 빼요. 두 칸 이름은 공식 스펙 기준 **추정**이라 처음엔 `--once --dry-run`으로 값을 봐요(`cur_prc` 칸이 없으면 칸 이름만 찍고 멈춰요). 한 바퀴에 11번이라 0.4초 간격으로 5초쯤 걸려요. 키움을 부르는 다른 명령(update · load_daily)과 같이 돌리지 않아요(한도를 나눠 써요). 장이 닫혀 있으면 값이 바뀌지 않아요. 시험은 `report/tests/test_quotes.py`. 현재가 · 등락률을 화면에 다시 내보내는 쓰임(시세 재배포)은 준법 검토 필요예요.

돌리는 순서(석이): 응답 모양 보기 → 한 종목 건수만(DB에 안 씀) → 한 종목 넣기 → 지수 넣기(종목 하나와 같이) → 국내 전체와 지수(오래 걸려요)

```bash
uv run python -m report.kiwoom.probe ka10081 /api/dostk/chart '{"stk_cd":"005930","base_dt":"20261204","upd_stkpc_tp":"1"}' --oldest
uv run python -m report.kiwoom.load_daily --code 005930 --dry-run
uv run python -m report.kiwoom.load_daily --code 005930
uv run python -m report.kiwoom.probe ka20006 /api/dostk/chart '{"inds_cd":"001","base_dt":"20261204"}'
uv run python -m report.kiwoom.load_daily --index --code 005930
uv run python -m report.kiwoom.load_daily --index
uv run python -m report.kiwoom.load_daily --us --code NVDA --dry-run
uv run python -m report.kiwoom.load_daily --us --index --code NVDA
uv run python -m report.kiwoom.load_daily --us
uv run python -m report.build --reactions
uv run python -m report.kiwoom.market_cap --code 005930 --dry-run
uv run python -m report.kiwoom.market_cap
uv run python -m report.kiwoom.market_cap --us --code NVDA --dry-run
uv run python -m report.kiwoom.market_cap --us
uv run python -m report.kiwoom.quotes --once --dry-run
uv run python -m report.kiwoom.quotes --once
uv run python -m report.kiwoom.quotes --every 10
uv sync
uv run python -m report.kiwoom.realtime --dry-run
nohup uv run python -u -m report.kiwoom.realtime < /dev/null >> report/data/cache/realtime.log 2>&1 &
```

## 코드 작성 약속 (12/6, 키움 공식 저장소를 본보기로)

새 코드부터 따라요. 이미 있는 코드를 한꺼번에 고쳐 쓰지 않아요.

- **키움 API를 부르는 파일 맨 위**에 공식 예제와 같은 머리말을 둬요: `api_id`, `api_name`, `api_url`, `menu_path`, `official_example`(키움 공식 저장소 안의 예제 경로), `checked`(대조한 날짜와 판). 보기: `report/kiwoom/market_cap.py`.
- 요청 칸·응답 칸·단위는 **공식 스펙**(키움 공식 저장소의 `kiwoom/_data/kiwoom_api_spec.json`)이나 공식 예제로 확인하고 근거를 적어요. 확인하지 못한 것은 '추정'이라고 적어요. 스펙을 읽는 것은 키움 API를 부르는 것이 아니에요.
- **다른 파일에서 부르는 함수**에는 설명 글(docstring)을 같은 틀로 써요: 한 줄 요약 → `Args:` → `Returns:` → `Raises:`. 말투는 해요체.
- 긴 함수는 `# 1. …`, `# 2. …`처럼 단계 주석을 달아요. 주석에는 '무엇'보다 '왜'를 적어요(키움 공식 코드의 "키움은 업무 오류도 HTTP 200으로 보낸다" 같은 것).
- 오류 문구는 무엇이 틀렸고 다음에 무엇을 하면 되는지 적어요. 키와 원문은 넣지 않아요.
- 상수는 파일 위쪽에 대문자로 모아요(`API_ID`, `PATH` 등).

## 지킬 것

- **숫자는 테스트로 증명해요.** 반응 판정과 집계에는 손으로 계산한 값과 견주는 테스트를 꼭 둬요(`report/tests/`). 테스트용 가격은 지어낸 숫자열을 써요. 실제 시세는 저장소에 올리지 않아요.
- **언어 모델에게 계산을 시키지 않아요.** Claude API가 하는 일은 번역, 요약, 섹터 고르기뿐이에요. 건수, 수익률, 날짜 계산은 코드가 해요.
- **섹터와 종목은 파일에서만.** `report/data/reference/`의 섹터 DB(섹터 62개 N01~N62, 종목 1,505개, 종목 ID는 U0001·K1018 같은 모양)를 읽어요. 종목코드를 기억으로 적지 않아요. 모델이 고른 섹터가 62개 안에 없으면 버려요.
- **키가 필요한 실행은 키를 받은 관리자가 자기 컴퓨터에서 해요**(12/9부터 석이 · 도연 · 현수, 12/10부터 `star983055` · `swlee129-dev`도). Claude API와 Supabase 적재가 그래요. 키움 수집은 석이만 해요. 시연 데이터 준비(둥지 열기·채우기, 원 안 그림)는 관리자가 시키면 Claude가 돌려요(루트 `CLAUDE.md` 3절 4번). 시험은 늘 가짜 응답(fixture)으로 하고, 실제로 돌린 결과(건수)는 돌린 사람이 PR에 적어요.
- **키움**: 수집 코드는 `report/kiwoom/`에 쓰기만 해요. 실행하지 않아요. 받은 원본은 `report/data/raw/`에 두고 저장소에는 올리지 않아요(.gitignore).
- **실존 인물의 발언을 고치지 않아요.** 원문은 그대로 두고, 번역과 요약은 따로 칸을 둬요. 요약에 원문에 없는 내용을 더하지 않아요. 인물에 대한 평가를 적지 않아요. 한 줄 요약은 1인칭 존댓말로 옮기지만(12/7 석이가 정함, 루트 `CLAUDE.md` 3절 9번) 실제 게시물의 뜻만 옮겨요.
- 설치할 것이 생기면 저장소 맨 위 `pyproject.toml`에 적고 `uv lock`으로 `uv.lock`을 다시 만들어요(12/6부터. 예전 `report/requirements.txt`는 없어졌어요). 처음 한 번은 `brew install uv` → `uv sync`. 시험(`python3 -m unittest …`)은 표준 라이브러리만 써서 uv 없이도 돌아요.

## 둥지 리포트 글 (12/8 석이가 정함)

- 틀과 공통점 문장으로 나눠요(루트 `CLAUDE.md` 4절 예외).
- **틀(코드)**: 섹터마다 비슷한 과거 발언 건수와 찾은 방법, 종목마다 "○건 중 상승 ○ · 하락 ○ · 무반응 ○"(`nest_signals` 그대로), 근거 부족 문장, 맨 끝 안내.
- **Claude API**: 섹터마다 '비슷한 과거 발언이 어떤 정책이었는지' 한두 문장. 과거 발언의 제목 · 요지만 보내요. 건수 · 종목 · 주가는 보내지 않아요.
- **버리는 답**: 숫자(아라비아 · 한글 숫자), 상승 · 하락 · 오르 · 내리 · 급등 · 급락 같은 말, 예측 · 추천 · 호재 · 악재 같은 말, 쓰지 않는 말(`scripts/check_wording.py`). 버리면 틀만 보여요.
- 화면에는 'AI 요약' 표시를 같이 둬요. 둥지를 연 뒤 따로 만들고, 둥지 열기는 기다리지 않아요.
- '반등 · 상승 지속 · 하락 전환' 같은 패턴은 모델이 찾지 않아요. 넣을지는 안 정했어요(넣는다면 코드가 1일째 · 2일째 초과수익률로 정함).
- 공시는 이 글에 넣지 않아요. 공시는 위 '발언 · 공시 수집 넓히기'의 main 규칙(종목 시트 '관련 공시', 30일 안 모두, 숫자 없는 AI 요약)대로만 보여요.
- **만드는 코드(12/10 밤 한별, 석이 지시 · 노션 기획서 05절 ⑥, 가안)**: `report/sector_note.py`. 문장이 빈 섹터(`nest_sectors.policy_note`가 null) · 근거가 있는 섹터(`match_level` 있음)만, 열린 둥지부터 골라요. 그 섹터의 `nest_similar` 앞쪽 10개의 제목 · 한 줄 요약(`one_line`)과 섹터 이름 · 설명만 Claude API(`claude-opus-5-5`, JSON 모양)로 보내요. 받은 문장은 `check_note`가 걸러요: 아라비아 · 전각 숫자, 한글 숫자(수 낱말이 혼자 쓰였거나 세는 말이 뒤따름), 방향 말(상승 · 하락 · 오르 · 올리 · 내리 · 급등 · 급락 · 반등 · 강세 · 약세 …), 판단 말(예측 · 추천 · 호재 · 악재 · 전망 · 수혜 …), `scripts/check_wording.py`의 쓰지 않는 말(목록을 그대로 불러요), 세 문장 이상 · 300자 넘음. 잘못 버려도 틀만 보여 안전해서 넉넉하게 버려요. 버린 섹터는 비어 있어 다음에 다시 해요. `report/watch.py`가 둥지를 연 뒤 원 안 그림 다음 단계로 불러요(둥지 열기는 기다리지 않음). 넣은 수 · 버린 수(이유별)는 화면과 `report/data/cache/sector_notes/last-run.json`(저장소에 올리지 않음)에 남고, 돌린 사람이 PR에 건수만 적어요. DB 변경 48번이 먼저 필요해요. 시험: `report/tests/test_sector_note.py`(가짜 답).

```bash
uv run python -m report.sector_note --limit 3 --dry-run
uv run python -m report.sector_note --limit 3
uv run python -m report.sector_note
uv run python -m report.sector_note --redo --nest 4
```

- 12/10 밤 실행(한별 컴퓨터): `--limit 3 --dry-run`(문장 3 · 버림 0) → `--limit 24`로 열린 둥지 21개의 근거 있는 섹터 24개를 모두 채움(문장 24 · 버림 0 · 거절 0 · API 오류 0). DB에서 다시 읽어 `check_note`로 검사해 걸리는 문장 0개. 열린 둥지의 근거 부족 섹터 9개는 원래 붙이지 않아요. 닫힌 둥지 섹터 476개는 비용 때문에 아직 비워 두었어요(채울지는 관리자가 정함). 새로 열리는 둥지는 `report/watch.py`가 채워요.
- 12/10 저녁 실행(석이 컴퓨터, 닫힌 둥지): `--limit 20`(문장 17 · 버림 3) → 나머지 459개. 같은 때 Claude Code와 터미널에서 두 번 겹쳐 돌아 459개를 두 번 보냈어요(문장 446 · 버림 13, 문장 440 · 버림 19, 둘 다 거절 0 · API 오류 0). 버림 이유는 한글 숫자 · 판단 말이 가장 많았어요. 끝난 뒤 DB: 근거 있는 섹터 500개 중 문장 494개, 빈 곳 6개. 돈이 드는 실행은 한 곳에서만 돌려요.
- 윈도우에서 애플리케이션 제어 정책이 `uv`의 `.venv` 파이썬을 막으면, 막히지 않은 다른 파이썬(예: Anaconda)에 `anthropic`을 깔고 저장소 맨 위를 `PYTHONPATH`로 주어 `python -m report.sector_note`로 돌려요(12/10 한별 컴퓨터). 보안 정책은 건드리지 않아요.

## 아직 안 정해진 것 (정하기 전에 코드로 굳히지 않아요)

- 유형의 값 목록은 위 표(초안)대로 시작하고, 실제 발언 파일을 보고 고쳐요
- '근거 부족'일 때 화면에 무엇을 보여 줄지(가안: 사례 수만 보여 주고 상승·하락 건수는 보여 주지 않음)
- `statements`의 칸: 발언 데이터 파일을 아직 확인하지 못했어요

## 참고

- 노션 개발 페이지 0절(축 2), 5절(키무새 파이프라인), 6절(데이터), 15절(테이블)
