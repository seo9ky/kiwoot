import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isOperator, operatorConfigured } from "@/lib/operator";
import { getSupabase } from "@/lib/supabase";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import {
  hoursAgoIso,
  isOpen,
  koreanTime,
  remainingText,
  serviceNow,
} from "@/lib/clock";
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
import { readCrowdSettings, type CrowdSettings } from "@/lib/crowd/run";
import { SANCTION_NAME, type SanctionKind } from "@/lib/chat-text";
import { KimusaeLoading } from "@/components/KimusaeLoading";

// 운영자 화면(피그마에 없음): 둥지 열기·닫기, 채팅창 얼리기, 검토 목록, 이의제기, 신고된 채팅, 이상 투표.
// 이용자 화면에서 가는 길은 01 설정 창의 '관리자' 한 곳뿐이에요(12/8 석이 요청, 암호는 여기서). 원문은 이 화면에만 보여요.
export const metadata = {
  title: "운영자 · 키웃키웃",
  robots: { index: false },
};

// 폭주 장면(40초)이 운영자 서버 함수 뒤에서 돌아요. 함수 한도를 넉넉히.
export const maxDuration = 60;

// 목록은 처음에 50개, '더 보기'를 누르면 200개까지(DB 함수가 200개에서 끊어요).
const FIRST = 50;
const MOST = 200;

export default function OperatorPage({ searchParams }: PageProps<"/operator">) {
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pt-[calc(env(safe-area-inset-top)+24px)] pb-[calc(env(safe-area-inset-bottom)+24px)]">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">운영자</h1>
          <p className="text-xs text-zinc-500">시연 진행용 화면이에요.</p>
        </div>
        <Link href="/nests" className="text-sm text-zinc-500">
          둥지 목록 →
        </Link>
      </header>
      <Suspense
        fallback={<KimusaeLoading scene="plain" size={110} full={false} />}
      >
        <OperatorBody searchParams={searchParams} />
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
  classified?: boolean; // DB 변경 20번(operator_statement_list) 뒤에만 와요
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
  kind: SanctionKind;
  minutes: number | null;
  ends_at: string;
  reason: string;
  appeal_text?: string | null; // DB 변경 20번(operator_appeal_list) 뒤에만 와요
  messages: { body: string | null; points: number; reason: string }[];
};

// 임시 이용 정지 검토(DB 변경 42번 operator_suspensions)
type SuspensionRow = {
  id: number;
  nest_id: number;
  nickname: string;
  starts_at: string;
  reason: string;
  appeal_state: string;
  appeal_text: string | null;
  violations: number;
  messages: { body: string | null; reason: string; hits: string[] | null; created_at: string }[];
};

// 둥지 지킴이 설정값(DB 변경 42번 keeper_settings)
type KeeperSettings = {
  window_days?: number;
  mute_minutes?: number;
  week_days?: number;
  suspend_at?: number;
  redline_rules?: string[];
  election?: boolean;
  slow_seconds?: number;
  slow_minutes?: number;
  freeze_minutes?: number[];
  refreeze_minutes?: number;
  speed_times?: number;
  hidden_ratio?: number;
  report_users_5m?: number;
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

type FreezeRow = { nest_id: number; ends_at: string };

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

type RpcError = { code?: string } | null;

// DB 함수가 없을 때(DB 변경 적용 전) PostgREST가 돌려주는 코드
function missingFunction(error: RpcError): boolean {
  return error?.code === "PGRST202" || error?.code === "42883";
}

// 새 함수(DB 변경 20번)를 먼저 부르고, 아직 없으면 옛 함수로 읽어요.
async function rpcWithFallback(
  admin: SupabaseClient,
  next: [string, Record<string, unknown>],
  old: [string, Record<string, unknown>],
) {
  const first = await admin.rpc(next[0], next[1]);
  if (!missingFunction(first.error)) return first;
  return admin.rpc(old[0], old[1]);
}

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

function MoreLink({ count, limit }: { count: number; limit: number }) {
  if (count < limit) return null;
  if (limit >= MOST) {
    return (
      <p className="text-[11px] text-zinc-400">
        최근 {MOST}개까지만 보여요.
      </p>
    );
  }
  return (
    <Link
      href={`/operator?n=${MOST}`}
      className="self-start text-xs text-zinc-500 underline"
    >
      최근 {limit}개까지 보여요 · {MOST}개까지 더 보기
    </Link>
  );
}

async function OperatorBody({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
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
  const { n } = await searchParams;
  const limit = n === String(MOST) ? MOST : FIRST;
  // 지금 얼려 있는 둥지는 공개 읽기로 봐요(nest_freezes는 누구나 읽기, 비밀 키에는 권한이 없어요).
  const pub = getSupabase();
  const nowIso = serviceNow().toISOString();
  // 판정 현황: 최근 24시간 채팅의 상태·걸린 규칙·판정 시간만 읽어요(원문은 읽지 않아요).
  const since = hoursAgoIso(24);
  const [stmts, reviews, held, reported, appeals, judged, freezes] =
    await Promise.all([
      rpcWithFallback(
        admin,
        ["operator_statement_list", { p_limit: limit, p_offset: 0 }],
        ["operator_statements", { p_limit: limit }],
      ),
      admin.rpc("operator_review_list", { p_only_open: true, p_limit: limit }),
      admin.rpc("operator_held_votes"),
      admin.rpc("operator_reported_chat", { p_limit: limit }),
      rpcWithFallback(
        admin,
        ["operator_appeal_list", {}],
        ["operator_appeals", {}],
      ),
      // 가상 이용자의 채팅은 빼고 세요(DB 변경 36번 operator_judged_chats). 함수가 없으면 예전처럼 표를 바로 읽어요.
      admin
        .rpc("operator_judged_chats", { p_since: since, p_limit: 5000 })
        .then((res) =>
          res.error?.code === "PGRST202" || res.error?.code === "42883"
            ? admin
                .from("chat_messages")
                .select("state, rule_hits, judge_ms")
                .gte("created_at", since)
                .order("id", { ascending: false })
                .limit(5000)
            : res,
        ),
      pub
        ? pub
            .from("nest_freezes")
            .select("nest_id, ends_at")
            .gt("ends_at", nowIso)
        : Promise.resolve({ data: [] as FreezeRow[], error: null }),
    ]);
  const crowd = await readCrowdSettings(admin);
  // 둥지 지킴이 설정 · 임시 이용 정지 검토(DB 변경 42번 전이면 함수가 없어 빈 칸이에요)
  const [keeperRes, suspensionsRes] = await Promise.all([
    admin.rpc("keeper_settings"),
    admin.rpc("operator_suspensions"),
  ]);
  const keeper = keeperRes.error ? null : ((keeperRes.data ?? {}) as KeeperSettings);
  const suspensionRows = suspensionsRes.error
    ? []
    : ((suspensionsRes.data ?? []) as SuspensionRow[]);
  const summary = judged.error
    ? null
    : summarizeJudgements((judged.data ?? []) as JudgedRow[]);
  const statements = (stmts.data ?? []) as StatementRow[];
  const reviewRows = (reviews.data ?? []) as ReviewRow[];
  const heldRows = (held.data ?? []) as HeldRow[];
  const reportedRows = (reported.data ?? []) as ReportedRow[];
  const appealRows = (appeals.data ?? []) as AppealRow[];

  // 둥지마다 지금 얼린 끝 시각(여러 번 얼렸으면 가장 늦은 것)
  const frozenUntil = new Map<number, string>();
  for (const f of (freezes.data ?? []) as FreezeRow[]) {
    const before = frozenUntil.get(f.nest_id);
    if (!before || before < f.ends_at) frozenUntil.set(f.nest_id, f.ends_at);
  }

  // 이상 투표는 둥지마다 묶어요(한 둥지의 확인 중 표를 한 번에 정할 수 있게).
  const heldByNest = new Map<number, HeldRow[]>();
  for (const h of heldRows) {
    heldByNest.set(h.nest_id, [...(heldByNest.get(h.nest_id) ?? []), h]);
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">발언과 둥지</h2>
        <p className="text-[11px] text-zinc-400">
          둥지가 있는 발언 → 분류된 발언 → 분류 전 발언 순서예요. 섹터 분류 전
          발언은 둥지를 열 수 없어요.
        </p>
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
            const frozen =
              s.nest_id !== null ? frozenUntil.get(s.nest_id) : undefined;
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
                    {s.classified === false && " · 분류 전"}
                  </span>
                </div>
                {s.nest_id === null ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-zinc-500">
                      {s.classified === false
                        ? "둥지 없음 · 섹터 분류 전이라 열 수 없어요"
                        : "둥지 없음"}
                    </span>
                    {s.classified !== false && (
                      <ActionButton
                        action="open"
                        id={s.statement_id}
                        label="둥지 열기"
                      />
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    <span className="text-xs text-zinc-500">
                      <Link href={`/nest/${s.nest_id}`} className="underline">
                        둥지 {s.nest_id}번
                      </Link>{" "}
                      · {open ? `열림 (닫히기까지 ${left ?? "곧"})` : "닫힘"} ·
                      섹터 {s.sectors} · 종목 {s.signals} · 채팅 {s.messages}
                      {open && frozen && (
                        <>
                          {" "}
                          ·{" "}
                          <b className="font-semibold text-zinc-700">
                            얼림 중 ({koreanTime(frozen)}까지)
                          </b>
                        </>
                      )}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {open ? (
                        <>
                          <ActionButton
                            action="slow"
                            id={s.nest_id}
                            label="슬로우 모드"
                          />
                          <ActionButton
                            action="freeze"
                            id={s.nest_id}
                            label={frozen ? "한 번 더 얼리기" : "채팅창 얼리기"}
                            confirm={
                              frozen
                                ? `이미 ${koreanTime(frozen)}까지 얼려 있어요. 한 번 더 얼릴까요? 한 시간 안에 두 번째부터는 2분이에요.`
                                : undefined
                            }
                          />
                          <ActionButton
                            action="burst"
                            id={s.nest_id}
                            label="폭주 장면"
                            confirm="40초 동안 가상 이용자 12~15명이 이 둥지에 채팅 25~30줄을 몰아 보내요. 같은 글과 둥지 지킴이에 걸리는 글이 섞여 가린 채팅 · 채팅 금지 · 채팅창 얼리기가 일어날 수 있어요. 시작할까요?"
                          />
                          <ActionButton
                            action="close"
                            id={s.nest_id}
                            label="둥지 닫기"
                            confirm="지금 닫을까요? 이 둥지의 얼림과 채팅 정지도 함께 끝나요."
                          />
                        </>
                      ) : (
                        <ActionButton
                          action="reopen"
                          id={s.nest_id}
                          label="다시 열기(24시간)"
                          confirm="지금부터 24시간 다시 열까요? 연 시각도 지금으로 바뀌어요. 채팅·투표 기록은 그대로예요."
                        />
                      )}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <MoreLink count={statements.length} limit={limit} />
        <p className="text-[11px] text-zinc-400">
          섹터와 종목 건수는 둥지 리포트가 채워요. 채팅 수는 전송 차단 글을 뺀
          수예요(DB 변경 20번 뒤). 둥지는 24시간 열려요(기획: 영업일 기준).
        </p>
      </section>

      <CrowdPanel settings={crowd?.settings ?? null} />

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">둥지 지킴이 판정 현황</h2>
        <p className="text-[11px] text-zinc-400">
          최근 24시간 모든 둥지의 채팅이에요(최근 5,000건까지, 가상 이용자의 채팅은 빼요). 한 글이 여러
          구분에 걸리면 구분마다 세요.
        </p>
        {!summary ? (
          <p className="text-sm text-zinc-500">
            판정 현황을 불러오지 못했어요.
            {judged.error?.code === "42501" &&
              " 서버에 읽을 권한이 없어요(DB 변경 20번을 적용하면 보여요)."}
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
          둥지 지킴이가 가린 글이에요. 원문은 이 화면에만 보여요. 되돌리면 이
          원문이 모두에게 그대로 보이고 그 글의 벌점이 지워져요.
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
                  confirm={`되돌리면 이 글이 모두에게 그대로 보여요.\n\n「${clip(r.body, 200)}」\n\n개인정보나 욕설이 있으면 되돌리지 마세요. 이 글의 벌점도 지워요. 되돌릴까요?`}
                />
              </div>
            </li>
          ))}
        </ul>
        <MoreLink count={reviewRows.length} limit={limit} />
      </section>

      <KeeperPanel settings={keeper} />

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">임시 이용 정지 검토</h2>
        <p className="text-[11px] text-zinc-400">
          90일 안에 다섯 번 넘게 어겼거나 레드라인(폭력 위협 · 주민등록번호 ·
          불법 광고 · 사칭 · 원금 · 수익 보장)에 걸려 이용을 멈춘 사람이에요.
          영구 이용 정지로 바꾸거나 풀어 줘요(노션 4절).
        </p>
        {suspensionsRes.error && (
          <p className="text-sm text-zinc-500">
            목록을 불러오지 못했어요(DB 변경 42번 뒤에 보여요).
          </p>
        )}
        {suspensionRows.length === 0 && !suspensionsRes.error && (
          <p className="text-sm text-zinc-400">검토할 임시 이용 정지가 없어요.</p>
        )}
        <ul className="flex flex-col gap-2">
          {suspensionRows.map((r) => (
            <li
              key={r.id}
              className="flex flex-col gap-1.5 rounded-2xl border border-zinc-200 px-4 py-3"
            >
              <span className="text-[11px] text-zinc-400">
                둥지 {r.nest_id} · {r.nickname} · {koreanTime(r.starts_at)} ·{" "}
                {r.reason} · 90일 위반 {r.violations}회
              </span>
              {r.appeal_state === "requested" && (
                <p className="text-sm break-words">
                  <span className="mr-1.5 text-[11px] text-zinc-400">
                    이의제기 사유
                  </span>
                  {r.appeal_text ?? "사유 없이 보냄"}
                </p>
              )}
              <ul className="flex flex-col gap-1">
                {r.messages.map((m, i) => (
                  <li key={i} className="text-sm break-words">
                    <span className="mr-1.5 text-[11px] text-zinc-400">
                      {m.reason}
                      {m.hits?.length ? ` · ${m.hits.join(", ")}` : ""}
                    </span>
                    {m.body ?? "(글 없음)"}
                  </li>
                ))}
              </ul>
              <div className="flex gap-2">
                <ActionButton
                  action="suspendBan"
                  id={r.id}
                  label="영구 이용 정지"
                  confirm={`${r.nickname}님을 영구 이용 정지할까요?`}
                />
                <ActionButton action="suspendRelease" id={r.id} label="풀어 주기" />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">이의제기</h2>
        <p className="text-[11px] text-zinc-400">
          조치를 받은 이용자가 보낸 이의제기예요. 조치를 풀면 지금 끝나고,
          그 조치를 부른 위반 기록도 지워져 위반 횟수를 다시 세요.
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
                {a.kind === "mute"
                  ? `채팅 금지 ${a.minutes ?? ""}분`
                  : SANCTION_NAME[a.kind] ?? a.kind}{" "}
                · {a.reason}
              </span>
              {a.appeal_text !== undefined && (
                <p className="text-sm break-words">
                  <span className="mr-1.5 text-[11px] text-zinc-400">
                    이의제기 사유
                  </span>
                  {a.appeal_text ?? "사유 없이 보냄"}
                </p>
              )}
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
                  confirm="조치를 지금 풀고 그 위반 기록을 지울까요?"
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
          화면에서 가린 채팅으로 바뀌어요(벌점은 주지 않아요).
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
        <MoreLink count={reportedRows.length} limit={limit} />
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">이상 투표 확인 중</h2>
        <p className="text-[11px] text-zinc-400">
          조건 3개(몰림·동시·새 계정) 가운데 2개 이상에 걸린 표예요. 확인하기
          전에는 투표 결과에 세지 않아요. 시연에서 관객 표가
          한꺼번에 묶이면 둥지 단위로 한 번에 정해요.
        </p>
        {held.error && (
          <p className="text-sm text-zinc-500">
            이상 투표 목록을 불러오지 못했어요.
          </p>
        )}
        {heldRows.length === 0 && !held.error && (
          <p className="text-sm text-zinc-400">확인할 표가 없어요.</p>
        )}
        <ul className="flex flex-col gap-3">
          {[...heldByNest.entries()].map(([nestId, rows]) => {
            const total = rows.reduce((sum, h) => sum + h.held, 0);
            return (
              <li
                key={nestId}
                className="flex flex-col gap-2 rounded-2xl border border-zinc-300 px-4 py-3"
              >
                <div className="flex flex-col gap-2">
                  <span className="text-sm font-semibold">
                    둥지 {nestId} · 확인 중 {total}표
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <ActionButton
                      action="heldNestClear"
                      id={nestId}
                      label="이 둥지 표 모두 정상으로"
                      confirm={`둥지 ${nestId}번의 확인 중 표 ${total}개를 모두 정상으로 넣을까요?`}
                    />
                    <ActionButton
                      action="heldNestExclude"
                      id={nestId}
                      label="이 둥지 표 모두 빼기"
                      confirm={`둥지 ${nestId}번의 확인 중 표 ${total}개를 모두 뺄까요?`}
                    />
                  </div>
                </div>
                <ul className="flex flex-col gap-2">
                  {rows.map((h) => (
                    <li
                      key={`${h.nest_id}-${h.stock_id}-${h.direction}`}
                      className="flex flex-col gap-1.5 border-t border-zinc-100 pt-2"
                    >
                      <span className="text-sm font-medium">
                        {h.stock_name} ·{" "}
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
              </li>
            );
          })}
        </ul>
      </section>

      <LogoutButton />
    </div>
  );
}

// 둥지 지킴이 설정값(노션 '둥지지킴이 (관리감독) 기획 및 기술' 3 · 4 · 5절, DB 변경 42번).
// 선거 기간만 여기서 켜고 꺼요. 나머지 값은 다시 배포하지 않고 DB의 set_keeper_settings()로 바꿔요.
function KeeperPanel({ settings }: { settings: KeeperSettings | null }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-semibold">둥지 지킴이 설정</h2>
      {!settings ? (
        <p className="text-sm text-zinc-500">
          설정을 읽지 못했어요(DB 변경 42번 뒤에 보여요).
        </p>
      ) : (
        <div className="flex flex-col gap-2 rounded-2xl border border-zinc-200 px-4 py-3 text-sm">
          <p>
            선거 기간 {settings.election ? "켜짐" : "꺼짐"}
            <span className="ml-1.5 text-[11px] text-zinc-400">
              켜면 공인을 향한 욕설 낱말이 든 글도 가려요
            </span>
          </p>
          <p className="text-xs text-zinc-500">
            {settings.window_days ?? 90}일 안의 위반 횟수 · 2회 그 둥지{" "}
            {settings.mute_minutes ?? 10}분 채팅 금지 · 3회 그 둥지 채팅 정지 ·{" "}
            {(settings.suspend_at ?? 5) - 1}회 모든 둥지 {settings.week_days ?? 7}일
            채팅 금지 · {settings.suspend_at ?? 5}회부터 임시 이용 정지(검토)
          </p>
          <p className="text-xs text-zinc-500">
            레드라인 규칙: {(settings.redline_rules ?? []).join(", ") || "없음"}
          </p>
          <p className="text-xs text-zinc-500">
            과열(셋 중 둘): 글 속도 {settings.speed_times ?? 3}배 · 가린 채팅{" "}
            {Math.round((settings.hidden_ratio ?? 0.15) * 100)}% · 5분 안 신고{" "}
            {settings.report_users_5m ?? 5}명 → 슬로우 모드{" "}
            {settings.slow_seconds ?? 4}초({settings.slow_minutes ?? 5}분) → 얼리기{" "}
            {(settings.freeze_minutes ?? [1, 2]).join("분 → ")}분(
            {settings.refreeze_minutes ?? 60}분 안)
          </p>
          <div className="flex flex-wrap gap-2">
            {settings.election ? (
              <ActionButton action="electionOff" id={0} label="선거 기간 끄기" />
            ) : (
              <ActionButton
                action="electionOn"
                id={0}
                label="선거 기간 켜기"
                confirm="선거 기간을 켤까요? 공인을 향한 욕설 낱말이 든 글도 가려요."
              />
            )}
          </div>
        </div>
      )}
    </section>
  );
}

// 가상 이용자 활동 엔진(시연 커뮤니티 채우기 기획서 3 · 4절). 켜면 Vercel 예약 실행이 1분마다 열린 둥지에 활동을 넣어요.
// 가상 이용자의 활동은 화면에 '시연용' 표시 없이 보이고, 발표에서 가상 이용자가 만든 것이라고 밝혀요(루트 CLAUDE.md 3절 8번).
function CrowdPanel({ settings }: { settings: CrowdSettings | null }) {
  const last = settings?.last;
  const burst = settings?.burst;
  const stopped = last
    ? Object.entries(last.stopped)
        .map(([code, n]) => `${code} ${n}`)
        .join(", ")
    : "";
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-semibold">가상 이용자 활동</h2>
      <p className="text-[11px] text-zinc-400">
        켜면 1분마다 열린 둥지마다 가상 이용자가 채팅 · 투표 · 모이 · 하트 ·
        스크랩을 남겨요. 세기는 빈도에 곱하는 수예요(1이 기본). 폭주 장면은
        둥지 목록의 열린 둥지에서 시작해요.
      </p>
      {!settings ? (
        <p className="text-sm text-zinc-500">
          설정을 읽지 못했어요(DB 변경 36번 뒤에 보여요).
        </p>
      ) : (
        <div className="flex flex-col gap-2 rounded-2xl border border-zinc-200 px-4 py-3 text-sm">
          <p>
            {settings.on ? `켜짐 · 세기 ${settings.scale}` : "꺼짐"}
          </p>
          {last && (
            <p className="text-xs text-zinc-500">
              마지막 바퀴 {koreanTime(last.at)} · 둥지 {last.nests}개 · 채팅{" "}
              {last.chats}(가린 채팅 {last.hidden}) · 투표 {last.votes} · 모이{" "}
              {last.feeds} · 하트 {last.likes} · 스크랩 {last.scraps} · 종목방{" "}
              {last.rooms}
              {stopped && ` · 막힌 채팅 ${stopped}`}
              {last.errors > 0 && ` · 오류 ${last.errors}`}
            </p>
          )}
          {burst && (
            <p className="text-xs text-zinc-500">
              마지막 폭주 장면 {koreanTime(burst.at)} · 둥지 {burst.nestId}번 ·
              보낸 채팅 {burst.sent}/{burst.planned} · 가린 채팅 {burst.hidden} ·
              채팅 금지 · 정지 {burst.sanctions}
              {burst.frozen && " · 채팅창이 얼어 멈춤"}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {settings.on ? (
              <ActionButton action="crowdOff" id={0} label="끄기" />
            ) : (
              <ActionButton
                action="crowdOn"
                id={Math.round(settings.scale * 100)}
                label="켜기"
              />
            )}
            {[50, 100, 200].map((pct) => (
              <ActionButton
                key={pct}
                action="crowdOn"
                id={pct}
                label={`세기 ${pct / 100}로 켜기`}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
