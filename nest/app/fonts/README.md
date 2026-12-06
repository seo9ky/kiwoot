# 04 말풍선 글꼴 조각

`noto-sans-kr-sep-500.woff2`(832바이트)는 Noto Sans KR에서 띄어쓰기(U+0020)와 가운뎃점(U+00B7) 두 글자만 떼어 낸 조각이에요. 04 커뮤니티 탭 말풍선(`components/NestStories.tsx`의 `font-bubble`)에서만 써요.

## 왜 있나

구글 글꼴(`next/font/google`)은 Noto Sans KR을 100개쯤의 조각으로 나눠 보내는데, 이 두 글자는 조각마다 폭이 달라요(라틴 조각의 가운뎃점은 원래 폭의 절반쯤). 브라우저가 어느 조각을 고르느냐에 따라 '반도체 · AI ·' 같은 말풍선 글이 피그마보다 좁아졌어요. 이 조각은 피그마가 쓰는 원래 폭으로 두 글자를 고정해요.

| 글자 | 폭(1000분의) | 11px에서 |
| - | - | - |
| 띄어쓰기 U+0020 | 225 | 2.475px |
| 가운뎃점 U+00B7 | 574 | 6.314px |

## 만든 법 (12/6)

1. 원본: google/fonts 저장소의 `ofl/notosanskr/NotoSansKR[wght].ttf`와 `OFL.txt`
2. fontTools로 굵기 500을 고정(`instantiateVariableFont`, wght 500)
3. 두 글자만 남김(`subset`, U+0020·U+00B7, 레이아웃 기능·힌팅 없음)
4. 이름 바꿈: 'Kiwoot Bubble Sep'(이름 ID 1·4), 'KiwootBubbleSep-Medium'(ID 6). 저작권(ID 0)과 라이선스(ID 13·14) 칸은 그대로 둠
5. woff2로 저장

## 라이선스

원본은 SIL Open Font License 1.1이에요(`OFL.txt`, 이 폴더). 원본에 'Source'라는 예약 글꼴 이름이 있어 고친 판에는 다른 이름을 붙였어요. 이 조각을 이렇게 써도 되는지는 **준법 검토 필요**예요.
