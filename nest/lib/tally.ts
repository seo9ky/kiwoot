// 투표 결과 한 줄(vote_tally의 답). 서버(lib/votes.ts)와 종목 카드(SignalBoard)가 같이 써요.
export type TallyRow = {
  stockId: string;
  mine: "up" | "down" | null;
  up: number;
  down: number;
  held: number; // 이상 투표 확인 중이라 결과에 세지 않은 표
};

export function toTallyRows(data: unknown): TallyRow[] {
  return (
    (data ?? []) as {
      stock_id: string;
      mine: "up" | "down" | null;
      up: number;
      down: number;
      held?: number | null;
    }[]
  ).map((r) => ({
    stockId: r.stock_id,
    mine: r.mine,
    up: Number(r.up),
    down: Number(r.down),
    held: Number(r.held ?? 0),
  }));
}
