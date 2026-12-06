import Link from "next/link";
import { Suspense } from "react";
import { ChatSheet } from "@/components/ChatSheet";
import { SignalBoard, type SectorBoard } from "@/components/SignalBoard";
import { MarkSeen } from "@/components/MarkSeen";
import { DbNotice, DemoBadge } from "@/components/Notice";
import { isOpen, koreanTime, remainingText } from "@/lib/clock";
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
  "3": "주제를 넓혀 찾음 (섹터·방향만 같음)",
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
  const open = isOpen(nest.closesAt, nest.closedAt);
  const left = open ? remainingText(nest.closesAt) : null;
  const closedAt = nest.closedAt ?? nest.closesAt;

  return (
    <div className="flex flex-col gap-6">
      <MarkSeen nestId={nest.id} />
      <header className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          {nest.isDemo && <DemoBadge />}
          <span className="text-xs text-zinc-400">
            {open
              ? `닫히기까지 ${left ?? "곧"}`
              : `닫힌 둥지 · ${koreanTime(closedAt)}에 닫혔어요`}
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

      {!open && (
        <p className="rounded-2xl bg-zinc-100 px-4 py-3 text-sm text-zinc-600">
          닫힌 둥지예요. 투표와 채팅은 끝났고, 종목마다 투표 결과와 채팅 기록을
          읽을 수 있어요.
        </p>
      )}

      <SignalBoard
        nestId={nest.id}
        open={open}
        boards={nest.sectors.map((s) => toBoard(s, nest.signals))}
      />

      <ChatSheet nestId={nest.id} open={open} />
    </div>
  );
}

// 화면에 보일 문장은 서버에서 만들어요(건수는 DB 값 그대로).
function toBoard(sector: NestSector, signals: SignalRow[]): SectorBoard {
  return {
    sectorId: sector.sectorId,
    name: sector.name,
    matchText: matchLabel(sector.matchLevel),
    rows: signals
      .filter((r) => r.sectorId === sector.sectorId)
      .map((r) => ({
        stockId: r.stockId,
        name: r.name,
        signalText:
          r.cases >= MIN_CASES
            ? `${r.cases}건 중 상승 ${r.up} · 하락 ${r.down} · 무반응 ${r.none}`
            : `${r.cases}건 · 근거 부족`,
      })),
  };
}

function NotFound() {
  return <p className="text-sm text-zinc-500">찾는 둥지가 없어요.</p>;
}
