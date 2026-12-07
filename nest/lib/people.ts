import { getSupabase } from "@/lib/supabase";

// 둥지마다 참여 인원(DB 변경 20번 nest_people(), 가안 정의)
// - people: 그 둥지에서 투표(뺀 표 제외)·채팅(전송 차단 제외)·모이 가운데 하나라도 한 사람 수
// - voters: 결과에 센 표를 낸 사람 수. 열린 둥지는 null(투표 전에 남의 표를 보여 주지 않아요)
// 못 읽으면(20번 적용 전 포함) 빈 Map이에요. 화면은 그때 참여 인원을 빼요.
export type NestPeople = { people: number; voters: number | null };

export async function nestPeople(
  ids: number[],
): Promise<Map<number, NestPeople>> {
  const map = new Map<number, NestPeople>();
  const db = getSupabase();
  if (!db || ids.length === 0) return map;
  const { data, error } = await db.rpc("nest_people", { p_nest_ids: ids });
  if (error) return map;
  for (const r of (data ?? []) as {
    nest_id: number;
    people: number;
    voters: number | null;
  }[]) {
    map.set(Number(r.nest_id), {
      people: Number(r.people),
      voters: r.voters === null ? null : Number(r.voters),
    });
  }
  return map;
}
