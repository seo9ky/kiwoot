import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { isOperator, operatorConfigured } from "@/lib/operator";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { hoursAgoIso, isOpen, remainingText } from "@/lib/clock";
import { CATEGORY_TEXT } from "@/lib/keeper/rules";
import {
  categoriesFromHits,
  summarizeJudgements,
  type JudgedRow,
} from "@/lib/keeper/reasons";
import {
  LoginForm,
  LogoutButton,
  ActionButton,
  HeldVoteButton,
} from "./controls";

// 운영자 화면(피그마에 없음): 둥지 열기·닫기, 채팅창 얼리기, 검토 목록, 이의제기, 신고된 채팅, 이상 투표.
// 이용자 화면에서는 이 주소로 가는 길을 두지 않아요. 원문은 이 화면에만 보여요.
export const metadata = {
  title: "운영자 · 키웃키웃",
  robots: { index: false },
};

export default function OperatorPage() {
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 py-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">운영자</h1>
          <p className="text-xs text-zinc-500">시연 진행용 화면이에요.</p>
        </div>
        <Link href="/" className="text-sm text-zinc-500">
          둥지 목록 →
        </Link>
      </header>
      <Suspense
        fallback={<p className="text-sm text-zinc-400">불러오는 중…</p>}
      >
        <OperatorBody />
      </Suspense>
    </main>
  );
}

type StatementRow = {
  statement_id: number;
  source: string;
  source_ref: string;
  title: string | null;
  published_at: string;
  role: string;
  nest_id: number | null;
  opened_at: string | null;
  closes_at: string | null;
  closed_at: string | null;
  sectors: number;
  signals: number;
  messages: number;
};

type ReviewRow = {
  id: number;
  nest_id: number;
  nickname: string;
  body: string;
  shown_body: string | null;
  state: string;
  rule_hits: string[];
  judge_ms: number | null;
  review_state: string;
  created_at: string;
};

type AppealRow = {
  id: number;
  nest_id: number;
  nickname: string;
  kind: "mute" | "stop";
  minutes: number | null;
  ends_at: string;
  reason: string;
  messages: { body: string | null; points: number; reason: string }[];
};

type ReportedRow = {
  id: number;
  nest_id: number;
  nickname: string;
  body: string;
  state: string;
  reports: number;
  first_at: string;
  last_at: string;
};

type HeldRow = {
  nest_id: number;
  stock_id: string;
  stock_name: string;
  direction: "up" | "down";
  held: number;
  reasons: string[];
  first_at: string;
  last_at: string;
};

const REASON_TEXT: Record<string, string> = {
  burst_3x: "평소의 3배 넘게 몰림",
  same_time_10s: "10초 안에 같은 쪽 5표 이상",
  new_account_2m: "만든 지 2분 안 된 계정",
};

const STATE_TEXT: Record<string, string> = {
  partly_masked: "일부 가림",
  hidden: "가린 채팅",
  blocked: "전송 차단",
};

async function OperatorBody() {
  // 요청마다 확인해요(빌드 때 한 번 정해져 굳지 않게).
  await connection();
  if (!operatorConfigured()) {
    return (
      <p className="rounded-xl bg-zinc-100 px-4 py-3 text-sm text-zinc-600">
        운영자 암호가 설정되지 않았어요. Vercel 환경 변수 OPERATOR_PASSCODE를
        넣어 주세요.
      </p>
    );
  }
  if (!(await isOperator())) return <LoginForm />;

  const admin = getSupabaseAdmin();
  if (!admin) {
    return (
      <p className="rounded-xl bg-zinc-100 px-4 py-3 text-sm text-zinc-600">
        서버 설정 전이에요.
      </p>
    );
  }
  // 판정 현황: 최근 24시간 채팅의 상태·걸린 규칙·판정 시간만 읽어요(원문은 읽지 않아요).
  const since = hoursAgoIso(24);
  const [stmts, reviews, held, reported, appeals, judged] = await Promise.all([
    admin.rpc("operator_statements", { p_limit: 50 }),
    admin.rpc("operator_review_list", { p_only_open: true, p_limit: 50 }),
    admin.rpc("operator_held_votes"),
    admin.rpc("operator_reported_chat", { p_limit: 50 }),
    admin.rpc("operator_appeals"),
    admin
      .from("chat_messages")
      .select("state, rule_hits, judge_ms")
      .gte("created_at", since)
      .order("id", { ascending: false })
      .limit(5000),
  ]);
  const summary = judged.error
    ? null
    : summarizeJudgements((judged.data ?? []) as JudgedRow[]);
  const statements = (stmts.data ?? []) as StatementRow[];
  const reviewRows = (reviews.data ?? []) as ReviewRow[];
  const heldRows = (held.data ?? []) as HeldRow[];
  const reportedRows = (reported.data ?? []) as ReportedRow[];
  const appealRows = (appeals.data ?? []) as AppealRow[];

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">발언과 둥지</h2>
        {stmts.error && (
          <p className="text-sm text-zinc-500">
            발언 목록을 불러오지 못했어요.
          </p>
        )}
        {statements.length === 0 && !stmts.error && (
          <p className="text-sm text-zinc-400">발언이 아직 없어요.</p>
        )}
        <ul className="flex flex-col gap-2">
          {statements.map((s) => {
            const open =
              s.nest_id !== null &&
              s.closes_at !== null &&
              isOpen(s.closes_at, s.closed_at);
            const left =
              open && s.closes_at ? remainingText(s.closes_at) : null;
            return (
              <li
                key={s.statement_id}
                className="flex flex-col gap-2 rounded-2xl border border-zinc-200 px-4 py-3"
              >
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium">
                    {s.title ?? "제목 없는 발언"}
                  </span>
                  <span className="text-[11px] text-zinc-400">
                    발언 {s.statement_id} · {s.source}/{s.source_ref} ·{" "}
                    {s.role === "replay" ? "다시 흘려 보낼 발언" : "기준 발언"}
                  </span>
                </div>
                {s.nest_id === null ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-zinc-500">둥지 없음</span>
                    <ActionButton
                      action="open"
                      id={s.statement_id}
                      label="둥지 열기"
                    />
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    <span className="text-xs text-zinc-500">
                      <Link href={`/nest/${s.nest_id}`} className="underline">
                        둥지 {s.nest_id}번
                      </Link>{" "}
                      · {open ? `열림 (닫히기까지 ${left ?? "곧"})` : "닫힘"} ·
                      섹터 {s.sectors} · 종목 {s.signals} · 채팅 {s.messages}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {open ? (
                        <>
                          <ActionButton
                            action="freeze"
                            id={s.nest_id}
                            label="채팅창 얼리기"
                          />
                          <ActionButton
                            action="close"
                            id={s.nest_id}
                            label="둥지 닫기"
                            confirm="지금 닫을까요?"
                          />
                        </>
                      ) : (
                        <ActionButton
                          action="reopen"
                          id={s.nest_id}
                          label="다시 열기(24시간)"
                          confirm="지금부터 24시간 다시 열까요? 채팅·투표 기록은 그대로예요."
                        />
                      )}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <p className="text-[11px] text-zinc-400">
          섹터와 종목 건수는 둥지 리포트가 채워요. 열리는 시간 24시간은
          가안이에요(기획: 영업일 기준).
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">둥지 지킴이 판정 현황</h2>
        <p className="text-[11px] text-zinc-400">
          최근 24시간 모든 둥지의 채팅이에요(최근 5,000건까지). 한 글이 여러
          구분에 걸리면 구분마다 세요.
        </p>
        {!summary ? (
          <p className="text-sm text-zinc-500">
            판정 현황을 불러오지 못했어요.
          </p>
        ) : (
          <div className="flex flex-col gap-2 rounded-2xl border border-zinc-200 px-4 py-3 text-sm">
            <p>
              채팅 {summary.total}건 · 그대로 {summary.states.shown} · 일부 가림{" "}
              {summary.states.partly_masked} · 가린 채팅 {summary.states.hidden}{" "}
              · 전송 차단 {summary.states.blocked}
            </p>
            {summary.categories.length === 0 ? (
              <p className="text-xs text-zinc-400">걸린 글이 없어요.</p>
            ) : (
              <table className="text-xs">
                <thead className="text-zinc-400">
                  <tr>
                    <th className="py-0.5 text-left font-normal">구분</th>
                    <th className="py-0.5 text-right font-normal">규칙</th>
                    <th className="py-0.5 text-right font-normal">분류 모델</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.categories.map((c) => (
                    <tr key={c.category}>
                      <td className="py-0.5">{CATEGORY_TEXT[c.category]}</td>
                      <td className="py-0.5 text-right">{c.rule}</td>
                      <td className="py-0.5 text-right">{c.model}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="text-xs text-zinc-500">
              모델 판정이 온 글 {summary.judged}건
              {summary.p50 !== null &&
                ` · 판정 시간 가운데값 ${summary.p50}ms · 느린 쪽(95%) ${summary.p95}ms`}{" "}
              · 0.3초보다 늦음 {summary.late}건
            </p>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">검토 목록</h2>
        <p className="text-[11px] text-zinc-400">
          둥지 지킴이가 가린 글이에요. 원문은 이 화면에만 보여요. 되돌리면 글이
          다시 보이고 그 글의 벌점이 지워져요.
        </p>
        {reviews.error && (
          <p className="text-sm text-zinc-500">
            검토 목록을 불러오지 못했어요.
          </p>
        )}
        {reviewRows.length === 0 && !reviews.error && (
          <p className="text-sm text-zinc-400">검토할 글이 없어요.</p>
        )}
        <ul className="flex flex-col gap-2">
          {reviewRows.map((r) => (
            <li
              key={r.id}
              className="flex flex-col gap-1.5 rounded-2xl border border-zinc-200 px-4 py-3"
            >
              <span className="text-[11px] text-zinc-400">
                둥지 {r.nest_id} · {r.nickname} ·{" "}
                {STATE_TEXT[r.state] ?? r.state} ·{" "}
                {categoriesFromHits(r.rule_hits)
                  .map(
                    (c) =>
                      `${CATEGORY_TEXT[c.category]}${c.source === "model" ? "(모델)" : ""}`,
                  )
                  .join(", ") || "규칙 없음"}
                {r.judge_ms !== null && ` · 판정 ${r.judge_ms}ms`}
              </span>
              <p className="text-sm break-words">{r.body}</p>
              <div className="flex gap-2">
                <ActionButton
                  action="confirm"
                  id={r.id}
                  label="판정이 맞아요"
                />
                <ActionButton
                  action="overturn"
                  id={r.id}
                  label="되돌리기"
                  confirm="글을 다시 보이게 하고 벌점을 지울까요?"
                />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">이의제기</h2>
        <p className="text-[11px] text-zinc-400">
          채팅 금지·채팅 정지를 받은 이용자가 보낸 이의제기예요. 조치를 풀면
          지금 끝나고, 그 둥지에서 받은 벌점도 지워져요(가안).
        </p>
        {appeals.error && (
          <p className="text-sm text-zinc-500">
            이의제기 목록을 불러오지 못했어요.
          </p>
        )}
        {appealRows.length === 0 && !appeals.error && (
          <p className="text-sm text-zinc-400">이의제기가 없어요.</p>
        )}
        <ul className="flex flex-col gap-2">
          {appealRows.map((a) => (
            <li
              key={a.id}
              className="flex flex-col gap-1.5 rounded-2xl border border-zinc-200 px-4 py-3"
            >
              <span className="text-[11px] text-zinc-400">
                둥지 {a.nest_id} · {a.nickname} ·{" "}
                {a.kind === "stop"
                  ? "채팅 정지"
                  : `채팅 금지 ${a.minutes ?? ""}분`}{" "}
                · {a.reason}
              </span>
              <ul className="flex flex-col gap-1">
                {a.messages.map((m, i) => (
                  <li key={i} className="text-sm break-words">
                    <span className="mr-1.5 text-[11px] text-zinc-400">
                      {m.reason} {m.points}점
                    </span>
                    {m.body ?? "(글 없음)"}
                  </li>
                ))}
              </ul>
              <div className="flex gap-2">
                <ActionButton
                  action="appealAccept"
                  id={a.id}
                  label="조치 풀기"
                  confirm="조치를 지금 풀고 그 둥지의 벌점을 지울까요?"
                />
                <ActionButton
                  action="appealReject"
                  id={a.id}
                  label="그대로 두기"
                />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">신고된 채팅</h2>
        <p className="text-[11px] text-zinc-400">
          이용자가 신고한 글이에요. 신고 건수가 많은 순이에요. 가리면 모두의
          화면에서 가린 채팅으로 바뀌어요(벌점은 주지 않아요. 가안).
        </p>
        {reported.error && (
          <p className="text-sm text-zinc-500">
            신고 목록을 불러오지 못했어요.
          </p>
        )}
        {reportedRows.length === 0 && !reported.error && (
          <p className="text-sm text-zinc-400">신고된 채팅이 없어요.</p>
        )}
        <ul className="flex flex-col gap-2">
          {reportedRows.map((r) => (
            <li
              key={r.id}
              className="flex flex-col gap-1.5 rounded-2xl border border-zinc-200 px-4 py-3"
            >
              <span className="text-[11px] text-zinc-400">
                둥지 {r.nest_id} · {r.nickname} · 신고 {r.reports}건 ·{" "}
                {STATE_TEXT[r.state] ?? "보이는 글"}
              </span>
              <p className="text-sm break-words">{r.body}</p>
              <div className="flex gap-2">
                <ActionButton
                  action="reportHide"
                  id={r.id}
                  label="가리기"
                  confirm="이 글을 가린 채팅으로 바꿀까요?"
                />
                <ActionButton action="reportKeep" id={r.id} label="문제없음" />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">이상 투표 확인 중</h2>
        <p className="text-[11px] text-zinc-400">
          조건 3개(몰림·동시·새 계정) 가운데 2개 이상에 걸린 표예요. 확인하기
          전에는 투표 결과에 세지 않아요. 조건은 가안이에요.
        </p>
        {held.error && (
          <p className="text-sm text-zinc-500">
            이상 투표 목록을 불러오지 못했어요.
          </p>
        )}
        {heldRows.length === 0 && !held.error && (
          <p className="text-sm text-zinc-400">확인할 표가 없어요.</p>
        )}
        <ul className="flex flex-col gap-2">
          {heldRows.map((h) => (
            <li
              key={`${h.nest_id}-${h.stock_id}-${h.direction}`}
              className="flex flex-col gap-1.5 rounded-2xl border border-zinc-200 px-4 py-3"
            >
              <span className="text-sm font-medium">
                둥지 {h.nest_id} · {h.stock_name} ·{" "}
                {h.direction === "up" ? "오른다" : "내린다"} {h.held}표
              </span>
              <span className="text-[11px] text-zinc-400">
                {h.reasons.map((r) => REASON_TEXT[r] ?? r).join(", ")}
              </span>
              <div className="flex gap-2">
                <HeldVoteButton
                  nestId={h.nest_id}
                  stockId={h.stock_id}
                  direction={h.direction}
                  decision="cleared"
                  label="정상으로 넣기"
                />
                <HeldVoteButton
                  nestId={h.nest_id}
                  stockId={h.stock_id}
                  direction={h.direction}
                  decision="excluded"
                  label="빼기"
                />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <LogoutButton />
    </div>
  );
}
