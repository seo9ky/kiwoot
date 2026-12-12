/* eslint-disable @next/next/no-img-element */
// 커뮤니티 가입 ②-1 동의 내용(피그마 '가입 4-1 · 이용약관', '가입 4-2 · 개인(신용)정보 수집·이용 동의').
// 준법 검토 전: 피그마에서 새로 쓴 글이고 실제 약관 · 동의서가 아니에요. 원문을 받으면 바꿔 넣어요.
// 화면에는 '가안' · '준법 검토 전'을 쓰지 않아요(12/7 석이가 정함). 화면 문구 검사에 걸리는 낱말(scripts/check_wording.py)은 피그마 글에서 바꿔 적었어요.

const TERMS: { title: string; body: string[] }[] = [
  {
    title: "제1조 (목적)",
    body: [
      "이 약관은 회사가 제공하는 커뮤니티 서비스를 이용할 때 회사와 회원 사이의 권리, 의무, 책임과 그 밖에 필요한 사항을 정하는 것을 목적으로 한다.",
    ],
  },
  {
    title: "제2조 (용어의 뜻)",
    body: [
      '1. "커뮤니티 서비스"란 회원이 글, 채팅, 투표 등으로 서로 의견을 나눌 수 있도록 회사가 앱에서 제공하는 서비스를 말한다.',
      '2. "회원"이란 이 약관에 동의하고 프로필을 등록한 고객을 말한다.',
      '3. "프로필"이란 커뮤니티에서 회원을 나타내는 닉네임과 그림을 말한다.',
      '4. "둥지"란 정부 발언 등 공개된 소식을 주제로 정해진 시간 동안 열리는 대화 공간을 말한다.',
      '5. "게시물"이란 회사 또는 회원이 커뮤니티에 올린 글, 채팅, 투표, 그림 등 모든 내용을 말한다.',
    ],
  },
  {
    title: "제3조 (약관의 효력과 변경)",
    body: [
      "1. 이 약관은 회원이 동의한 때부터 효력이 생긴다.",
      "2. 회사는 관련 법령을 어기지 않는 범위에서 약관을 바꿀 수 있고, 바꿀 때에는 적용일과 바뀐 내용을 미리 알린다.",
      "3. 회원은 바뀐 약관에 동의하지 않으면 서비스 이용을 그만두고 프로필을 삭제할 수 있다.",
    ],
  },
  {
    title: "제4조 (프로필)",
    body: [
      "1. 프로필은 종목 채팅방, 둥지 등 커뮤니티 서비스 전체에서 같이 쓴다.",
      "2. 닉네임은 회원이 직접 정하며, 다른 사람이나 회사를 사칭하거나 불쾌감을 주는 닉네임과 그림은 쓸 수 없다.",
      "3. 닉네임을 바꾼 뒤에는 회사가 정한 기간 동안 다시 바꿀 수 없다.",
    ],
  },
  {
    title: "제5조 (서비스의 내용)",
    body: [
      "1. 회사는 종목 채팅방, 둥지, 게시물 작성과 반응(좋아요), 투표, 프로필 등의 기능을 제공한다.",
      "2. 둥지는 정해진 시간이 지나면 닫히며, 닫힌 뒤에는 읽기만 할 수 있다.",
      "3. 회사는 운영상 또는 기술상 필요하면 서비스의 전부 또는 일부를 바꾸거나 멈출 수 있고, 이 경우 미리 알린다.",
    ],
  },
  {
    title: "제6조 (투자 판단과 책임)",
    body: [
      "1. 커뮤니티의 게시물, AI가 만든 요약, 과거 사례 건수는 참고용이며 투자 권유가 아니다.",
      "2. 투자 판단과 그 결과에 대한 책임은 회원 본인에게 있다.",
      "3. 회사는 회원이 올린 게시물의 정확성이나 신뢰도를 보증하지 않는다.",
    ],
  },
  {
    title: "제7조 (회원의 의무)",
    body: [
      "회원은 다음 행위를 해서는 안 된다.",
      "1. 거짓 사실이나 확인되지 않은 소문을 퍼뜨려 시세에 영향을 주려는 행위",
      "2. 특정 종목의 매수나 매도를 부추기거나 대가를 받고 종목 매매를 권하는 행위",
      "3. 다른 사람의 개인정보나 계좌 정보를 드러내는 행위",
      "4. 욕설, 비방, 차별, 혐오 표현 등으로 다른 회원에게 불쾌감을 주는 행위",
      "5. 광고, 도배, 외부 채널로의 유도 등 서비스 운영을 방해하는 행위",
      "6. 그 밖에 관련 법령이나 이 약관을 어기는 행위",
    ],
  },
  {
    title: "제8조 (게시물의 관리)",
    body: [
      "1. 게시물에 대한 권리와 책임은 그것을 올린 회원에게 있다.",
      "2. 회사는 제7조를 어긴 게시물을 미리 알리지 않고 가리거나 지울 수 있다.",
      "3. 회사는 서비스 운영, 개선, 안내에 필요한 범위에서 게시물을 이용할 수 있다.",
    ],
  },
  {
    title: "제9조 (이용 제한)",
    body: [
      "회사는 회원이 이 약관을 어기면 채팅창 얼리기, 채팅 금지, 채팅 정지의 순서로 서비스 이용을 제한할 수 있고, 그 사유와 기간을 회원에게 알린다.",
    ],
  },
  {
    title: "제10조 (이용 종료)",
    body: [
      "회원은 언제든지 프로필을 삭제해 서비스 이용을 끝낼 수 있다. 이 경우 프로필 정보는 관련 법령에 따라 보관해야 하는 것을 빼고 지체 없이 삭제한다.",
    ],
  },
  {
    title: "제11조 (책임의 한계)",
    body: [
      "회사는 천재지변, 통신 장애 등 회사가 통제할 수 없는 사유로 서비스를 제공하지 못한 경우 책임을 지지 않는다. 다만 회사의 고의 또는 과실이 있는 경우에는 그렇지 않다.",
    ],
  },
  {
    title: "제12조 (분쟁의 해결)",
    body: [
      "이 약관에서 정하지 않은 사항은 관련 법령과 회사의 다른 약관에 따르며, 서비스 이용과 관련한 분쟁은 관련 법령이 정한 절차에 따라 해결한다.",
    ],
  },
  {
    title: "부칙",
    body: ["이 약관은 2026년 12월 11일부터 시행한다."],
  },
];

// 동의서 두 화면 왼쪽 위의 키움증권 컬러 로고(12/10 석이 요청, 처음에는 흑백 company-logo.png).
// 그림은 석이가 준 실제 앱 동의서 캡처에서 잘라 낸 것이에요(public/figma/02/company-logo-color.png, 준법 검토 필요).
function CompanyLogo() {
  return (
    <img
      src="/figma/02/company-logo-color.png"
      alt="키움증권"
      width={230}
      height={80}
      className="-ml-[6px] mt-[12px] h-[34px] w-auto"
    />
  );
}

export function TermsDoc() {
  return (
    <div className="px-[24px] pb-[24px]">
      <CompanyLogo />
      <h2 className="mt-[16px] text-center text-[20px] font-bold leading-[1.4] text-[#222]">
        커뮤니티 서비스 이용약관
      </h2>
      <p className="mt-[8px] text-right text-[13px] leading-[1.4] text-[#666]">
        제정 2026.12.11
      </p>
      {TERMS.map((t) => (
        <section key={t.title} className="mt-[22px]">
          <h3 className="text-[15px] font-bold leading-[1.4] text-[#222]">{t.title}</h3>
          <div className="mt-[8px] flex flex-col gap-[2px] text-[15px] leading-[1.5] text-[#333]">
            {t.body.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

type Row = { head: string; body: string[]; strong?: boolean };

function Table({ rows }: { rows: Row[] }) {
  return (
    <dl className="mt-[12px] border-t border-[#dde0ea] text-[13px] leading-[1.5]">
      {rows.map((r) => (
        <div key={r.head} className="flex border-b border-[#dde0ea]">
          <dt className="w-[104px] shrink-0 bg-[#eef0f6] px-[10px] py-[10px] text-[#555]">
            {r.head}
          </dt>
          <dd
            className={`min-w-0 flex-1 px-[12px] py-[10px] ${r.strong ? "font-bold text-[#222]" : "text-[#333]"}`}
          >
            {r.body.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function SectionTitle({ n, children }: { n: number; children: string }) {
  return (
    <h3 className="mt-[28px] flex items-center gap-[8px] text-[17px] font-bold leading-[1.4] text-[#001e5a]">
      <span className="flex size-[22px] items-center justify-center rounded-full bg-[#001e5a] text-[12px] text-white">
        {n}
      </span>
      {children}
    </h3>
  );
}

const KEEP_PERIOD = [
  "동의한 날부터 서비스를 해지하거나 동의를 철회할 때까지",
  "※ 관련 법령에서 따로 정한 경우에는 그 기간을 따라요.",
];
const REFUSE = [
  "동의하지 않을 수 있어요. 다만 필수 항목이라서 동의하지 않으면 커뮤니티 서비스를 이용할 수 없어요.",
];

// 동의한 날(서울 날짜). 화면을 연 날을 적어요.
function todayText(): string {
  const d = new Date(Date.now() + 9 * 3600_000);
  return `${d.getUTCFullYear()}년 ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;
}

export function PrivacyDoc() {
  return (
    <div className="px-[24px] pb-[24px]">
      <CompanyLogo />
      <h2 className="mt-[20px] text-center text-[20px] font-bold leading-[1.4] text-[#222]">
        개인(신용)정보 수집·이용·제공
        <br />
        필수 동의서
      </h2>
      <p className="mt-[6px] text-center text-[15px] leading-[1.4] text-[#666]">
        [커뮤니티 서비스용]
      </p>
      <p className="mt-[16px] text-[13px] leading-[1.5] text-[#666]">
        커뮤니티 서비스를 이용하려면 관련 법령에 따라 아래 내용에 본인의 동의가 필요해요.
      </p>

      <SectionTitle n={1}>수집·이용에 관한 사항</SectionTitle>
      <Table
        rows={[
          {
            head: "수집·이용 목적",
            body: [
              "· 커뮤니티 서비스 제공(프로필, 종목 채팅방, 둥지)",
              "· 이용 통계 분석과 서비스 품질 개선",
            ],
          },
          { head: "보유·이용 기간", body: KEEP_PERIOD, strong: true },
          { head: "거부할 권리와 불이익", body: REFUSE },
        ]}
      />
      <h4 className="mt-[20px] text-[15px] font-bold text-[#222]">수집·이용 항목</h4>
      <Table
        rows={[
          {
            head: "일반 개인정보",
            body: [
              "닉네임, 프로필 그림, 고객 식별 정보, 기기 정보, 서비스를 이용하면서 생기는 정보(게시물, 채팅, 투표, 좋아요 내역)",
            ],
          },
          {
            head: "신용거래정보",
            body: ["대표 계좌의 거래 내역(보유 종목, 수익률, 매수·매도 현황 등)"],
          },
        ]}
      />
      <p className="mt-[16px] text-[15px] font-bold leading-[1.4] text-[#222]">
        위 개인(신용)정보의 수집·이용에 동의하시겠습니까?
      </p>

      <SectionTitle n={2}>제공에 관한 사항</SectionTitle>
      <Table
        rows={[
          { head: "제공받는 자", body: ["커뮤니티 서비스 이용자"] },
          {
            head: "제공받는 자의 이용 목적",
            body: ["커뮤니티 이용자 사이의 프로필과 투자 정보 공개"],
          },
          { head: "보유·이용 기간", body: KEEP_PERIOD, strong: true },
          { head: "거부할 권리와 불이익", body: REFUSE },
        ]}
      />
      <h4 className="mt-[20px] text-[15px] font-bold text-[#222]">제공 항목</h4>
      <Table
        rows={[
          { head: "일반 개인정보", body: ["닉네임, 프로필 그림"] },
          {
            head: "신용거래정보",
            body: ["거래 내역(보유 종목, 수익률, 매수·매도 현황 등)"],
          },
        ]}
      />
      <p className="mt-[16px] text-[15px] font-bold leading-[1.4] text-[#222]">
        위 개인(신용)정보의 제공에 동의하시겠습니까?
      </p>
      <div className="mt-[10px] flex flex-col gap-[2px] text-[13px] leading-[1.5] text-[#666]">
        <p>※ 신용거래정보는 프로필의 투자 정보 공개, 거래 내역 인증 같은 기능에 써요.</p>
        <p>※ 투자 정보를 공개할지는 커뮤니티 설정에서 언제든지 바꿀 수 있어요.</p>
      </div>

      {/* 아래 맺음말(12/7 석이 요청으로 Claude가 씀, 준법 검토 전): 기존 동의서의 끝맺음 모양. */}
      <div className="mt-[28px] rounded-[12px] bg-[#f6f7fa] px-[16px] py-[16px] text-[13px] leading-[1.6] text-[#444]">
        <p>
          본인은 위 내용을 충분히 읽고 이해했으며, 키움증권이 커뮤니티 서비스를 제공하기 위해
          위와 같이 개인(신용)정보를 수집·이용하고 제공하는 것에 동의합니다.
        </p>
        <p className="mt-[8px]">
          동의를 철회하려면 [커뮤니티 설정 &gt; 프로필 삭제]를 누르거나 고객센터로 알려 주세요. 철회한 뒤에는 커뮤니티 서비스를 이용할 수 없어요.
        </p>
      </div>
      <p className="mt-[20px] text-center text-[15px] leading-[1.4] text-[#222]">{todayText()}</p>
      <p className="mt-[8px] text-center text-[15px] font-bold leading-[1.4] text-[#222]">
        키움증권 주식회사 귀중
      </p>
    </div>
  );
}
