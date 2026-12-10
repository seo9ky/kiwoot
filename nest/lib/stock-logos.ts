// 종목 로고(12/7 석이가 준 그림, SK하이닉스 · 삼성전자는 피그마 04 화면에 석이가 넣은 그림). 키는 섹터 DB 파일(report/data/reference/stocks.csv)의 종목 id예요.
// 그림은 석이가 준 파일을 132px 정사각으로만 맞췄어요(public/logos/stocks/). 회사 로고의 쓰임은 준법 검토 필요예요.
// 없는 종목은 지금처럼 첫 글자 원이에요.
export const STOCK_LOGOS: Record<string, string> = {
  K0001: "/logos/stocks/K0001.png", // SK하이닉스(피그마 04의 logo-skhynix.png로 만듦)
  K0002: "/logos/stocks/K0002.png", // 삼성전자(피그마 04의 logo-samsung.png)
  K0188: "/logos/stocks/K0188.png", // 하이브
  K0191: "/logos/stocks/K0191.png", // 에스엠
  K0228: "/logos/stocks/K0228.png", // 제일기획
  // 12/10 동동 요청: 동동이 구해 온 그림(섹터 DB 파일의 AI 섹터 N07 20종목). 흰 바탕 로고는 여백을 잘라 원 안에 들어오게 맞췄어요.
  // 글자가 없는 그림 둘(이노데이터 · 인텔리빅스)은 동동이 맞다고 확인했어요. 석이 확인 필요 · 쓰임은 준법 검토 필요.
  U0553: "/logos/stocks/U0553.png", // C3.AI
  K0052: "/logos/stocks/K0052.png", // 노타
  K1014: "/logos/stocks/K1014.png", // 뉴엔AI
  K0063: "/logos/stocks/K0063.png", // 래블업
  K1008: "/logos/stocks/K1008.png", // 마음AI
  K0062: "/logos/stocks/K0062.png", // 마키나락스
  K1011: "/logos/stocks/K1011.png", // 바이브컴퍼니
  U0552: "/logos/stocks/U0552.png", // 빅베어 AI 홀딩스
  U0551: "/logos/stocks/U0551.png", // 사운드하운드 AI
  K1005: "/logos/stocks/K1005.png", // 솔트룩스
  K1012: "/logos/stocks/K1012.png", // 씨이랩
  K1015: "/logos/stocks/K1015.png", // 아크릴
  K1013: "/logos/stocks/K1013.png", // 알체라
  K1007: "/logos/stocks/K1007.png", // 와이즈넛
  U0554: "/logos/stocks/U0554.png", // 이노데이터
  K0065: "/logos/stocks/K0065.png", // 인텔리빅스
  K1006: "/logos/stocks/K1006.png", // 코난테크놀로지
  K1010: "/logos/stocks/K1010.png", // 크라우드웍스
  U0550: "/logos/stocks/U0550.png", // 팔란티어 테크
  K0181: "/logos/stocks/K0181.png", // 플리토
  // 12/10 동동 요청: 동동이 구해 온 그림(섹터 DB 파일의 반도체 섹터 N01 56종목). 글자가 없는 그림 넷(래티스 세미컨덕터 · 레이크머티리얼즈 · 어플라이드 머티어리얼즈 · 파두)은 동동이 맞다고 확인했어요. 석이 확인 필요 · 쓰임은 준법 검토 필요.
  U0006: "/logos/stocks/U0006.png", // ASML 홀딩(ADR)
  K0020: "/logos/stocks/K0020.png", // DB하이텍
  K0007: "/logos/stocks/K0007.png", // HPSP
  U0007: "/logos/stocks/U0007.png", // 인텔
  K0031: "/logos/stocks/K0031.png", // ISC
  U0004: "/logos/stocks/U0004.png", // 마이크론 테크놀로지
  K0017: "/logos/stocks/K0017.png", // SFA반도체
  U0002: "/logos/stocks/U0002.png", // TSMC(ADR)
  K0033: "/logos/stocks/K0033.png", // 가온칩스
  K0037: "/logos/stocks/K0037.png", // 뉴파워프라즈마
  K0149: "/logos/stocks/K0149.png", // 디바이스
  K0035: "/logos/stocks/K0035.png", // 디아이
  K0022: "/logos/stocks/K0022.png", // 라온로보틱스
  U0290: "/logos/stocks/U0290.png", // 래티스 세미컨덕터
  K0366: "/logos/stocks/K0366.png", // 레이크머티리얼즈
  K0016: "/logos/stocks/K0016.png", // 리노공업
  U0013: "/logos/stocks/U0013.png", // 마벨 테크놀로지 그룹
  U0288: "/logos/stocks/U0288.png", // 마이크로칩 테크놀로지
  U0295: "/logos/stocks/U0295.png", // 맥스리니어
  K0032: "/logos/stocks/K0032.png", // 미코
  K0036: "/logos/stocks/K0036.png", // 샘씨엔에스
  K0010: "/logos/stocks/K0010.png", // 세미파이브
  U0306: "/logos/stocks/U0306.png", // 세바
  U0090: "/logos/stocks/U0090.png", // 스카이웍스 솔루션스
  U0016: "/logos/stocks/U0016.png", // 시냅틱스
  U0015: "/logos/stocks/U0015.png", // 시러스 로직
  U0091: "/logos/stocks/U0091.png", // 실리콘 래브러토리스
  U0012: "/logos/stocks/U0012.png", // 아날로그 디바이시스
  U0102: "/logos/stocks/U0102.png", // 암바렐라
  U0095: "/logos/stocks/U0095.png", // 임핀지
  U0017: "/logos/stocks/U0017.png", // 액셀리스 테크놀로지스
  U0008: "/logos/stocks/U0008.png", // 어플라이드 머티어리얼즈
  K0029: "/logos/stocks/K0029.png", // 엑시콘
  U0014: "/logos/stocks/U0014.png", // 온 세미컨덕터
  U0292: "/logos/stocks/U0292.png", // 온투 이노베이션
  K0034: "/logos/stocks/K0034.png", // 와이씨
  K0038: "/logos/stocks/K0038.png", // 유진테크
  K0027: "/logos/stocks/K0027.png", // 이오테크닉스
  K0024: "/logos/stocks/K0024.png", // 인텍플러스
  K0011: "/logos/stocks/K0011.png", // 제주반도체
  K0005: "/logos/stocks/K0005.png", // 주성엔지니어링
  K0015: "/logos/stocks/K0015.png", // 케이씨텍
  U0010: "/logos/stocks/U0010.png", // 케이엘에이
  K0014: "/logos/stocks/K0014.png", // 코세스
  U0011: "/logos/stocks/U0011.png", // 퀄컴
  U0287: "/logos/stocks/U0287.png", // 테라다인
  K0025: "/logos/stocks/K0025.png", // 테스
  U0009: "/logos/stocks/U0009.png", // 텍사스 인스트루먼츠
  K0018: "/logos/stocks/K0018.png", // 티에스이
  K0030: "/logos/stocks/K0030.png", // 파두
  U0018: "/logos/stocks/U0018.png", // 파워 인티그레이션
  K0026: "/logos/stocks/K0026.png", // 피에스케이홀딩스
  K0019: "/logos/stocks/K0019.png", // 하나마이크론
  K0008: "/logos/stocks/K0008.png", // 한미반도체
  K0021: "/logos/stocks/K0021.png", // 두산테스나
  K0012: "/logos/stocks/K0012.png", // 원익IPS
  // 두산 · 원익 계열 종목은 동동이 준 그룹 로고를 같이 써요(12/10 동동 요청, 석이 확인 필요).
  K0344: "/logos/stocks/K0344.png", // 두산퓨얼셀
  K0441: "/logos/stocks/K0441.png", // 두산에너빌리티
  K0445: "/logos/stocks/K0445.png", // 두산로보틱스
  K0547: "/logos/stocks/K0547.png", // 두산
  K0006: "/logos/stocks/K0006.png", // 원익홀딩스
  K0799: "/logos/stocks/K0799.png", // 원익
  // LG · SK 계열 종목도 동동이 준 그룹 로고를 같이 써요(12/10 동동 요청, 석이 확인 필요). LG씨엔에스도 LG 그룹 로고로 바꿨고(K0039.png), 자기 로고가 있는 SK하이닉스는 그대로예요.
  K0549: "/logos/stocks/K0549.png", // LG
  K0070: "/logos/stocks/K0070.png", // LG이노텍
  K0133: "/logos/stocks/K0133.png", // LG디스플레이
  K0154: "/logos/stocks/K0154.png", // LG유플러스
  K0212: "/logos/stocks/K0212.png", // LG헬로비전
  K0331: "/logos/stocks/K0331.png", // LG에너지솔루션
  K0359: "/logos/stocks/K0359.png", // LG화학
  K0784: "/logos/stocks/K0784.png", // LG생활건강
  K0856: "/logos/stocks/K0856.png", // LG전자
  K0262: "/logos/stocks/K0262.png", // SK
  K0003: "/logos/stocks/K0003.png", // SK스퀘어
  K0153: "/logos/stocks/K0153.png", // SK텔레콤
  K0263: "/logos/stocks/K0263.png", // SK이노베이션
  K0266: "/logos/stocks/K0266.png", // SK디스커버리
  K0282: "/logos/stocks/K0282.png", // SK가스
  K0325: "/logos/stocks/K0325.png", // SK시그넷
  K0343: "/logos/stocks/K0343.png", // SK이터닉스
  K0353: "/logos/stocks/K0353.png", // SK오션플랜트
  K0367: "/logos/stocks/K0367.png", // SKC
  K0556: "/logos/stocks/K0556.png", // SK네트웍스
  K0680: "/logos/stocks/K0680.png", // SK리츠
  K0688: "/logos/stocks/K0688.png", // SK디앤디
  K0702: "/logos/stocks/K0702.png", // SK바이오팜
  K0644: "/logos/stocks/K0644.png", // SK증권
  // 삼성 계열 종목은 삼성전자와 같은 그림을 써요(12/10 동동 요청, 석이 확인 필요 · 쓰임은 준법 검토 필요). 삼성출판사는 삼성 그룹 계열이 아니라 넣지 않았어요.
  K0040: "/logos/stocks/K0040.png", // 삼성에스디에스
  K0067: "/logos/stocks/K0067.png", // 삼성전기
  K0329: "/logos/stocks/K0329.png", // 삼성SDI
  K0454: "/logos/stocks/K0454.png", // 삼성중공업
  K0468: "/logos/stocks/K0468.png", // 삼성E&A
  K0548: "/logos/stocks/K0548.png", // 삼성물산
  K0638: "/logos/stocks/K0638.png", // 삼성증권
  K0651: "/logos/stocks/K0651.png", // 삼성생명
  K0653: "/logos/stocks/K0653.png", // 삼성화재
  K0665: "/logos/stocks/K0665.png", // 삼성카드
  K0686: "/logos/stocks/K0686.png", // 삼성FN리츠
  K0695: "/logos/stocks/K0695.png", // 삼성바이오로직스
  K0701: "/logos/stocks/K0701.png", // 삼성에피스홀딩스
  U0220: "/logos/stocks/U0220.png", // 와츠 워터 테크놀로지스(12/10 동동이 구해 온 그림)
  U0433: "/logos/stocks/U0433.png", // 페라리(12/10 동동이 구해 온 그림)
  U0364: "/logos/stocks/U0364.png", // 암젠(12/10 동동이 구해 온 그림)
  U0363: "/logos/stocks/U0363.png", // 애브비(12/10 동동이 구해 온 그림)
  U0194: "/logos/stocks/U0194.png", // 카메코(12/10 동동이 구해 온 그림)
  U0070: "/logos/stocks/U0070.png", // 팔로 알토 네트웍스(12/10 동동이 구해 온 그림)
  U0020: "/logos/stocks/U0020.png", // 크라우드스트라이크 홀딩스(12/10 동동이 구해 온 그림)
  // KB · 신한 계열 종목은 동동이 준 그룹 로고를 같이 써요(12/10 동동 요청, 석이 확인 필요 · 쓰임은 준법 검토 필요). KBI메탈 · KBI동양철관은 다른 그룹이라 넣지 않았어요.
  K0625: "/logos/stocks/K0625.png", // KB금융
  K0534: "/logos/stocks/K0534.png", // KB발해인프라
  K0627: "/logos/stocks/K0627.png", // 신한지주
  K0682: "/logos/stocks/K0682.png", // 신한알파리츠
  U0268: "/logos/stocks/U0268.png", // 록히드 마틴(12/10 동동이 구해 온 그림)
  U0270: "/logos/stocks/U0270.png", // 노스롭 그루만(12/10 동동이 구해 온 그림)
  U0271: "/logos/stocks/U0271.png", // L3 해리스 테크놀로지스(12/10 동동이 구해 온 그림, 글자가 잘려 있어 왼쪽 그림만 씀)
  U0145: "/logos/stocks/U0145.png", // 엔브리지(12/10 동동이 구해 온 그림)
  U0146: "/logos/stocks/U0146.png", // 필립스 66(12/10 동동이 구해 온 그림)
  U0152: "/logos/stocks/U0152.png", // 엠피엘엑스(12/10 동동이 구해 온 그림)
  U0539: "/logos/stocks/U0539.png", // 우버 테크놀로지스(12/10 동동이 구해 온 그림)
  K0507: "/logos/stocks/K0507.png", // HMM(12/10 동동이 구해 온 그림)
  U0479: "/logos/stocks/U0479.png", // 아처 대니얼스 미들랜드(12/10 동동이 구해 온 그림)
  U0178: "/logos/stocks/U0178.png", // GE에어로스페이스(12/10 동동이 구해 온 그림)
  U0269: "/logos/stocks/U0269.png", // 보잉(12/10 동동이 구해 온 그림)
  U0279: "/logos/stocks/U0279.png", // 하우멧 에어로스페이스(12/10 동동이 구해 온 그림, 글자 없는 H 모양이라 동동 확인 필요)
  // 의료서비스 세 그림은 글자가 없어 동동이 준 순서(1순위 목록 순서)로 맞췄어요. 동동 확인 필요.
  U0402: "/logos/stocks/U0402.png", // 유나이티드헬스 그룹(12/10 동동이 구해 온 그림)
  U0372: "/logos/stocks/U0372.png", // 아이큐비아 홀딩스(12/10 동동이 구해 온 그림)
  U0403: "/logos/stocks/U0403.png", // 랩코프(12/10 동동이 구해 온 그림)
  U0147: "/logos/stocks/U0147.png", // 윌리엄스 컴퍼니스(12/10 동동이 구해 온 그림)
  U0148: "/logos/stocks/U0148.png", // 엔터프라이즈 프라덕츠 파트너스(12/10 동동이 구해 온 그림, 글자 없는 E 모양이라 동동 확인 필요)
  U0149: "/logos/stocks/U0149.png", // 킨더 모건(12/10 동동이 구해 온 그림)
  U0129: "/logos/stocks/U0129.png", // 넷플릭스(12/10 동동이 구해 온 그림)
  U0130: "/logos/stocks/U0130.png", // 월트 디즈니(12/10 동동이 구해 온 그림)
  U0230: "/logos/stocks/U0230.png", // 서던 코퍼(12/10 동동이 구해 온 그림, 글자 없는 그림이라 동동 확인 필요)
  U0231: "/logos/stocks/U0231.png", // 프리포트 맥모란(12/10 동동이 구해 온 그림)
  // 한화 · 현대차 · HD현대 · 포스코 · LS · 롯데 · 한전 · CJ · 에코프로 계열 종목은 동동이 준 그룹 로고를 같이 써요(12/10 동동 요청, 석이 확인 필요 · 쓰임은 준법 검토 필요).
  // 이름은 비슷해도 다른 그룹인 종목(현대백화점 계열 · 현대해상 · 현대무벡스 · 현대코퍼레이션 · IPARK현대산업개발 · 현대힘스 · 현대바이오, 롯데손해보험 · 롯데관광개발, 한전산업)은 넣지 않았어요.
  K0342: "/logos/stocks/K0342.png", // 한화솔루션(한화 계열)
  K0427: "/logos/stocks/K0427.png", // 한화에어로스페이스(한화 계열)
  K0430: "/logos/stocks/K0430.png", // 한화시스템(한화 계열)
  K0457: "/logos/stocks/K0457.png", // 한화오션(한화 계열)
  K0459: "/logos/stocks/K0459.png", // 한화엔진(한화 계열)
  K0550: "/logos/stocks/K0550.png", // 한화(한화 계열)
  K0555: "/logos/stocks/K0555.png", // 한화머시너리앤서비스홀딩스(한화 계열)
  K0647: "/logos/stocks/K0647.png", // 한화투자증권(한화 계열)
  K0652: "/logos/stocks/K0652.png", // 한화생명(한화 계열)
  K0660: "/logos/stocks/K0660.png", // 한화손해보험(한화 계열)
  K0689: "/logos/stocks/K0689.png", // 한화리츠(한화 계열)
  K0931: "/logos/stocks/K0931.png", // 한화갤러리아(한화 계열)
  K0165: "/logos/stocks/K0165.png", // 한화비전(한화 계열)
  K0607: "/logos/stocks/K0607.png", // 현대차(현대차 계열)
  K0593: "/logos/stocks/K0593.png", // 현대모비스(현대차 계열)
  K0518: "/logos/stocks/K0518.png", // 현대글로비스(현대차 계열)
  K0372: "/logos/stocks/K0372.png", // 현대제철(현대차 계열)
  K0473: "/logos/stocks/K0473.png", // 현대건설(현대차 계열)
  K0433: "/logos/stocks/K0433.png", // 현대로템(현대차 계열)
  K0393: "/logos/stocks/K0393.png", // 현대비앤지스틸(현대차 계열)
  K0042: "/logos/stocks/K0042.png", // 현대오토에버(현대차 계열)
  K0455: "/logos/stocks/K0455.png", // HD현대중공업(HD현대 계열)
  K0296: "/logos/stocks/K0296.png", // HD현대일렉트릭(HD현대 계열)
  K0456: "/logos/stocks/K0456.png", // HD한국조선해양(HD현대 계열)
  K0460: "/logos/stocks/K0460.png", // HD현대마린솔루션(HD현대 계열)
  K0458: "/logos/stocks/K0458.png", // HD현대(HD현대 계열)
  K0463: "/logos/stocks/K0463.png", // HD현대마린엔진(HD현대 계열)
  K0345: "/logos/stocks/K0345.png", // HD현대에너지솔루션(HD현대 계열)
  K0450: "/logos/stocks/K0450.png", // HD건설기계(HD현대 계열)
  K0370: "/logos/stocks/K0370.png", // POSCO홀딩스(포스코 계열)
  K0356: "/logos/stocks/K0356.png", // 포스코퓨처엠(포스코 계열)
  K0377: "/logos/stocks/K0377.png", // 포스코엠텍(포스코 계열)
  K0571: "/logos/stocks/K0571.png", // 포스코인터내셔널(포스코 계열)
  K0294: "/logos/stocks/K0294.png", // LS ELECTRIC(LS 계열)
  K0302: "/logos/stocks/K0302.png", // LS(LS 계열)
  K0311: "/logos/stocks/K0311.png", // LS에코에너지(LS 계열)
  K0334: "/logos/stocks/K0334.png", // LS머트리얼즈(LS 계열)
  K0479: "/logos/stocks/K0479.png", // LS마린솔루션(LS 계열)
  K0681: "/logos/stocks/K0681.png", // 롯데리츠(롯데 계열)
  K0540: "/logos/stocks/K0540.png", // 롯데렌탈(롯데 계열)
  K0078: "/logos/stocks/K0078.png", // 롯데에너지머티리얼즈(롯데 계열)
  K0553: "/logos/stocks/K0553.png", // 롯데지주(롯데 계열)
  K0908: "/logos/stocks/K0908.png", // 롯데하이마트(롯데 계열)
  K0927: "/logos/stocks/K0927.png", // 롯데쇼핑(롯데 계열)
  K0952: "/logos/stocks/K0952.png", // 롯데칠성(롯데 계열)
  K0973: "/logos/stocks/K0973.png", // 롯데웰푸드(롯데 계열)
  K0276: "/logos/stocks/K0276.png", // 한국전력(한전 계열)
  K0277: "/logos/stocks/K0277.png", // 한전기술(한전 계열)
  K0278: "/logos/stocks/K0278.png", // 한전KPS(한전 계열)
  K0969: "/logos/stocks/K0969.png", // CJ제일제당(CJ 계열)
  K0193: "/logos/stocks/K0193.png", // CJ ENM(CJ 계열)
  K0196: "/logos/stocks/K0196.png", // CJ CGV(CJ 계열)
  K0520: "/logos/stocks/K0520.png", // CJ대한통운(CJ 계열)
  K0551: "/logos/stocks/K0551.png", // CJ(CJ 계열)
  K0922: "/logos/stocks/K0922.png", // CJ프레시웨이(CJ 계열)
  K0358: "/logos/stocks/K0358.png", // 에코프로(에코프로 계열)
  K0335: "/logos/stocks/K0335.png", // 에코프로비엠(에코프로 계열)
  K0340: "/logos/stocks/K0340.png", // 에코프로머티(에코프로 계열)
  K0581: "/logos/stocks/K0581.png", // 에코프로에이치엔(에코프로 계열)
  // 12/9에 04 채팅방 목록 · 03용으로 받아 둔 그림을 둥지의 종목 목록에도 써요(12/10 동동 요청, 석이 확인 필요).
  K0039: "/logos/stocks/K0039.png", // LG씨엔에스
  K0043: "/logos/stocks/K0043.png", // 빅웨이브로보틱스
  K0162: "/logos/stocks/K0162.png", // 아이씨티케이
  K0174: "/logos/stocks/K0174.png", // NAVER
  K0175: "/logos/stocks/K0175.png", // 카카오
  K0444: "/logos/stocks/K0444.png", // 에이엘로봇
  U0001: "/logos/stocks/U0001.png", // 엔비디아
  U0003: "/logos/stocks/U0003.png", // 브로드컴
  U0005: "/logos/stocks/U0005.png", // AMD
  U0128: "/logos/stocks/U0128.png", // 애플
  U0135: "/logos/stocks/U0135.png", // 마이크로소프트
  U0278: "/logos/stocks/U0278.png", // 테슬라
};

export function stockLogo(stockId: string): string | null {
  return STOCK_LOGOS[stockId] ?? null;
}

// 관련 종목 순서의 첫 기준(12/10 동동이 정함): 로고가 있는 종목이 먼저, 첫 글자 원뿐인 종목은 뒤예요.
// 같은 쪽 안에서는 0을 돌려줘서 부르는 곳이 시가총액순으로 이어 세워요. 신호 · 투표 · 등락은 읽지 않아요.
export function logoFirst(aStockId: string, bStockId: string): number {
  const a = aStockId in STOCK_LOGOS ? 0 : 1;
  const b = bStockId in STOCK_LOGOS ? 0 : 1;
  return a - b;
}
