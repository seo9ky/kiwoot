"use client";

import { useEffect, useMemo, useState } from "react";
import { HostStockChat } from "@/components/community/HostStockChat";
import { useLiveQuotes, useRoomInfo } from "@/components/community/host-room-data";
import { priceText, rateText } from "@/lib/live-quotes";
import { stockLogo } from "@/lib/stock-logos";
import { getSupabaseBrowser } from "@/lib/supabase-browser";

// 05-3 종목방(12/10 동동 요청): 둥지의 종목 시트에서 종목방 칸을 누르면, 04 '실시간 인기 채팅방'의 방과 같은
// 영웅문S# 종목 채팅방(HostStockChat)이 열려요. 12/10까지는 회색 칸만 있는 자리 표시 화면이었어요.
// 둥지에 나온 어느 종목이든 같은 화면이에요. 값은 모두 DB에서 읽고, 화면에서 정해 넣는 숫자는 없어요.
// - 채팅 줄: 가상 영웅문S# 종목방 DB(stock_room_page, HostStockChat이 5초마다 읽어요). 아직 글이 없는 방은 빈 방이에요.
// - 사람 수: stock_room_info()가 센 값(15초마다). 못 읽으면 종목 시트의 종목방 칸과 같은 stock_room_brief() 값.
// - 값 · 등락률(국내 종목만 보여요): 키움 현재가(live_quotes, 10초마다). 없으면 마지막 거래일 종가와 전 거래일 대비 %
//   (stock_room_brief, 키움 일봉에서 SQL이 계산). 둘 다 없으면 비워 둬요.
// - 종목코드: DB stocks.kiwoom_code(섹터 DB 파일에서 온 값).
// - 해외 종목은 04의 해외 방처럼 아래에서 올라온 시트 모양이라 값 · 종목코드 칸이 없어요.
// 내가 쓴 글은 04와 같이 이 화면에서만 기억하고 어디에도 보내지 않아요(둥지 채팅 06 · 둥지 지킴이와 이어지지 않아요).

const NO_CHAT = [] as const;

type Brief = { close: number | null; pct: number | null; people: number | null };

function useBrief(nestId: number, stockId: string): Brief | null {
  const [brief, setBrief] = useState<Brief | null>(null);
  useEffect(() => {
    const db = getSupabaseBrowser();
    if (!db) return;
    let alive = true;
    (async () => {
      try {
        const { data, error } = await db.rpc("stock_room_brief", { p_nest_id: nestId, p_stock_id: stockId });
        if (!alive || error) return;
        const r = (Array.isArray(data) ? data[0] : data) as {
          close: number | string | null;
          change_pct: number | string | null;
          people: number | string | null;
        } | null;
        if (!r) return;
        const num = (v: number | string | null) => {
          if (v === null || v === undefined || v === "") return null;
          const n = Number(v);
          return Number.isFinite(n) ? n : null;
        };
        setBrief({ close: num(r.close), pct: num(r.change_pct), people: num(r.people) });
      } catch {
        // 못 읽으면 값 칸을 비워 둬요.
      }
    })();
    return () => {
      alive = false;
    };
  }, [nestId, stockId]);
  return brief;
}

export function NestStockRoom({
  nestId,
  stockId,
  name,
  code,
  domestic,
  onClosed,
}: {
  nestId: number;
  stockId: string;
  name: string;
  code: string | null;
  domestic: boolean;
  onClosed: () => void;
}) {
  const ids = useMemo(() => [stockId], [stockId]);
  const info = useRoomInfo(ids);
  // 키움 현재가는 국내 종목만 받아요(04와 같음).
  const quotes = useLiveQuotes(domestic ? ids : NO_IDS);
  const brief = useBrief(nestId, stockId);

  const quote = quotes?.get(stockId);
  const priceValue = quote?.price ?? brief?.close ?? null;
  const pctValue = quote ? quote.pct : (brief?.pct ?? null);
  const peopleValue = info?.get(stockId)?.people ?? brief?.people ?? null;

  return (
    <HostStockChat
      name={name}
      code={code ?? ""}
      stockId={stockId}
      price={priceValue === null ? "" : priceText(priceValue)}
      rate={pctValue === null ? "" : rateText(pctValue)}
      people={peopleValue === null ? "" : peopleValue.toLocaleString("ko-KR")}
      chat={NO_CHAT}
      logo={stockLogo(stockId) ?? undefined}
      market={domestic ? "kr" : "us"}
      backLabel="둥지로 돌아가기"
      onClosed={onClosed}
    />
  );
}

const NO_IDS: readonly string[] = [];
