# keeper/results — 둥지 지킴이 시험 결과

`keeper/serve/run_local_test.py`(내 컴퓨터)와 `measure.py --json-out`(Vercel)이 결과를 여기에 써요.

- `keeper-local-<날짜-시각>.md`·`.json`: 내 컴퓨터에서의 크기, 내보내기 확인, 판정 시간
- `eval-<날짜-시각>.md`·`.json`: `keeper/train/evaluate.py`의 비교표(구분마다 놓친 비율, 정상 글을 막은 비율, 한 줄 시간)
- `keeper-vercel-<이름>.json`: Vercel에 올린 뒤의 처음 요청과 판정 시간

결과 파일에는 토큰, 채팅 원문, 학습·평가 문장을 넣지 않아요. 이 폴더는 Vercel 묶음 밖에 있어요.
