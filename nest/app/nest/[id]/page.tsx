import Link from "next/link";
import { Suspense } from "react";
import { ChatSheet } from "@/components/ChatSheet";
import { DbNotice, DemoBadge } from "@/components/Notice";
import { isOpen, remainingText } from "@/lib/clock";
import {
  getNest,
  MIN_CASES,
  type NestSector,
  type SignalRow,
} from "@/lib/nests";

// 05 열린 둥지(간단판): 발언 정리, 섹터, 종목별 과거 반응 건수. 피그마 05를 따라 다듬을 자리예요.
export default function NestPage({ params }: PageProps<"/nest/[id]">) {
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 py-6">
      <Link href="/" className="text-sm text-zinc-500">
        ← 둥지 목록
      </Link>
      <Suspense
        fallback={<p className="text-sm text-zinc-400">둥지를 불러오는 중…</p>}
      >
        <NestBody params={params} />
      </Suspense>
    </main>
  );
}

// match_level: 비슷한 과거 발언을 어디까지 넓혀 찾았는지
const MATCH_LABEL: Record<string, string> = {
  "0": "같은 유형의 과거 발언",
  "1": "단계를 넓혀 찾음",
  "2": "단계·인물을 넓혀 찾음",
};

function matchLabel(level: number | null): string {
  return level === null
    ? `근거 부족 (사례 ${MIN_CASES}건 미만)`
    : (MATCH_LABEL[String(level)] ?? "");
}

async function NestBody({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const nestId = Number(id);
  if (!Number.isInteger(nestId) || nestId <= 0) return <NotFound />;

  const res = await getNest(nestId);
  if (!res.ok) return <DbNotice reason={res.reason} />;
  if (!res.data) return <NotFound />;

  const nest = res.data;
  const left = remainingText(nest.closesAt);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          {nest.isDemo && <DemoBadge />}
          <span className="text-xs text-zinc-400">
            {left ? `닫히기까지 ${left}` : "닫힌 둥지"}
          </span>
        </div>
        <h1 className="text-xl font-bold">{nest.title}</h1>
        {nest.oneLine && (
          <p className="text-sm text-zinc-600">{nest.oneLine}</p>
        )}
        {nest.postBody && (
          <p className="whitespace-pre-line rounded-2xl bg-zinc-50 px-4 py-3 text-sm text-zinc-700">
            {nest.postBody}
          </p>
        )}
      </header>

      <p className="text-xs text-zinc-500">
        비슷한 과거 발언 뒤에 주가가 어떻게 움직였는지 건수로만 보여 줘요.
        앞으로의 움직임을 말하지 않아요.
        {nest.isDemo && " 이 둥지의 건수는 시연용 값이에요."}
      </p>

      {nest.sectors.length === 0 && (
        <p className="text-sm text-zinc-400">관련 섹터가 아직 없어요.</p>
      )}
      {nest.sectors.map((s) => (
        <SectorBlock
          key={s.sectorId}
          sector={s}
          rows={nest.signals.filter((r) => r.sectorId === s.sectorId)}
        />
      ))}

      <ChatSheet nestId={nest.id} open={isOpen(nest.closesAt, nest.closedAt)} />
    </div>
  );
}

function SectorBlock({
  sector,
  rows,
}: {
  sector: NestSector;
  rows: SignalRow[];
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">{sector.name}</h2>
        <span className="text-xs text-zinc-400">
          {matchLabel(sector.matchLevel)}
        </span>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-zinc-400">보여 줄 종목 건수가 없어요.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-zinc-100 rounded-2xl border border-zinc-200">
          {rows.map((r) => (
            <li
              key={r.stockId}
              className="flex items-center justify-between gap-3 px-4 py-3"
            >
              <span className="text-sm font-medium">{r.name}</span>
              <span className="text-right text-xs text-zinc-600">
                {r.cases >= MIN_CASES
                  ? `${r.cases}건 중 상승 ${r.up} · 하락 ${r.down} · 무반응 ${r.none}`
                  : `${r.cases}건 · 근거 부족`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function NotFound() {
  return <p className="text-sm text-zinc-500">찾는 둥지가 없어요.</p>;
}
