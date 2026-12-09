// 종목 로고(12/7 석이가 준 그림, SK하이닉스 · 삼성전자는 피그마 04 화면에 석이가 넣은 그림). 키는 섹터 DB 파일(report/data/reference/stocks.csv)의 종목 id예요.
// 그림은 석이가 준 파일을 132px 정사각으로만 맞췄어요(public/logos/stocks/). 회사 로고의 쓰임은 준법 검토 필요예요.
// 없는 종목은 지금처럼 첫 글자 원이에요.
export const STOCK_LOGOS: Record<string, string> = {
  K0001: "/logos/stocks/K0001.png", // SK하이닉스(피그마 04의 logo-skhynix.png로 만듦)
  K0003: "/logos/stocks/K0001.png", // SK스퀘어(12/9 동동 요청: SK하이닉스와 같은 그림을 써요. 석이 확인 필요)
  K0002: "/logos/stocks/K0002.png", // 삼성전자(피그마 04의 logo-samsung.png)
  K0188: "/logos/stocks/K0188.png", // 하이브
  K0191: "/logos/stocks/K0191.png", // 에스엠
  K0228: "/logos/stocks/K0228.png", // 제일기획
};

export function stockLogo(stockId: string): string | null {
  return STOCK_LOGOS[stockId] ?? null;
}
