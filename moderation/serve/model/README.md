# model/ — Vercel에 올라가는 모델 파일

`moderation/train/export_onnx.py`를 돌리면 여기에 네 파일이 생겨요. 손으로 고치지 않아요.

| 파일 | 뜻 |
| - | - |
| `model.onnx` | 판정 모델(가볍게 줄인 것) |
| `tokenizer.json` | 글을 모델이 읽는 번호로 바꾸는 규칙 |
| `labels.json` | 점수의 순서(구분 이름) |
| `export_info.json` | 어떤 모델을 언제 내보냈는지, 학습된 모델인지(`trained`) |

- `trained`가 `false`면 크기·속도 시험용이에요. 점수에 뜻이 없어요.
- 구분마다의 문턱값을 정하면 `thresholds.json`을 여기에 둬요(예: `{"rumor": 0.7}`). 없으면 0.5로 봐요.
- `model.onnx`만 저장소에 올라가게 열어 뒀어요(루트 `.gitignore`). 올리기 전에 크기를 봐요. 50MB를 넘으면 석이와 상의해요.
