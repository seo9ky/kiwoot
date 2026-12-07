import { redirect } from "next/navigation";

// 14 닫힌 둥지 전체는 12/8 08 둥지 보관함(/nests)으로 합쳤어요(석이 요청, 설문 시안).
// 예전 주소로 오면 둥지 보관함으로 보내요.
export default function ClosedNestsPage() {
  redirect("/nests");
}
