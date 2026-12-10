// 시연용: 영웅문S# 커뮤니티 탭의 기존 영역(키웃키웃 카드 아래)에 넣는 값이에요.
// 피그마 04에 석이가 넣어 둔 글·숫자를 그대로 옮겼어요. 실제 시세·통계가 아니고, 키웃키웃이 계산한 값도 아니에요.
// 닉네임과 글은 지어낸 것이에요(피그마 표기: '지어낸 닉네임과 글', '가상 수치').

// code는 섹터 DB 파일(report/data/reference/stocks.csv)의 kiwoom_code에서 옮겼어요. stockId는 같은 줄의 id예요.
// 12/10 석이 요청: 방의 'N명 참여중' · 미리보기 · 채팅 줄은 가상 영웅문S# 종목방 DB(stock_room_lines)에서 읽어요
// (lib/host-rooms.ts · components/community/host-room-data.ts). 여기의 people · nick · message · chat은 DB를 못 읽을 때만 써요.
// 값(rate · price)은 아직 시연용이에요.
// chat은 방을 눌렀을 때 뜨는 종목 채팅방(components/community/HostStockChat.tsx)의 채팅 줄이에요(12/9 동동 요청, 석이 확인).
// 지어낸 닉네임과 글이고, 마지막 줄은 04 미리보기(nick · message)와 같아요.
export const DEMO_CHAT_ROOMS = [
  {
    name: "SK하이닉스",
    logo: "skhynix" as const,
    people: "321명 참여중",
    rate: "+4.86%",
    price: "1,402,000원",
    nick: "새벽감자",
    message: "거래량이 엄청 붙네요",
    code: "000660",
    stockId: "K0001",
    chat: [
      { nick: "주말농부", message: "좋은 아침이에요", time: "09:02" },
      { nick: "느린거북", message: "오늘도 출근 도장 찍어요", time: "09:05" },
      { nick: "귤껍질", message: "장 시작하자마자 정신없네요", time: "09:11" },
      { nick: "주말농부", message: "커피부터 한 잔 하고 올게요", time: "09:14" },
      { nick: "보리차한잔", message: "어제 뉴스 보신 분 계세요?", time: "09:40" },
      { nick: "귤껍질", message: "출근길에 제목만 봤어요", time: "09:42" },
      { nick: "느린거북", message: "저는 아직 못 읽었어요", time: "09:43" },
      { nick: "밤하늘연", message: "오전 회의 끝나고 이제 들어왔어요", time: "10:28" },
      { nick: "구름식빵", message: "어서 오세요", time: "10:29" },
      { nick: "밤하늘연", message: "방이 북적북적하네요", time: "10:31" },
      { nick: "귤껍질", message: "오늘 사람이 많긴 해요", time: "10:33" },
      { nick: "새벽감자", message: "점심 뭐 드실 거예요", time: "11:47" },
      { nick: "주말농부", message: "비 오니까 칼국수 어때요", time: "11:48" },
      { nick: "새벽감자", message: "좋네요 다녀올게요", time: "11:50" },
      { nick: "밤하늘연", message: "저는 도시락 싸 왔어요", time: "11:53" },
      { nick: "느린거북", message: "부지런하시네요", time: "11:55" },
      { nick: "구름식빵", message: "점심 먹고 왔더니 분위기가 다르네요", time: "12:41" },
      { nick: "느린거북", message: "오전이랑 완전 다른 장이에요", time: "12:44" },
      { nick: "구름식빵", message: "다들 식사는 하셨어요?", time: "12:47" },
      { nick: "보리차한잔", message: "실적 발표 일정 아시는 분 계신가요", time: "12:52" },
      { nick: "느린거북", message: "다음 주로 알고 있어요", time: "12:53" },
      { nick: "주말농부", message: "오늘은 구경만 합니다", time: "12:58" },
      { nick: "보리차한잔", message: "감사합니다", time: "13:02" },
      { nick: "새벽감자", message: "거래량이 엄청 붙네요", time: "13:05" },
    ],
  },
  {
    name: "삼성전자",
    logo: "samsung" as const,
    people: "158명 참여중",
    rate: "+3.61%",
    price: "208,250원",
    nick: "달빛고래",
    message: "오늘은 지켜보려고요",
    code: "005930",
    stockId: "K0002",
    chat: [
      { nick: "겨울귤", message: "좋은 아침입니다", time: "09:01" },
      { nick: "종이비행기", message: "오늘도 다들 모이셨네요", time: "09:03" },
      { nick: "달빛고래", message: "월요일보다 화요일이 더 힘든 것 같아요", time: "09:09" },
      { nick: "퇴근길버스", message: "공감합니다", time: "09:10" },
      { nick: "솜사탕구름", message: "처음 들어와 봤어요 안녕하세요", time: "09:35" },
      { nick: "모과향기", message: "반갑습니다", time: "09:36" },
      { nick: "겨울귤", message: "어서 오세요", time: "09:36" },
      { nick: "솜사탕구름", message: "여기 분위기 좋네요", time: "09:38" },
      { nick: "종이비행기", message: "오전에 공시 하나 올라왔던데요", time: "10:15" },
      { nick: "달빛고래", message: "원문 읽어 보고 올게요", time: "10:17" },
      { nick: "퇴근길버스", message: "저도 제목만 봤어요", time: "10:20" },
      { nick: "달빛고래", message: "읽어 보니 정기 보고서였어요", time: "10:31" },
      { nick: "종이비행기", message: "알려 주셔서 감사해요", time: "10:32" },
      { nick: "솜사탕구름", message: "회의 다녀올게요", time: "11:02" },
      { nick: "겨울귤", message: "다녀오세요", time: "11:03" },
      { nick: "모과향기", message: "오늘 날씨가 꽤 춥네요", time: "11:40" },
      { nick: "퇴근길버스", message: "목도리 꼭 하세요", time: "11:42" },
      { nick: "모과향기", message: "다들 점심은 드셨나요", time: "12:38" },
      { nick: "퇴근길버스", message: "방금 먹고 왔어요", time: "12:39" },
      { nick: "종이비행기", message: "오후 장은 조용하네요", time: "12:45" },
      { nick: "모과향기", message: "그러게요 한산해요", time: "12:46" },
      { nick: "겨울귤", message: "공시 뜬 거 보신 분 있나요", time: "12:51" },
      { nick: "퇴근길버스", message: "아직 못 봤어요", time: "12:52" },
      { nick: "종이비행기", message: "저도 이따 찾아볼게요", time: "12:57" },
      { nick: "달빛고래", message: "오늘은 지켜보려고요", time: "13:04" },
    ],
  },
  {
    name: "삼성전기",
    logo: "samsung" as const,
    people: "69명 참여중",
    rate: "+0.94%",
    price: "1,070,000원",
    nick: "초록우산",
    message: "12시 발표 기다리는 중이에요",
    code: "009150",
    stockId: "K0067",
    chat: [
      { nick: "단팥호빵", message: "좋은 아침이에요", time: "09:04" },
      { nick: "초록우산", message: "안녕하세요", time: "09:06" },
      { nick: "물결무늬", message: "오늘 일정 있는 날이죠", time: "09:20" },
      { nick: "초록우산", message: "네 12시에 발표가 있어요", time: "09:21" },
      { nick: "파란대문", message: "오랜만에 들어왔어요", time: "09:48" },
      { nick: "단팥호빵", message: "반갑습니다 잘 지내셨어요", time: "09:49" },
      { nick: "파란대문", message: "이사하느라 바빴어요", time: "09:51" },
      { nick: "연필깎이", message: "고생 많으셨어요", time: "09:52" },
      { nick: "물결무늬", message: "커피 한 잔 하고 올게요", time: "10:10" },
      { nick: "유자청", message: "저는 벌써 두 잔째예요", time: "10:12" },
      { nick: "단팥호빵", message: "오늘은 따뜻한 차로 마셔요", time: "10:14" },
      { nick: "유자청", message: "자료는 어디서 보면 되나요", time: "10:40" },
      { nick: "초록우산", message: "회사 누리집 공지에 올라와요", time: "10:42" },
      { nick: "유자청", message: "감사합니다 찾아볼게요", time: "10:43" },
      { nick: "파란대문", message: "오전이 금방 가네요", time: "11:05" },
      { nick: "물결무늬", message: "벌써 점심 생각이 나요", time: "11:20" },
      { nick: "연필깎이", message: "오늘 방이 조용하네요", time: "11:32" },
      { nick: "단팥호빵", message: "다들 일하시나 봐요", time: "11:35" },
      { nick: "연필깎이", message: "저도 회의 들어가요", time: "11:36" },
      { nick: "파란대문", message: "발표가 몇 시였죠", time: "11:44" },
      { nick: "단팥호빵", message: "12시로 알고 있어요", time: "11:45" },
      { nick: "파란대문", message: "고맙습니다", time: "11:46" },
      { nick: "물결무늬", message: "점심 먹으면서 봐야겠네요", time: "11:52" },
      { nick: "초록우산", message: "12시 발표 기다리는 중이에요", time: "11:55" },
    ],
  },
];

// logo가 '/logos/stocks/<종목 id>.png'인 방은 동동이 구해 온 회사 로고예요(12/9, 석이가 써도 된다고 함. 132px 정사각으로만 맞춤, 쓰임은 준법 검토 필요).
// 04 '실시간 인기 채팅방'의 '더보기'를 누르면 뜨는 목록(components/community/HostRoomList.tsx)에만 나오는 방이에요
// (12/9 동동 요청, 석이 확인 필요). 종목 이름과 code는 섹터 DB 파일(report/data/reference/stocks.csv)에서 옮겼어요.
// 사람 수 · 값은 가상 수치(등락률은 03의 다른 시연용 종목처럼 0.00%), 닉네임과 글은 지어낸 것이에요.
export const DEMO_CHAT_ROOMS_MORE = [
  {
    name: "에이엘로봇",
    logo: "/logos/stocks/K0444.png",
    people: "26명 참여중",
    rate: "0.00%",
    price: "22,450원",
    nick: "토요산책",
    message: "오늘도 구경 왔어요",
    code: "471800",
    stockId: "K0444",
    chat: [
      { nick: "호두과자", message: "안녕하세요", time: "10:05" },
      { nick: "토요산책", message: "반갑습니다", time: "10:06" },
      { nick: "호두과자", message: "이 방은 처음이에요", time: "10:08" },
      { nick: "감나무집", message: "어서 오세요", time: "10:15" },
      { nick: "감나무집", message: "전시회 다녀오신 분 계세요?", time: "11:20" },
      { nick: "호두과자", message: "저는 못 갔어요", time: "11:24" },
      { nick: "토요산책", message: "오늘도 구경 왔어요", time: "12:40" },
    ],
  },
  {
    name: "빅웨이브로보틱스",
    logo: "/logos/stocks/K0043.png",
    people: "25명 참여중",
    rate: "0.00%",
    price: "28,300원",
    nick: "라디오소리",
    message: "점심 먹고 올게요",
    code: "0035S0",
    stockId: "K0043",
    chat: [
      { nick: "연못가", message: "좋은 아침이에요", time: "09:10" },
      { nick: "라디오소리", message: "안녕하세요", time: "09:12" },
      { nick: "민트초코", message: "오늘 방이 한산하네요", time: "10:30" },
      { nick: "연못가", message: "다들 바쁘신가 봐요", time: "10:33" },
      { nick: "민트초코", message: "저도 회의 가요", time: "10:34" },
      { nick: "라디오소리", message: "점심 먹고 올게요", time: "11:58" },
    ],
  },
  {
    name: "NAVER",
    logo: "/logos/stocks/K0174.png",
    people: "18명 참여중",
    rate: "0.00%",
    price: "251,000원",
    nick: "옥수수차",
    message: "공지 읽어 보고 올게요",
    code: "035420",
    stockId: "K0174",
    chat: [
      { nick: "바람개비", message: "안녕하세요", time: "09:20" },
      { nick: "옥수수차", message: "좋은 아침입니다", time: "09:22" },
      { nick: "바람개비", message: "공지 올라온 거 보셨어요?", time: "10:02" },
      { nick: "새우깡", message: "아직이요", time: "10:04" },
      { nick: "바람개비", message: "누리집에 있더라고요", time: "10:05" },
      { nick: "옥수수차", message: "공지 읽어 보고 올게요", time: "10:07" },
    ],
  },
  {
    name: "카카오",
    logo: "/logos/stocks/K0175.png",
    people: "14명 참여중",
    rate: "0.00%",
    price: "61,200원",
    nick: "은행나무",
    message: "다들 좋은 오후 보내세요",
    code: "035720",
    stockId: "K0175",
    chat: [
      { nick: "붕어빵", message: "안녕하세요", time: "09:31" },
      { nick: "은행나무", message: "반갑습니다", time: "09:33" },
      { nick: "붕어빵", message: "날이 많이 추워졌어요", time: "09:34" },
      { nick: "종달새", message: "따뜻하게 입으세요", time: "09:40" },
      { nick: "붕어빵", message: "감사합니다", time: "09:41" },
      { nick: "은행나무", message: "다들 좋은 오후 보내세요", time: "13:01" },
    ],
  },
];

// 목록 맨 위의 지수와 '국내주식' 방. 지수 값은 03 '오늘의 시장'의 시연용 값과 같아요.
export const DEMO_ROOM_INDEXES = [
  { name: "코스피", value: "5,518.27", rate: "0.00%" },
  { name: "코스닥", value: "756.13", rate: "0.00%" },
];
export const DEMO_MARKET_ROOM = { name: "국내주식", people: "9명 참여중", nick: "아침햇살", message: "오늘도 다들 반갑습니다" };

// 04 '실시간 인기 채팅방'의 '해외주식' 탭(12/9 동동 요청, 석이 확인 필요). 종목 이름과 code는 섹터 DB 파일의 해외 종목 줄에서 옮겼어요.
// 사람 수 · 등락률 · 값은 가상 수치, 닉네임과 글은 지어낸 것이에요. 실제 시세가 아니에요.
export const DEMO_CHAT_ROOMS_US = [
  {
    name: "엔비디아",
    logo: "/logos/stocks/U0001.png",
    people: "58명 참여중",
    rate: "+1.12%",
    price: "131.2400",
    nick: "밤샘코코아",
    message: "오늘은 여기까지 볼게요",
    code: "NVDA",
    stockId: "U0001",
    chat: [
      { nick: "밤샘코코아", message: "다들 안 주무세요?", time: "22:31" },
      { nick: "새벽두시", message: "개장 기다리는 중이에요", time: "22:33" },
      { nick: "밤샘코코아", message: "저도 알람 맞춰 놨어요", time: "22:34" },
      { nick: "달맞이꽃", message: "오늘 발표 일정 있나요", time: "22:40" },
      { nick: "새벽두시", message: "이번 주는 없다고 들었어요", time: "22:42" },
      { nick: "달맞이꽃", message: "고맙습니다", time: "22:43" },
      { nick: "야식은라면", message: "라면 끓이러 갑니다", time: "23:05" },
      { nick: "밤샘코코아", message: "부럽네요", time: "23:06" },
      { nick: "고요한밤", message: "개장했네요", time: "23:30" },
      { nick: "새벽두시", message: "시작부터 북적이네요", time: "23:31" },
      { nick: "야식은라면", message: "다녀왔어요", time: "23:38" },
      { nick: "달맞이꽃", message: "내일 출근이라 먼저 가요", time: "23:50" },
      { nick: "고요한밤", message: "푹 쉬세요", time: "23:51" },
      { nick: "밤샘코코아", message: "오늘은 여기까지 볼게요", time: "00:12" },
    ],
  },
  {
    name: "테슬라",
    logo: "/logos/stocks/U0278.png",
    people: "41명 참여중",
    rate: "-0.48%",
    price: "412.5500",
    nick: "늦은저녁",
    message: "저도 곧 자러 가요",
    code: "TSLA",
    stockId: "U0278",
    chat: [
      { nick: "별똥별", message: "안녕하세요", time: "22:20" },
      { nick: "늦은저녁", message: "반갑습니다", time: "22:22" },
      { nick: "별똥별", message: "오늘 방이 조용하네요", time: "22:25" },
      { nick: "올빼미족", message: "이제 슬슬 모일 시간이죠", time: "22:48" },
      { nick: "늦은저녁", message: "개장 30분 전이네요", time: "23:00" },
      { nick: "자정버스", message: "퇴근하고 이제 들어왔어요", time: "23:12" },
      { nick: "올빼미족", message: "고생하셨어요", time: "23:13" },
      { nick: "자정버스", message: "오늘 소식 있었나요", time: "23:15" },
      { nick: "별똥별", message: "공식 발표는 못 봤어요", time: "23:17" },
      { nick: "늦은저녁", message: "저도 찾아보는 중이에요", time: "23:20" },
      { nick: "올빼미족", message: "개장했어요", time: "23:30" },
      { nick: "자정버스", message: "졸려서 눈이 감기네요", time: "23:58" },
      { nick: "별똥별", message: "무리하지 마세요", time: "23:59" },
      { nick: "늦은저녁", message: "저도 곧 자러 가요", time: "00:08" },
    ],
  },
  {
    name: "애플",
    logo: "/logos/stocks/U0128.png",
    people: "33명 참여중",
    rate: "0.00%",
    price: "228.1000",
    nick: "창가자리",
    message: "다들 좋은 밤 보내세요",
    code: "AAPL",
    stockId: "U0128",
    chat: [
      { nick: "사과한쪽", message: "좋은 밤이에요", time: "22:10" },
      { nick: "창가자리", message: "안녕하세요", time: "22:12" },
      { nick: "사과한쪽", message: "새 제품 발표 보신 분 있나요", time: "22:30" },
      { nick: "겨울이불", message: "영상으로 봤어요", time: "22:33" },
      { nick: "창가자리", message: "저는 아직이에요", time: "22:35" },
      { nick: "달빛산책", message: "다들 일찍 오셨네요", time: "23:02" },
      { nick: "겨울이불", message: "습관이 됐어요", time: "23:04" },
      { nick: "달빛산책", message: "저도요", time: "23:05" },
      { nick: "사과한쪽", message: "개장 전에 차 한 잔 해요", time: "23:15" },
      { nick: "창가자리", message: "좋네요", time: "23:16" },
      { nick: "겨울이불", message: "개장했네요", time: "23:30" },
      { nick: "달빛산책", message: "오늘은 조용히 지켜봐요", time: "23:41" },
      { nick: "사과한쪽", message: "저는 먼저 들어갈게요", time: "00:02" },
      { nick: "창가자리", message: "다들 좋은 밤 보내세요", time: "00:05" },
    ],
  },
];

// '해외주식' 탭의 '더보기' 목록에만 나오는 방.
export const DEMO_CHAT_ROOMS_US_MORE = [
  {
    name: "마이크로소프트",
    logo: "/logos/stocks/U0135.png",
    people: "19명 참여중",
    rate: "0.00%",
    price: "415.3000",
    nick: "등대지기",
    message: "천천히 보다 갈게요",
    code: "MSFT",
    stockId: "U0135",
    chat: [
      { nick: "구름다리", message: "안녕하세요", time: "22:41" },
      { nick: "모닥불", message: "반갑습니다", time: "22:43" },
      { nick: "구름다리", message: "이 방은 한산하네요", time: "22:50" },
      { nick: "등대지기", message: "조용해서 좋아요", time: "23:10" },
      { nick: "모닥불", message: "개장했어요", time: "23:30" },
      { nick: "등대지기", message: "천천히 보다 갈게요", time: "23:44" },
    ],
  },
  {
    name: "AMD",
    logo: "/logos/stocks/U0005.png",
    people: "12명 참여중",
    rate: "0.00%",
    price: "118.7500",
    nick: "눈사람",
    message: "저도 같이 기다려요",
    code: "AMD",
    stockId: "U0005",
    chat: [
      { nick: "연탄난로", message: "좋은 밤입니다", time: "22:55" },
      { nick: "눈사람", message: "안녕하세요", time: "22:57" },
      { nick: "연탄난로", message: "다들 저녁은 드셨어요?", time: "23:01" },
      { nick: "눈사람", message: "방금 먹었어요", time: "23:03" },
      { nick: "호롱불", message: "개장 기다리는 중이에요", time: "23:20" },
      { nick: "눈사람", message: "저도 같이 기다려요", time: "23:22" },
    ],
  },
  {
    name: "브로드컴",
    logo: "/logos/stocks/U0003.png",
    people: "9명 참여중",
    rate: "0.00%",
    price: "236.9000",
    nick: "군고구마",
    message: "알겠습니다 고마워요",
    code: "AVGO",
    stockId: "U0003",
    chat: [
      { nick: "자작나무", message: "처음 와 봤어요", time: "23:05" },
      { nick: "털장갑", message: "어서 오세요", time: "23:07" },
      { nick: "자작나무", message: "감사합니다", time: "23:08" },
      { nick: "군고구마", message: "오늘 일정 아시는 분", time: "23:26" },
      { nick: "털장갑", message: "공지에는 없었어요", time: "23:28" },
      { nick: "군고구마", message: "알겠습니다 고마워요", time: "23:29" },
    ],
  },
];

// 해외 목록 맨 위의 지수와 '해외주식' 방(가상 수치).
export const DEMO_ROOM_INDEXES_US = [
  { name: "나스닥", value: "24,000.00", rate: "0.00%" },
  { name: "다우존스", value: "50,000.00", rate: "0.00%" },
];
export const DEMO_MARKET_ROOM_US = { name: "해외주식", people: "7명 참여중", nick: "밤샘코코아", message: "오늘도 다들 반갑습니다" };

export const DEMO_DISCUSSIONS = [
  {
    author: "아침공시",
    profile: "default" as const,
    meta: "15시간 전 ·",
    tag: "#삼성전자",
    title: "장 시작 전 체크 세 가지",
    body: [
      "주주 여러분, 좋은 아침이에요.",
      "​",
      "오늘 볼 일정을 세 가지로 정리했어요. 개장 전 공시, 오후 지표 발표 시간, 이번 주 실적 발표 일정이에요.",
    ],
    likes: "128",
    comments: "37",
  },
  {
    author: "차트산책",
    profile: "sample" as const,
    meta: "18시간 전 ·",
    tag: "#SK하이닉스",
    title: "이번 주 일정 미리 보기",
    body: ["주주 여러분, 이번 주에 예정된 발표와 일정을 날짜순으로 모아 봤어요."],
    likes: "81",
    comments: "22",
  },
];

export const DEMO_RISING = [
  { rank: "1", name: "차트산책", profile: "sample" as const, followers: "팔로워 1,204" },
  { rank: "2", name: "배당일기", profile: "default" as const, followers: "팔로워 836" },
  { rank: "3", name: "시황메모", profile: "default" as const, followers: "팔로워 517" },
];

export const DEMO_TRADERS = [
  { name: "꾸준한수달", followers: "팔로워 1,049", pnl: "+128,450,000원", win: "62.50%", ratio: "1.80%" },
  { name: "느린거북", followers: "팔로워 742", pnl: "+96,120,000원", win: "58.33%", ratio: "1.65%" },
];

export const DEMO_PROFILES = [
  { name: "차트산책", profile: "sample" as const },
  { name: "원칙지키기", profile: "default" as const },
  { name: "한걸음씩", profile: "default" as const },
];

// 04의 화살표를 누르면 열리는 목록 화면(components/community/HostLists.tsx, 12/9 동동 요청)의 시연용 값이에요.
// 닉네임과 숫자는 모두 지어낸 것이고, 앞쪽 줄은 위 04의 값과 같아요. 실제 앱 이용자의 닉네임 · 값은 옮기지 않았어요.
export const DEMO_RISING_ALL = [
  ...DEMO_RISING.map(({ name, profile, followers }) => ({ name, profile, followers })),
  { name: "꾸준한수달", profile: "default" as const, followers: "팔로워 1,049" },
  { name: "느린거북", profile: "default" as const, followers: "팔로워 742" },
  { name: "원칙지키기", profile: "default" as const, followers: "팔로워 463" },
  { name: "한걸음씩", profile: "default" as const, followers: "팔로워 388" },
  { name: "새벽참새", profile: "default" as const, followers: "팔로워 301" },
  { name: "공시읽는밤", profile: "default" as const, followers: "팔로워 274" },
  { name: "점심산책", profile: "default" as const, followers: "팔로워 219" },
  { name: "기록하는곰", profile: "default" as const, followers: "팔로워 186" },
];

export const DEMO_TRADERS_ALL = [
  { rank: 1, ...DEMO_TRADERS[0], mdd: "2.10%", sharpe: "1.9" },
  { rank: 2, ...DEMO_TRADERS[1], mdd: "4.60%", sharpe: "1.2" },
  { rank: 3, name: "새벽참새", followers: "팔로워 301", pnl: "+54,300,000원", win: "55.00%", ratio: "1.40%", mdd: "6.30%", sharpe: "0.8" },
];

export const DEMO_PROFILES_ALL = [
  ...DEMO_PROFILES,
  { name: "배당일기", profile: "default" as const },
  { name: "시황메모", profile: "default" as const },
  { name: "꾸준한수달", profile: "default" as const },
  { name: "느린거북", profile: "default" as const },
  { name: "새벽참새", profile: "default" as const },
  { name: "공시읽는밤", profile: "default" as const },
  { name: "점심산책", profile: "default" as const },
];

// 03 '지금 이 순간'의 더보기를 누르면 열리는 실시간조회순위 화면(HostLists.tsx의 RankMore, 12/9 동동 요청)의 시연용 값이에요.
// 새로 지은 숫자는 없어요: 1~5위는 03 '지금 이 순간', 키움증권은 03 '즐겨보는 종목', 나머지 넷은 위 채팅방 목록의 값 그대로예요.
// 실제 앱의 순위 · 주가 · 등락률은 옮기지 않았어요. '30초전대비율'은 모두 0.00%로 뒀어요.
export const DEMO_VIEW_RANK = [
  { name: "삼성전자", stockId: "K0002", price: "205,500", rate: "+2.24%", up: true },
  { name: "SK하이닉스", stockId: "K0001", price: "1,388,000", rate: "+3.81%", up: true },
  { name: "엑스게이트", stockId: "K0054", price: "25,850", rate: "0.00%", up: false },
  { name: "LG씨엔에스", stockId: "K0039", price: "90,800", rate: "0.00%", up: false },
  { name: "아이씨티케이", stockId: "K0162", price: "36,000", rate: "0.00%", up: false },
  { name: "에이엘로봇", stockId: "K0444", price: "22,450", rate: "0.00%", up: false },
  { name: "빅웨이브로보틱스", stockId: "K0043", price: "28,300", rate: "0.00%", up: false },
  { name: "NAVER", stockId: "K0174", price: "251,000", rate: "0.00%", up: false },
  { name: "카카오", stockId: "K0175", price: "61,200", rate: "0.00%", up: false },
  { name: "키움증권", stockId: "K0639", price: "242,500", rate: "+0.62%", up: true },
];

// 04 '지금 주목받고 있는 토론' 카드의 댓글창(HostMenuScreens.tsx의 CommentSheet, 12/9 동동 요청)에 보이는 시연용 댓글이에요.
// 닉네임과 글은 모두 지어낸 것이고, 두 카드가 같은 여섯 줄을 보여 줘요. 카드의 댓글 수(피그마 값)와는 맞추지 않았어요.
export const DEMO_COMMENTS = [
  { nick: "점심산책", text: "정리 감사합니다. 덕분에 아침에 한 번에 봤어요.", time: "14시간 전" },
  { nick: "기록하는곰", text: "발표 시간은 어디서 확인하시나요?", time: "13시간 전" },
  { nick: "새벽참새", text: "저는 공시부터 챙겨 봅니다.", time: "11시간 전" },
  { nick: "느린거북", text: "매주 올려 주셔서 잘 보고 있어요.", time: "9시간 전" },
  { nick: "공시읽는밤", text: "일정표로 저장해 뒀어요.", time: "6시간 전" },
  { nick: "한걸음씩", text: "오늘도 좋은 하루 보내세요.", time: "2시간 전" },
];

// 04 '키움증권 알리미' 탭의 알림 세 장(12/9 동동 요청, components/community/CardTabs.tsx).
// 12/11 석이 요청: 이스터에그처럼 키웃키웃 · 키무새 · 둥지를 소개하는 글로 바꿨어요. 말투는 영웅문S# 알리미의
// '[AI says] 종목명' 카드(제목 · 두 줄 글)와 눌렀을 때 게시물(줄머리표 세 줄)을 따랐어요.
// 서비스 설명만 담고, 숫자나 앞날 · 매매를 말하는 글은 넣지 않아요(CLAUDE.md 3절 8번, 4절). 글은 가안이에요.
// 실제 공시 알림 연동은 하지 않았어요.
export type AlrimiPost = {
  title: string; // 카드와 게시물 제목
  name: string; // 게시물 화면 맨 위 이름(영웅문S#은 종목명)
  card: string; // 카드의 두 줄 글
  lines: readonly string[]; // 게시물의 줄머리표 글
};

export const DEMO_ALRIMI: readonly AlrimiPost[] = [
  {
    title: "[AI says] 키웃키웃",
    name: "키웃키웃",
    card: "키웃키웃, 정부 발언이 나오면 24시간 열리는 '둥지'로 커뮤니티 탭에 등장…",
    lines: [
      "키웃키웃, 정부 발언이 나오면 그 발언의 '둥지'가 24시간(영업일 기준) 열려",
      "둥지마다 관련 섹터 종목이 비슷한 과거 발언 뒤에 어떻게 움직였는지 '○건 중 상승 ○ · 하락 ○ · 무반응 ○'으로 보여 줘",
      "앞날을 말하지 않고, 있었던 일만 건수로 전한다고 밝혀",
    ],
  },
  {
    title: "[AI says] 키무새",
    name: "키무새",
    card: "키무새, 정부 발언을 정리하고 둥지 채팅을 지키는 AI 봇으로 첫선…",
    lines: [
      "키무새, 정부 발언을 번역 · 요약하고 관련 섹터를 나눠 둥지에 올려",
      "둥지 지킴이와 함께 투자 권유 · 리딩 · 허위 정보 · 개인정보 · 욕설을 실시간으로 걸러",
      "키무새는 정해 둔 문장으로만 말하고, 매매 의견을 내지 않는다고 밝혀",
    ],
  },
  {
    title: "[AI says] 둥지",
    name: "둥지",
    card: "둥지에 모인 이용자들, 투표와 실시간 채팅으로 정부 발언을 함께 읽어…",
    lines: [
      "둥지에서 종목마다 오른다 · 내린다에 투표하면 참여자 비율이 보여",
      "투표 결과는 과거 반응 건수 계산에 쓰지 않아",
      "24시간이 지나 닫힌 둥지는 둥지 보관함에 남아",
    ],
  },
];

// 04 방 목록(국내 · 해외)의 모든 종목방. 활동 엔진 · 채우기 스크립트가 이 방들에 가상 글을 넣어요(12/10, lib/host-rooms.ts).
export const HOST_ROOMS: readonly { stockId: string; name: string }[] = [
  ...DEMO_CHAT_ROOMS,
  ...DEMO_CHAT_ROOMS_MORE,
  ...DEMO_CHAT_ROOMS_US,
  ...DEMO_CHAT_ROOMS_US_MORE,
].map((r) => ({ stockId: r.stockId, name: r.name }));
