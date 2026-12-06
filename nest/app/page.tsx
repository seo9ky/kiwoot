import Link from "next/link";
import { Suspense } from "react";
import { DbNotice, DemoBadge } from "@/components/Notice";
import { isOpen, koreanTime, remainingText } from "@/lib/clock";
import { listNests, type NestSummary } from "@/lib/nests";

// 04 커뮤니티 탭(간단판): 열린 둥지와 닫힌 둥지 목록. 피그마 04를 따라 다듬을 자리예요.
export default function Home() {
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 py-6">
      <header>
        <h1 className="text-2xl font-bold">키웃키웃</h1>
        <p className="mt-1 text-sm text-zinc-500">
          정부 발언이 나오면 24시간 동안 둥지가 열려요.
        </p>
      </header>
      <Suspense
        fallback={<p className="text-sm text-zinc-400">둥지를 불러오는 중…</p>}
      >
        <NestList />
      </Suspense>
    </main>
  );
}

async function NestList() {
  const res = await listNests();
  if (!res.ok) return <DbNotice reason={res.reason} />;
  if (res.data.length === 0) {
    return <p className="text-sm text-zinc-500">아직 열린 둥지가 없어요.</p>;
  }

  const open = res.data.filter((n) => isOpen(n.closesAt, n.closedAt));
  const closed = res.data.filter((n) => !isOpen(n.closesAt, n.closedAt));

  return (
    <div className="flex flex-col gap-6">
      <Section title="열린 둥지" items={open} />
      {closed.length > 0 && <Section title="닫힌 둥지" items={closed} />}
    </div>
  );
}

function Section({ title, items }: { title: string; items: NestSummary[] }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold text-zinc-700">{title}</h2>
      {items.length === 0 && <p className="text-sm text-zinc-400">없어요.</p>}
      {items.map((n) => {
        const nestOpen = isOpen(n.closesAt, n.closedAt);
        const left = nestOpen ? remainingText(n.closesAt) : null;
        return (
          <Link
            key={n.id}
            href={`/nest/${n.id}`}
            className="flex flex-col gap-1 rounded-2xl border border-zinc-200 px-4 py-3 active:bg-zinc-50"
          >
            <div className="flex items-center gap-2">
              {n.isDemo && <DemoBadge />}
              <span className="font-semibold">{n.title}</span>
            </div>
            {n.oneLine && (
              <span className="text-sm text-zinc-600">{n.oneLine}</span>
            )}
            <span className="text-xs text-zinc-400">
              {nestOpen
                ? `닫히기까지 ${left ?? "곧"}`
                : `${koreanTime(n.closedAt ?? n.closesAt)}에 닫힘`}
            </span>
          </Link>
        );
      })}
    </section>
  );
}
