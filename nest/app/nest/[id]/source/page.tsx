import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DbNotice, DemoBadge } from "@/components/Notice";
import { NestHeader } from "@/components/NestRoom";
import { getNestSource } from "@/lib/nests";
import { parseNestId, postTime } from "@/lib/room";

// 둥지 게시물의 '원문 보기'를 누르면 오는 화면(12/9 동동 요청, 석이 확인 필요 · 준법 검토 필요).
// 전에는 바로 바깥 사이트(X 등)로 나갔는데, 이제 키웃키웃 안에서 원문을 읽기 좋은 줄 글로 보여요.
// 지키는 것(루트 CLAUDE.md 3절 9번):
// - 원문(statements.original_text)은 한 글자도 고치지 않아요. 줄바꿈 자리에서 문단으로 나눠 보여 주기만 해요.
// - 우리말로 옮긴 글(statements.korean_text)은 둥지 리포트가 받아 둔 번역이라 'AI 번역' 표시를 붙이고, 원문을 늘 같이 둬요.
// - 요약 · 해설 · 소제목 · 숫자를 새로 만들어 넣지 않아요(실제 앱의 해설 글 같은 꾸밈은 하지 않음).
// - 맨 아래에 실제 게시물로 가는 링크를 늘 둬요(https 주소만).
// 남의 글을 화면에 옮겨 싣는 것의 쓰임(저작권 · 약관)은 준법 검토 필요예요.
export default function NestSourcePage({ params }: PageProps<"/nest/[id]/source">) {
  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-white pt-[calc(env(safe-area-inset-top)+8px)] pb-[calc(env(safe-area-inset-bottom)+32px)]">
      <NestHeader />
      <Suspense fallback={<p className="px-[24px] py-6 text-sm text-zinc-400">원문을 불러오는 중…</p>}>
        <Body params={params} />
      </Suspense>
    </main>
  );
}

const COUNTRY_NAME = { KR: "한국 정부", US: "미국 정부" } as const;
// 어디에 올라온 글인지(statements.source). 모르는 값은 표시하지 않아요.
const SOURCE_NAME: Record<string, string> = { x: "X 게시물", policy_kr: "정책브리핑", policy_us: "GovInfo" };

// 줄바꿈 자리에서 문단으로만 나눠요(글자는 그대로).
const paragraphs = (text: string) =>
  text
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

async function Body({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const nestId = parseNestId(id);
  if (nestId === null) notFound();
  const res = await getNestSource(nestId);
  if (!res.ok)
    return (
      <div className="px-[19px] py-4">
        <DbNotice reason={res.reason} />
      </div>
    );
  if (!res.data) notFound();
  const s = res.data;
  const meta = [s.country ? COUNTRY_NAME[s.country] : null, SOURCE_NAME[s.source] ?? null, s.publishedAt ? postTime(s.publishedAt) : null].filter(Boolean);

  return (
    <article className="flex flex-col px-[24px] pt-[14px] tracking-[-0.02em] max-[400px]:px-[18px]">
      <p className="flex items-center gap-[6px] text-[13px] leading-[18px] text-[#999]">
        <span className="rounded-[4px] bg-[#f4f1ff] px-[6px] py-[1px] font-medium text-[#6a42de]">원문</span>
        {s.isDemo && <DemoBadge />}
        <span className="min-w-0 truncate">{meta.join(" · ")}</span>
      </p>
      <h1 className="mt-[10px] text-[23px] leading-[31px] font-bold break-keep text-[#222]">{s.title}</h1>

      {s.korean && (
        <section aria-label="우리말로 옮긴 글" className="mt-[26px] flex flex-col gap-[14px]">
          <h2 className="flex items-center gap-[6px] text-[15px] leading-[20px] font-bold text-[#222]">
            우리말로 옮긴 글
            <span className="rounded-[4px] bg-[#f1f1f4] px-[5px] py-[1px] text-[11px] leading-[15px] font-medium text-[#777]">AI 번역</span>
          </h2>
          {paragraphs(s.korean).map((p, i) => (
            <p key={i} className="text-[17px] leading-[29px] break-keep text-[#333]">
              {p}
            </p>
          ))}
        </section>
      )}

      <section aria-label="원문" className={`flex flex-col gap-[12px] ${s.korean ? "mt-[30px] rounded-[16px] bg-[#f7f7f9] px-[18px] py-[18px]" : "mt-[26px]"}`}>
        {s.korean && <h2 className="text-[13px] leading-[18px] font-bold text-[#777]">원문 그대로</h2>}
        {paragraphs(s.original).map((p, i) => (
          <p key={i} className={`break-words ${s.korean ? "text-[15px] leading-[25px] text-[#555]" : "text-[17px] leading-[29px] break-keep text-[#333]"}`}>
            {p}
          </p>
        ))}
      </section>

      {s.url && (
        <a
          href={s.url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-[28px] flex h-[52px] items-center justify-center rounded-[14px] border border-solid border-[#d9d2f3] text-[15px] font-medium text-[#6a42de] active:opacity-70"
        >
          실제 게시물 열기 &gt;
        </a>
      )}
      <p className="mt-[14px] text-center text-[12px] leading-[17px] text-[#aaa]">원문은 고치지 않고 그대로 옮겼어요.</p>
    </article>
  );
}
