# report/ — 축 2 · 둥지 리포트 (맡은 사람: 팀원2, 실행은 석이)

발언을 받아 "과거에 비슷한 발언 뒤에 종목이 어떻게 움직였는지"를 건수로 만드는 곳이에요. 파이썬으로 미리 계산해서 DB에 넣어 두고, 시연 때는 넣어 둔 값을 읽어요.

## 흐름

1. **발언 넣기**: 팀이 모은 발언 파일을 `statements` 모양으로 정리
2. **번역·요약·섹터 분류**: Claude API. 결과는 정해 둔 JSON 모양으로만 받고, 모양이 틀리면 버려요. 섹터는 62개 가운데 1~3개를 골라요. 맞는 섹터가 없으면 0개로 두고, 그 발언으로는 둥지를 열지 않아요(12/6 확정)
3. **비슷한 과거 발언 찾기**: Claude API가 발언마다 붙인 유형(인물·주제·방향·단계)과 섹터가 같은 과거 발언을 SQL로 찾아요(12/6 확정). 임베딩 모델과 벡터 검색은 쓰지 않아요
4. **과거 반응 판정**: 발언마다, 종목마다 아래 규칙으로 up · down · none · insufficient · excluded
5. **신호 집계**: 둥지의 종목마다 "○건 중 상승 ○ · 하락 ○ · 무반응 ○" (SQL)

## 12/8 기획서 수정 반영 (가안 · 석이 확인 전)

고친 기획서(04 Data · 05 Technology)를 따라 아래를 더했어요. 가지 `report/similar-disclosure-brief`, DB 변경 30번(`20261208100000_report_events_similar_disclosures.sql`)이 먼저 필요해요. **석이가 확인하기 전에는 `main`에 합치지 않아요.**

### 석이가 정해야 하는 것 (이 저장소의 약속과 닿는 곳)

| 닿는 약속 | 12/8에 한 것 | 지키려고 넣은 것 |
| - | - | - |
| 12/6 확정 '임베딩 모델과 벡터 검색은 쓰지 않아요' | 임베딩(BGE-M3, pgvector) → BERTScore → Claude 확인으로 비슷한 발언을 찾아요(`match_level` 4) | 근거용 발언만 · 앞선 기준일만 · 섹터와 방향은 그대로 · 5건 기준 그대로. 찾아 본 기록이 없으면 예전 유형 라벨 방식으로 가요 |
| 루트 4절 '있었던 일을 건수로만', '키무새의 말은 정해 둔 문장 틀로만' | Claude가 둥지 리포트 글(`nest_briefs`)과 공시 해석(`disclosures.summary`)을 써요 | 글 속 숫자는 코드가 준 사실에 있는 것만 통과, 예측·추천·호재·악재 같은 말이 있으면 버림, 상승과 하락은 함께. 화면에 낼 때는 'AI 요약' 표시 |
| 루트 3절 8번 '언어 모델이 만든 숫자를 화면에 쓰지 않아요' | 위와 같음 | 건수는 `nest_signals` 값을 그대로 넘기고, 답에 없는 숫자가 나오면 답 전체를 버려요 |
| 이 글 '지킬 것'의 'Claude API가 하는 일은 번역, 요약, 섹터 고르기뿐' | 주가 영향 판별, 비슷한 발언 확인, 공시 해석, 리포트 글이 더해졌어요 | 건수 · 수익률 · 날짜 계산은 여전히 코드만 해요 |

화면(`nest/`)에는 아직 리포트 글과 공시를 그리지 않았어요. 웹은 `lib/room.ts`에 4단계 문구 한 줄만 더했어요.

### 흐름 (새 순서)

1. **넣기**: X(`x_file.py` · `x_live.py`), 트루스소셜(`collect/truth_file.py`), 정책 자료(`collect/policy_file.py`: 정책브리핑 · GovInfo). 시각은 넣을 때 시간대를 붙여 한 기준으로 맞춰요. 날짜만 아는 미국 정책 자료는 그날 미국 동부 정오로 넣고 `time_precision='date'`로 표시해요(코드로 정한 해석).
2. **분류**(`classify.py`): 1) 주가에 영향을 줄 만한 내용인가(`market_relevant`) 2) 섹터 · 방향. 1)이 아니오인데 섹터가 있으면 버려요. 긴 정책 자료는 앞 3,000자만 보내요.
3. **발언 정리**(`events.py`): 같은 쪽이 72시간 안에 낸 거의 같은 글(X와 트루스소셜), 같은 정책을 다룬 글(주제 · 섹터 · 방향이 같고 제목이 절반 이상 같음)을 한 이벤트로 묶어요. 대표는 가장 먼저 나온 발언이에요. 대표만 과거 사례로 세고, 대표가 아닌 발언으로는 둥지를 따로 열지 않아요. 값은 가안이에요.
4. **임베딩**(`embed.py`): 섹터가 붙은 발언의 제목 + 한국어 글을 BGE-M3로 벡터로 바꿔 `statement_embeddings`에 넣어요. 과거 발언을 한 번 미리 넣고, 새 발언은 같은 명령으로 더해요(없거나 글이 바뀐 것만). 모델은 우리 컴퓨터에서 돌아요.
5. **과거 반응**(`build.py --reactions`): 그대로예요.
6. **비슷한 발언 찾기**(`semantic.py`): 대상 발언의 섹터마다 ① 코사인 유사도 상위 50개(DB 함수 `similar_candidates`) ② BERTScore F1 0.8 이상, 높은 것부터 20개 ③ Claude가 '정책 대상이 같은가 · 방향이 같은가'를 확인. 결과는 `statement_similar` · `statement_similar_runs`. 값(50 · 0.5 · 0.8 · 20)은 가안이고, BERTScore는 기준선 보정 없이 재서 0.8의 뜻을 실제 발언으로 확인해야 해요.
7. **둥지 채우기**(`build.py --open/--nest`): 찾아 본 기록이 있는 발언 · 섹터는 그 결과(4단계), 없으면 유형 라벨 방식(0~3단계)이에요. `--coverage` · `--candidates` · 백테스트 · 하루 업데이트도 같아요.
8. **공시**(`disclosure/`): `files.py`(팀원이 모은 DART · SEC 목록) 또는 `dart.py` · `sec.py`(직접 받기) → `link.py`(둥지 종목마다 발언 전 가장 최근 공시 하나, 같은 날이면 '동시 공시', 90일 한도는 가안) → `explain.py`(Claude가 2~3문장으로 풀이. 호재 · 악재 판정과 매매 의견 없음).
9. **리포트 글**(`brief.py`): 비슷한 과거 발언, 종목별 건수, 공시 풀이를 모아 Claude가 글로 정리해 `nest_briefs`에 넣어요. 근거가 모자란 섹터의 문장과 끝 안내 문장은 코드가 붙여요.

```bash
uv run python report/collect/truth_file.py --dry-run
uv run python report/collect/policy_file.py --dry-run
uv run python -m report.classify --limit 20 --dry-run
uv run python -m report.events --dry-run
uv sync --group similar
uv run --group similar python -m report.embed --dry-run
uv run --group similar python -m report.embed
uv run python -m report.build --reactions
uv run --group similar python -m report.semantic --role replay --missing --limit 5 --dry-run
uv run python -m report.build --coverage
uv run python -m report.build --open 1234
uv run python -m report.disclosure.files --dry-run
uv run python -m report.disclosure.link --nest 3
uv run python -m report.disclosure.explain --nest 3 --dry-run
uv run python -m report.brief --nest 3 --dry-run
```

### 새로 필요한 값 (석이가 맨 위 `.env`에 넣어요. 이름은 `.env.example`)

- `DART_API_KEY`: DART OpenAPI 인증키(`disclosure/dart.py`, 국내 공시 풀이).
- `SEC_USER_AGENT`: SEC가 자동 요청에 요구하는 연락처 문자열(`disclosure/sec.py`, 미국 공시 풀이). 코드에는 이름 · 이메일을 적지 않아요.
- 임베딩 · BERTScore 모델은 Hugging Face에서 처음 한 번 내려받아요(BGE-M3 약 2GB). 공개 모델이라 토큰은 필요 없어요.
- 팀원이 모아 둔 파일을 둘 자리(저장소에 올리지 않아요): `report/data/raw/truth/` · `raw/policy/` · `raw/disclosure/`.

### 확인한 것과 확인하지 못한 것 (12/8)

- 돌려 본 것: 시험(가짜 응답 · 가짜 인코더), 팀원 파일의 `--dry-run` 건수(트루스소셜 5,257건, 정책 자료 3,591건, 공시 DART 5,075건 · SEC 4,105건).
- 돌려 보지 못한 것: DB 변경 30번 적용, Claude API · DART · SEC 실제 호출, 실제 발언으로 잰 유사도 분포와 5건을 찾는 비율, 발언이 6배쯤 늘었을 때의 Claude 비용.
- 알려진 것: 팀원 DART 목록에는 영업(잠정)실적이 0건이에요(수집 낱말이 제목과 맞지 않았어요. `dart.py`로 다시 받으면 들어와요). SEC `acceptanceDateTime`의 'Z'는 실제 UTC로 봤어요(4만 3천 줄의 시간대 분포로 판단, `sec.py` 주석).
- 미국 종목의 반응 판정은 여전히 하지 않아요(국내 종목만). 그래서 미국 공시는 넣어도 둥지 종목에 붙는 곳이 아직 없어요.
- 기획서 05 ⑥의 '반등 · 상승 지속 · 하락 전환 패턴'은 계산하지 않아요. 판정 규칙(2일 누적)은 그대로라 리포트 글은 건수를 문장으로 옮기기만 해요.

## 실시간 수집 (12/6, 석이가 정함)

- `report/collect/x_live.py`: X API v2로 정해 둔 계정(가안: 이재명·트럼프 두 개)의 새 게시물을 가져와 `statements`에 넣어요(`source='x'`, `source_ref`=게시물 번호, `collected_at`=가져온 시각).
- 계정마다 DB의 가장 새 게시물 번호 다음 것만 물어요. 처음엔 최근 24시간 것만. 리트윗·답글은 빼고 인용 글은 넣어요. 긴 글은 전문(note_tweet).
- 원문은 고치지 않아요. 번역·요약·섹터는 다음 단계가 채워요. 시장과 상관없는 글은 섹터 분류에서 0개가 나와 둥지가 열리지 않아요.
- 돌리기(석이): `--check`(계정 확인) → `--once --dry-run`(건수만) → `--once` → `--every 120`(계속). 값은 저장소 맨 위 `.env`의 `X_BEARER_TOKEN`, `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY`.
- 넣는 글의 `role`은 엑셀 파일과 같은 규칙이에요: 9월 30일(한국시간)까지 `base`, 10월 1일부터 `replay`. 규칙은 `x_live.py`의 `BASE_UNTIL_KST` 한 곳에 있어요.
- 빈 기간 채우기: `--once --from 2026-11-01`처럼 날짜를 주면 DB의 마지막 글과 상관없이 그날(한국시간 0시)부터 다시 받아요. 이미 있는 글은 건너뛰어요. X는 계정마다 최근 3,200개까지만 줘요.
- 화면과 기록에는 건수, 게시물 번호, 지연 초만 찍어요. 원문은 찍지 않아요.
- 시험: `report/tests/test_x_live.py`(가짜 응답, 지어낸 시험 계정, 자리표시 글).
- 팀원이 X API로 모아 둔 파일(12/6): `report/data/raw/x/`(저장소에 올리지 않음)에 1~11월 게시물. `report/collect/x_file.py`가 실시간 수집기와 같은 모양으로 `statements`에 넣어요. **게시 시각으로 나눠요: 9월 30일(한국시간)까지 `role='base'`(근거), 10월부터 `role='replay'`(백테스트 점검·시연).** 먼저 `--dry-run`으로 건수만 봐요.

## 발언 분류 (`report/classify.py`, 12/6)

- 주제(`topic`)가 빈 발언만 Claude API(`claude-opus-5-5`)로 보내요. 한 번 분류한 발언은 다시 보내지 않아요.
- 받는 것: 한국어 번역(미국 발언만. 한국 발언은 원문을 그대로 써요), 제목, 한 줄 요약, 주제, 단계, 섹터 0~3개와 섹터마다 방향.
- 답은 정해 둔 JSON 모양으로만 받고, 코드가 한 번 더 검사해요(섹터가 62개 안에 있나, 3개 이하인가, 겹치지 않나, 값 목록 안인가). 틀리면 DB에 쓰지 않고 다음에 다시 해요.
- 섹터가 0개면 그 발언으로는 둥지를 열지 않아요. 인사·일정·선거 이야기처럼 산업에 닿는 정책이 없는 글이 그래요.
- DB에는 `statement_sectors`를 먼저 쓰고 `statements.topic`을 나중에 써요. 중간에 끊겨도 다시 돌리면 이어서 해요.
- 계정이 빈 발언('시연용')은 분류하지 않아요.
- 한 줄 요약 말투(12/7 석이가 정함): 게시물을 올린 정부 계정이 직접 말하듯 1인칭 존댓말('~하겠습니다', '~합니다', '~했습니다')로, 60자 안팎 한 문장이에요. 느낌표 · 감탄 · 구호 · 과장 없이 담담하게, 원문에 없는 사실 · 숫자 · 약속 · 해석은 더하지 않아요. 이름과 직함은 쓰지 않아요. 규칙은 `classify.py`의 `ONE_LINE_RULE` 한 곳에 있어요. 제목은 전처럼 3인칭이에요.
- 한 줄 요약만 다시 받기: `--resummarize nests`(둥지가 열린 적 있는 발언 모두) 또는 `--resummarize 7,12`. 섹터 · 유형 · 제목 · 번역은 그대로 두고 `statements.one_line`과, 둥지를 열 때 복사해 둔 `nests.one_line`을 같이 고쳐요. 느낌표나 쓰지 않는 말이 든 답은 버려요. `--dry-run`이면 Claude만 부르고 DB에 쓰지 않아요(건수만 찍어요).
- 제목·한 줄 요약에 화면에 쓰지 않는 말(`scripts/check_wording.py`의 목록, 예: '대통령')이 있으면 그 답을 버리고 다음에 다시 해요. X의 HTML 기호(`&lt;` 등)는 되돌려서 보내요.
- 같은 계정이 사흘 안에 거의 같은 글(90% 이상 같음, 주소 빼고)을 올리면 번역·요약은 글마다 받고, 주제·단계·섹터·방향은 먼저 올린 글에 맞춰요. 고쳐 다시 올린 글이 다른 칸으로 세어지지 않게 하려는 것이에요.
- 세금: 깎거나 감면·보조금이면 `subsidy_tax`, 늘리거나 감면·유예를 끝내면 `reg_tighten`으로 고르게 했어요(값 목록은 그대로, 고르는 기준만 적음. 12/6 20건·50건 시험에서 갈려서).
- 정한 발언만 다시 분류: `uv run python -m report.classify --redo 7,12`. 예전 섹터가 새 답에 없으면 그 줄을 지우고 몇 줄 지웠는지 알려 줘요(DB 변경 16번의 지우기 권한이 필요해요).
- 화면에는 건수만 찍어요(주제·단계 분포, 섹터 0개 건수, 섹터·주제·방향 칸 중 5건 이상인 칸 수). 원문과 요약은 찍지 않아요.
- 키: 루트 `.env`의 `ANTHROPIC_API_KEY`(또는 `ant auth login`), `SUPABASE_SECRET_KEY`. 실행은 석이.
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
- DB 변경 18번(`20261206230000_nest_thumbnails.sql`)이 먼저 필요해요. 키는 분류와 같아요. 실행은 석이.
- 시험: `report/tests/test_thumbnail.py`(가짜 답).

```bash
uv run python -m report.thumbnail --limit 3 --dry-run
uv run python -m report.thumbnail --limit 3
uv run python -m report.thumbnail
```

## 비슷한 과거 발언 찾기 규칙 (12/6 확정)

**12/8 가안**: 먼저 쓰는 방법은 의미로 찾기(`report/semantic.py`, 위 '12/8 기획서 수정 반영')예요. 아래 유형 라벨 방식은 그 발언 · 섹터를 의미로 찾아 본 기록이 없을 때 써요. 석이가 정하면 이 절을 고쳐요.

Claude API가 발언마다 유형을 붙이고, SQL로 찾아요. 임베딩 모델과 벡터 검색은 쓰지 않아요.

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
- 값의 영문 이름과 `match_level`은 초안이에요. migration을 쓸 때 석이가 확정해요. 노션 15절의 `statements`에는 이미 `speaker`·`country`·`topic`·`direction`·`stage` 칸이 있어요. 인물은 `country`와 겹치니 하나로 정하고, 방향은 `statement_sectors`로 옮겨요.

## 리포트 만들기 (`report/similar.py`, `report/build.py`, 12/6)

- `similar.py`의 `find_similar()`가 위 규칙(0~3단계, 기준일 5개)으로 찾아요.
- `build.py`
  - `--coverage`: 근거 수 점검. 주가가 없어도 돼요. DB에 쓰지 않고 단계별 건수만 찍어요.
  - `--reactions`: 분류된 발언 × 그 섹터의 **국내** 종목마다 `judge()`로 판정해 `reactions`에 넣어요. 키움 일봉·지수 일봉이 DB에 있어야 해요.
  - `--nest <둥지 id>`: 그 둥지의 `nest_sectors`(match_level), `nest_similar`(최근 20개), `nest_signals`(종목마다 건수)를 채워요. 근거 부족 섹터는 종목 줄을 만들지 않아요.
  - `--candidates`: 둥지를 열 만한 발언 목록(백테스트 발언). 발언 번호, 게시일, 근거 있는 섹터 수, 사례 5건 이상인 종목 수만 찍어요. DB에 쓰지 않아요.
  - `--open <발언 id>`: DB 함수 `open_nest`로 그 발언의 둥지를 24시간 열고, 바로 `--nest`처럼 채워요. 이미 둥지가 있으면 그 둥지를 다시 채워요. 열린 둥지는 웹(kiwoot.vercel.app)에 바로 보여요.
- 거래일 달력은 KOSPI 지수 일봉의 날짜예요. 지수 자료가 없는 날(앞으로의 날)은 평일로 어림하고, 그날의 반응은 계산하지 않아요.
- 미국 종목은 아직 계산하지 않아요(기준일 규칙, 시세 요청 형식 미정).
- 시험: `report/tests/test_similar.py`, `report/tests/test_build.py`.

순서(석이): DB 변경 16번 적용 → 근거 수 점검 → (키움 일봉·지수를 받은 뒤) 반응 계산 → 후보 보기 → 둥지 열고 채우기.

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
- 결과는 건수 표예요. 화면·발표에서 '맞힌 확률'로 말하지 않아요. 발표에 쓸 때 문장은 석이와 정해요.
- `--csv report/data/cache/backtest.csv`: 줄마다의 번호·날짜·건수(원문 없음). `report/data/cache/`는 저장소에 올리지 않아요.
- 시험: `report/tests/test_backtest.py`(지어낸 판정).

```bash
uv run python -m report.backtest
uv run python -m report.backtest --csv report/data/cache/backtest.csv
```

## 과거 반응 판정 규칙 (기획서 04가 기준)

- 재는 것: 발언일과 다음 거래일의 **2일 누적 초과수익률**(지수 대비. 정확한 식은 기획서 04를 따라요)
- 기준선: 추정 구간에서 구한 σ. **±2.77σ**를 넘으면 상승·하락, 안 넘으면 무반응
  - σ는 추정 구간 일별 초과수익률의 표준편차, 기준선은 1.96 × √2 × σ(≈ 2.77σ)예요(기획서 04에서 12/6 확인). 같은 섹터 발언의 판정 날짜(발언일과 다음 거래일)는 추정 구간에서 빼요.
- 추정 구간: 발언 **20거래일 전**부터 그 앞 **120거래일**. 쓸 수 있는 날이 **80일 미만**이면 '근거 부족'(insufficient)
- 빼는 것(excluded): 거래정지, 상장 140거래일 미만
- 가격은 수정주가

이 규칙이 바뀌면 이 글, 코드, 테스트를 같이 고쳐요. 규칙을 Claude가 임의로 바꾸지 않아요.

코드(12/6): `report/reaction.py`의 `judge()`가 종목 하나를 판정하고, `count_signal()`이 기준일마다 한 건으로 세요(5건 미만이면 `enough=False`). 기준일은 `base_date_for()`(시장의 마감 시각·시간대를 넘겨요). 시험은 `report/tests/test_reaction.py`(지어낸 가격, 손 계산 값), 돌리기: `python3 -m unittest discover -s report/tests -t .` (GitHub 검사에서도 돌아요). 기획서 04의 식(시장모형 α·β, 같은 섹터 판정 날짜를 뺀 추정 구간, σ, ±1.96×√2×σ)을 따랐고, 글이 정하지 않은 곳은 코드 맨 위에 '코드로 정한 해석'으로 적었어요. 팀원2가 확인해요.

## 키움 주가 받기 (`report/kiwoom/`, 12/6)

정한 흐름: (1) 처음 한 번 국내 종목 전체와 지수의 일봉을 2025-06-01부터 받아 `prices_daily`·`index_daily`에 넣고 과거 반응을 계산해요. (2) 새 발언이 오면 DB에 있는 값으로 둥지를 바로 열고, 그 섹터 종목만 키움으로 빠진 날을 채워요(둥지 열기를 막지 않아요). (3) 장 마감 뒤 하루 한 번 새 날짜와, 이틀 창이 끝난 발언의 반응을 채워요.

- 키는 루트 `.env`에 석이가 넣어요: `KIWOOM_APP_KEY`, `KIWOOM_SECRET_KEY`, `KIWOOM_MOCK`(1이면 모의투자 주소). DB 적재에는 `SUPABASE_URL`(또는 `NEXT_PUBLIC_SUPABASE_URL`), `SUPABASE_SECRET_KEY`도 써요.
- 실행은 석이가 IP를 등록한 컴퓨터에서만 해요. Claude는 부르지 않아요.
- 파일: `client.py`(토큰, 이어받기 `cont-yn`·`next-key`, 429 다시 시도, 초당 4번 이하), `daily.py`(일봉 모양), `probe.py`(응답 모양만 보기), `load_daily.py`(DB 넣기). 시험은 `report/tests/test_kiwoom.py`(가짜 응답).
- 확인된 것: 토큰 발급 au10001, 종목 일봉 ka10081(`/api/dostk/chart`, 수정주가 `upd_stkpc_tp=1`, 목록 `stk_dt_pole_chart_qry`). 12/6 키움 공식 저장소(Kiwoom-REST-API `9234fda`)의 예제·스펙과 대조해 같았어요.
- 지수 일봉 ka20006(목록 `inds_dt_pole_qry`): 12/6 석이가 probe로 응답 모양을 확인해서 풀었어요. 공식 스펙에서 코드 001=종합(KOSPI)·101=종합(KOSDAQ), 지수 값은 소수점을 뗀 100배 값인 것을 확인했어요(수익률에는 영향 없음).
- 확인 안 된 것: 현재가, 미국 종목. 미국 일봉은 공식 예제에 '미국주식 일 차트'(usa06012, `examples/미국주식/차트/get_overseas_stock_daily_chart.py`)가 있어요. 기준일 규칙이 정해지면 그것부터 봐요.
- 시가총액(12/6): `market_cap.py`가 주식기본정보 ka10001(`/api/dostk/stkinfo`)의 `mac` 칸을 `stocks.market_cap`에 넣어요(단위 억원은 공식 스펙으로 확인, 화면은 정렬에만 써요. DB 칸 설명의 '추정'은 DB 변경 17번 그대로예요). 12/6 석이가 `--code 005930 --dry-run`으로 값이 나오는 것을 확인했어요(삼성전자 1,116조 원 규모, 억원 단위와 맞음). `mac` 칸이 없으면 응답 칸 이름만 찍고 멈춰요. DB 변경 17번(그 두 칸 고치기 권한)이 먼저 필요해요. 시험은 `report/tests/test_market_cap.py`.
- 12/6 확인: 삼성전자(005930) 2025-06-02~2026-12-04 370일이 DB에 들어갔어요(요청 2번).
- 수정주가가 바뀌면(분할 등) 겹치는 날의 종가가 0.5% 넘게 다르니 그 종목을 처음부터 다시 받아요.

돌리는 순서(석이): 응답 모양 보기 → 한 종목 건수만(DB에 안 씀) → 한 종목 넣기 → 지수 넣기(종목 하나와 같이) → 국내 전체와 지수(오래 걸려요)

```bash
uv run python -m report.kiwoom.probe ka10081 /api/dostk/chart '{"stk_cd":"005930","base_dt":"20261204","upd_stkpc_tp":"1"}' --oldest
uv run python -m report.kiwoom.load_daily --code 005930 --dry-run
uv run python -m report.kiwoom.load_daily --code 005930
uv run python -m report.kiwoom.probe ka20006 /api/dostk/chart '{"inds_cd":"001","base_dt":"20261204"}'
uv run python -m report.kiwoom.load_daily --index --code 005930
uv run python -m report.kiwoom.load_daily --index
uv run python -m report.kiwoom.market_cap --code 005930 --dry-run
uv run python -m report.kiwoom.market_cap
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
- **언어 모델에게 계산을 시키지 않아요.** Claude API가 하는 일은 번역, 요약, 섹터 고르기예요. 12/8 가안으로 주가 영향 판별, 비슷한 발언 확인, 공시 풀이, 리포트 글이 더해졌어요(석이 확인 전). 건수, 수익률, 날짜 계산은 코드가 해요. 언어 모델의 글에 코드가 주지 않은 숫자가 있으면 버려요.
- **섹터와 종목은 파일에서만.** `report/data/reference/`의 섹터 DB(섹터 62개 N01~N62, 종목 1,505개, 종목 ID는 U0001·K1018 같은 모양)를 읽어요. 종목코드를 기억으로 적지 않아요. 모델이 고른 섹터가 62개 안에 없으면 버려요.
- **키가 필요한 실행은 석이가 해요.** Claude API, Supabase 적재, 키움 수집이 그래요. 예외: 시연 데이터 준비(둥지 열기·채우기, 원 안 그림)는 석이가 시키면 Claude가 돌려요(루트 `CLAUDE.md` 3절 4번). 팀원은 코드를 쓰고, 가짜 응답(fixture)으로 테스트해요. 실제 실행 결과는 석이가 PR에 적어 줘요.
- **키움**: 수집 코드는 `report/kiwoom/`에 쓰기만 해요. 실행하지 않아요. 받은 원본은 `report/data/raw/`에 두고 저장소에는 올리지 않아요(.gitignore).
- **실존 인물의 발언을 고치지 않아요.** 원문은 그대로 두고, 번역과 요약은 따로 칸을 둬요. 요약에 원문에 없는 내용을 더하지 않아요. 인물에 대한 평가를 적지 않아요. 한 줄 요약은 1인칭 존댓말로 옮기지만(12/7 석이가 정함, 루트 `CLAUDE.md` 3절 9번) 실제 게시물의 뜻만 옮겨요.
- 설치할 것이 생기면 저장소 맨 위 `pyproject.toml`에 적고 `uv lock`으로 `uv.lock`을 다시 만들어요(12/6부터. 예전 `report/requirements.txt`는 없어졌어요). 처음 한 번은 `brew install uv` → `uv sync`. 시험(`python3 -m unittest …`)은 표준 라이브러리만 써서 uv 없이도 돌아요.

## 아직 안 정해진 것 (정하기 전에 코드로 굳히지 않아요)

- 유형의 값 목록은 위 표(초안)대로 시작하고, 실제 발언 파일을 보고 고쳐요
- '근거 부족'일 때 화면에 무엇을 보여 줄지(가안: 사례 수만 보여 주고 상승·하락 건수는 보여 주지 않음)
- 미국 종목의 기준일, 거래일 달력과 지수·시가총액 데이터의 출처
- `statements`의 칸: 발언 데이터 파일을 아직 확인하지 못했어요

## 참고

- 노션 개발 페이지 0절(축 2), 5절(키무새 파이프라인), 6절(데이터), 15절(테이블)
