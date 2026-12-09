# 발언 데이터 파일과 `statements` 테이블 (12/8 정리, 이슈 #3)

이 표는 파일의 칸 이름 · 건수 · 비율만 적어요. 원문은 적지 않아요. 원본 파일은 저장소에 올리지 않아요(`report/data/raw/`, .gitignore).

처음 계획(12/6 새벽)에서는 이 표를 보고 테이블 구조를 정하려 했는데, 그사이 구조가 정해져 DB에 들어갔어요(DB 변경 1번 `20261206090100_statements_nests_votes.sql`, 수집 시각 칸은 `20261206190000_statements_collected_at.sql`, 출처 `truth`는 30번). 그래서 이 글은 **지금 구조를 기준으로** 파일과 테이블의 짝을 적어요.

## 1. 파일 (X 게시물, 팀원이 X API로 모음)

| 파일 | 줄 | 기간 (한국시간) | 계정 | 게시물 종류 |
| - | - | - | - | - |
| `report/data/raw/x/X_data_train.xlsx` | 882 | 2026-01-01 12:18 ~ 2026-09-30 23:22 | 한국 정부 계정 800 · 미국 정부 계정 82 | 원글 667 · 인용글 145 · 재게시 58 · 답글 12 |
| `report/data/raw/x/X_data_test.xlsx` | 672 | 2026-10-01 01:20 ~ 2026-11-30 18:30 | 한국 정부 계정 306 · 미국 정부 계정 366 | 원글 458 · 인용글 107 · 재게시 57 · 답글 50 |

두 파일의 칸은 같아요(21개). 빈칸 비율:

| 칸 | 빈칸 (train) | 빈칸 (test) | 메모 |
| - | - | - | - |
| `politician` · `username` · `id` · `author_id` | 0% | 0% | 계정 2종 |
| `created_at_UTC` · `created_at_KST` | 0% | 0% | 같은 시각을 두 시간대로 |
| `post_type` | 0% | 0% | 원글 · 인용글 · 재게시 · 답글 |
| `text` | 0% | 0% | 긴 글은 잘린 앞부분 |
| `note_tweet` | 41% (363/882) | 38% (258/672) | 긴 글의 전문. 짧은 글은 빈칸 |
| `full_text` | 0% | 0% | 긴 글이면 전문, 아니면 `text` |
| `lang` | 0% | 0% | 언어 표시 |
| `like_count` · `retweet_count` · `reply_count` · `quote_count` · `impression_count` · `bookmark_count` | 0% | 0% | 반응 수 |
| `conversation_id` · `referenced_tweets` · `entities` | 0% | 0% | X 내부 값 |
| `original_url` | 0% | 0% | 게시물 주소 |

센 방법: `report/collect/x_file.py`의 `read_rows()`로 읽어 칸마다 빈 값(없음 · 빈 글)을 셈(12/8 Claude).

## 2. 파일의 칸 → `statements`의 칸

`report/collect/x_file.py`의 `to_row()`가 이대로 옮겨요.

| 파일의 칸 | `statements`의 칸 | 어떻게 |
| - | - | - |
| (없음) | `source` | 늘 `'x'` |
| `original_url` | `source_ref` | 주소에서 게시물 번호를 읽음. 엑셀의 큰 숫자 `id`는 끝자리가 바뀔 수 있어 쓰지 않아요 |
| `original_url` | `url` | `https://x.com/<계정>/status/<번호>`로 다시 만듦 |
| `username` | `speaker` | `@계정` |
| `username` | `actor` | 정해 둔 계정 표(`x_live.py`의 `ACCOUNTS`)로 `kr_gov` · `us_gov` |
| `created_at_UTC` | `published_at` | 그대로(UTC) |
| `created_at_UTC` | `role` | 9월 30일(한국시간)까지 `base`, 10월 1일부터 `replay` |
| `full_text` (없으면 `text`) | `original_text` | 고치지 않음(HTML 기호만 되돌림) |
| `post_type` | 없음 | 걸러 내는 데만 씀: 재게시 · 답글은 빼고 원글 · 인용글만 |
| `politician` · `id` · `author_id` · `created_at_KST` · `note_tweet` · `lang` · 반응 수 6칸 · `conversation_id` · `referenced_tweets` · `entities` | 없음 | 넣지 않음 |
| (없음) | `collected_at` | 파일로 넣은 것은 비움(실시간 수집만 지연을 잼) |
| (없음) | `topic` · `stage` · `title` · `one_line` · `korean_text` | Claude API가 채움(`report/classify.py`) |

## 3. 유형 칸을 어디서 채우나

| 유형 | 칸 | 파일에서 바로? | 채우는 곳 |
| - | - | - | - |
| 인물 | `statements.actor` | 예 (`username` → 계정 표) | `x_file.py` |
| 주제 | `statements.topic` | 아니요 | Claude API (`classify.py`) |
| 단계 | `statements.stage` | 아니요 | Claude API (`classify.py`) |
| 방향 | `statement_sectors.direction` | 아니요 | Claude API (`classify.py`), 섹터마다 |
| 섹터 | `statement_sectors.sector_id` | 아니요 | Claude API (`classify.py`), 62개 가운데 0~3개 |

## 4. DB에 들어간 것 (12/8 기준, 출처마다)

| 출처 | `role` | `actor` | 줄 | 기간 (UTC 날짜) | 분류 안 됨 | 번역 비어 있음 |
| - | - | - | - | - | - | - |
| `x` | base | kr_gov | 746 | 2026-01-01 ~ 2026-09-30 | 1 | 1 |
| `x` | base | us_gov | 27 | 2026-01-23 ~ 2026-09-20 | 0 | 0 |
| `x` | replay | kr_gov | 320 | 2026-09-30 ~ 2026-12-06 | 1 | 1 |
| `x` | replay | us_gov | 241 | 2026-10-03 ~ 2026-11-03 | 0 | 0 |
| `x` | replay | (없음, 시연용) | 1 | 2026-12-06 | 1 | 0 |
| `policy_kr` | replay | kr_gov | 11 | 2026-12-07 | 0 | 0 |
| `policy_us` | replay | us_gov | 41 | 2026-10-09 ~ 2026-11-20 | 0 | 19 |
| `truth` | replay | us_gov | 3 | 2026-12-07 | 0 | 0 |

- 파일 두 개의 1,554줄에서 재게시 · 답글 177줄을 빼면 1,377줄이에요. DB의 X 글(시연용 1줄 빼고 1,334줄)과의 차이는 실시간 수집으로 더 들어온 글, 글자 없는 글 · 겹친 글을 뺀 것이 섞여 있어요. 줄마다 맞춰 보지는 않았어요(확인 필요).
- 분류 안 된 X 글 2줄은 답에 화면에 쓰지 않는 말이 들어가 버려진 것이에요. 시연용 1줄은 계정이 없어 분류하지 않아요.
- `policy_us` 번역 19줄은 원문이 4,000자보다 긴 문서라 일부러 비워 둔 것이에요(#144).
- `x` replay 한국 정부 계정의 첫날이 UTC 9/30인 것은 한국시간 10/1 새벽 글이라서예요.

## 5. 확인 필요

- 파일 줄과 DB 줄의 차이(위 첫 항목)를 게시물 번호로 맞춰 보는 일
- 파일의 `lang` 값과 `actor`가 어긋나는 글(예: 한국 정부 계정의 영어 글)이 있는지. 지금은 `actor`로만 번역 여부를 정해요
