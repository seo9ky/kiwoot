// 가상 이용자 계정 만들기(시연 커뮤니티 채우기 기획서 3절, 12/9 석이가 정함).
//
// 돌리기(nest 폴더에서, 관리자 컴퓨터):
//   npm run crowd:users -- --dry-run    보기만 해요(계정을 만들지 않아요)
//   npm run crowd:users -- --count 1    앞에서부터 1명만
//   npm run crowd:users                 300명 모두
//
// 하는 일
//   1. 저장소 맨 위 .env의 NEXT_PUBLIC_SUPABASE_URL · SUPABASE_SECRET_KEY를 node가 읽어요(npm 명령의 --env-file-if-exists).
//      값은 화면에 찍지 않아요.
//   2. 가상 계정 kiwoot-crowd-001~300@example.com을 관리자 API로 만들어요(app_metadata에 crowd: true).
//      example.com은 문서용으로 비워 둔 주소라 메일이 가지 않아요.
//      비밀번호를 주지 않아 Supabase가 아무도 모르는 무작위 값을 넣어 두니 아무도 로그인할 수 없어요.
//   3. DB crowd_join()으로 닉네임 · 얼굴 · 가입 시각을 넣고 crowd_users 표에 올려요(DB 변경 36번).
//      닉네임은 lib/crowd/accounts.ts의 후보 차례예요. 이미 누가 쓰는 이름이면 여분 후보로 넘어가요.
//   다시 돌려도 돼요: 있는 계정은 그대로 쓰고, 프로필이 있으면 닉네임은 그대로 둬요. 처음 실패에서 멈춰요.
//
// 실제 이용자의 계정 · 프로필은 건드리지 않아요(루트 CLAUDE.md 3절 4번 '가상 이용자 데이터').
// 화면에는 가상이라는 표시를 두지 않아요. 가상 이용자는 DB의 crowd_users 표로 가려내요.
import { createClient } from "@supabase/supabase-js";
import {
  CROWD_COUNT,
  CROWD_EMAIL_PATTERN,
  crowdAvatar,
  crowdEmail,
  crowdNicknameCandidates,
} from "../lib/crowd/accounts.ts";

const PER_PAGE = 200;

function stop(message) {
  console.error(`멈췄어요: ${message}`);
  process.exit(1);
}

function parseArgs(argv) {
  const opts = { dryRun: false, count: CROWD_COUNT };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") opts.dryRun = true;
    else if (arg === "--count") {
      const n = Number(argv[++i]);
      if (!Number.isInteger(n) || n < 1 || n > CROWD_COUNT)
        stop(`--count는 1~${CROWD_COUNT} 사이의 정수예요`);
      opts.count = n;
    } else stop(`모르는 옵션이에요: ${arg}`);
  }
  return opts;
}

function connect() {
  // 저장소의 .env에는 주소 끝에 /rest/v1/이 붙어 있을 수 있어요. 앞부분만 써요.
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "")
    .trim()
    .replace(/\/rest\/v1\/?$/, "")
    .replace(/\/+$/, "");
  const key = (process.env.SUPABASE_SECRET_KEY ?? "").trim();
  const missing = [
    url ? null : "NEXT_PUBLIC_SUPABASE_URL",
    key ? null : "SUPABASE_SECRET_KEY",
  ].filter(Boolean);
  if (missing.length > 0)
    stop(`저장소 맨 위 .env에 ${missing.join(" · ")} 값이 없어요`);
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// 가상 계정 주소 모양인 계정만 골라요. 다른 계정은 읽기만 하고 아무것도 찍지 않아요.
async function crowdAccounts(supabase) {
  const byEmail = new Map();
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({
      page,
      perPage: PER_PAGE,
    });
    if (error) stop(`계정 목록을 읽지 못했어요(${error.message})`);
    for (const user of data.users) {
      const email = (user.email ?? "").toLowerCase();
      if (CROWD_EMAIL_PATTERN.test(email)) byEmail.set(email, user);
    }
    if (data.users.length < PER_PAGE) break;
  }
  return byEmail;
}

async function crowdUserCount(supabase) {
  const { count, error } = await supabase
    .from("crowd_users")
    .select("user_id", { count: "exact", head: true });
  if (error) stop(`crowd_users 표를 읽지 못했어요(${error.message}). DB 변경 36번이 적용됐는지 봐요`);
  return count ?? 0;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const supabase = connect();
  const names = crowdNicknameCandidates();
  const existing = await crowdAccounts(supabase);
  const before = await crowdUserCount(supabase);

  const targets = Array.from({ length: opts.count }, (_, i) => i + 1);
  const missing = targets.filter((n) => !existing.has(crowdEmail(n)));
  console.log(
    `대상 ${opts.count}명 · 이미 있는 가상 계정 ${opts.count - missing.length}개 · 새로 만들 계정 ${missing.length}개 · 지금 crowd_users ${before}명`,
  );

  if (opts.dryRun) {
    console.log(`닉네임 앞 5개: ${names.slice(0, 5).join(", ")} (후보 ${names.length}개, 여분 ${names.length - CROWD_COUNT}개)`);
    console.log("보기만 했어요. 계정은 만들지 않았어요.");
    return;
  }

  const tally = { accountsMade: 0, profilesMade: 0, profilesKept: 0, takenSkipped: 0 };
  let spare = CROWD_COUNT; // 여분 후보는 300번째 뒤부터 써요
  for (const n of targets) {
    const email = crowdEmail(n);
    let user = existing.get(email);
    if (user && user.app_metadata?.crowd !== true)
      stop(`${email} 계정에 가상 표시(crowd)가 없어요. 손대지 않고 멈춰요`);
    if (!user) {
      const { data, error } = await supabase.auth.admin.createUser({
        email,
        email_confirm: true,
        app_metadata: { crowd: true },
      });
      if (error) stop(`${email} 계정을 만들지 못했어요(${error.message})`);
      user = data.user;
      tally.accountsMade++;
    }

    let nickname = names[n - 1];
    for (;;) {
      const { data, error } = await supabase.rpc("crowd_join", {
        p_user_id: user.id,
        p_nickname: nickname,
        p_avatar: crowdAvatar(n),
      });
      if (error) stop(`${email}: crowd_join을 부르지 못했어요(${error.message})`);
      if (data?.ok) {
        if (data.created) tally.profilesMade++;
        else tally.profilesKept++;
        break;
      }
      if (data?.code !== "nickname_taken")
        stop(`${email}: crowd_join이 '${data?.code ?? "알 수 없는 답"}'을 돌려줬어요`);
      if (spare >= names.length)
        stop("여분 닉네임 후보가 떨어졌어요. lib/crowd/accounts.ts에 낱말을 더해요");
      tally.takenSkipped++;
      nickname = names[spare++];
    }
    if (n % 25 === 0 || n === opts.count) console.log(`${n}/${opts.count}`);
  }

  const after = await crowdUserCount(supabase);
  console.log(
    `끝났어요. 새 계정 ${tally.accountsMade}개 · 새 프로필 ${tally.profilesMade}개 · 이미 있던 프로필 ${tally.profilesKept}개 · 겹쳐서 여분으로 넘어간 닉네임 ${tally.takenSkipped}개 · crowd_users ${before}명 → ${after}명`,
  );
}

main().catch((err) => stop(err instanceof Error ? err.message : String(err)));
