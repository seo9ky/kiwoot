// DB를 읽지 못했을 때 보여 주는 안내
export function DbNotice({ reason }: { reason: "no-config" | "error" }) {
  return (
    <p className="rounded-xl bg-zinc-100 px-4 py-3 text-sm text-zinc-600">
      {reason === "no-config"
        ? "DB 연결 설정 전이에요. (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)"
        : "둥지를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요."}
    </p>
  );
}

export function DemoBadge() {
  return (
    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
      시연용
    </span>
  );
}
