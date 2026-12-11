import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FollowButton } from "@/components/FollowButton";
import { OfficialBadge } from "@/components/NestPost";
import { DbNotice } from "@/components/Notice";
import { NestHeader } from "@/components/NestRoom";
import { Pager } from "@/components/Pager";
import { ScrollLock } from "@/components/ScrollLock";
import { isOpen, serviceNow } from "@/lib/clock";
import { listNests, type NestCard } from "@/lib/nests";
import { postTime } from "@/lib/room";

export const metadata: Metadata = { title: "키무새 · 키웃키웃" };

// 키무새 프로필(12/8 동동 요청, 피그마에 없는 화면 · 모양과 글은 가안).
// 05 · 07 게시물 작성자 줄의 키무새 그림 · 이름을 누르면 와요.
// - 소개 글은 정해 둔 문장 하나예요(키무새의 말은 정해 둔 문장 틀로만).
// - 숫자는 DB의 둥지를 센 값만 써요(게시물 = 둥지 수, 열린 둥지 수). 팔로워 수는 DB에 없어서 넣지 않아요.
// - 팔로우는 게시물의 버튼과 같은 것이에요(이 브라우저에만 남아요, components/FollowButton.tsx).
// - 게시물 줄을 누르면 그 둥지(05 · 07)로 가요.
// - 화면은 스크롤되지 않는 고정 화면이고, 게시물은 화면에 들어가는 만큼씩 쪽으로 나눠 아래 쪽 번호나 좌우로 밀어 넘겨요(12/11 석이 요청, components/Pager.tsx).
const INTRO = "정부 발언을 정리하고 둥지 채팅을 관리하는 AI 봇이에요.";

const COUNTRY_NAME = { KR: "한국", US: "미국" } as const;

export default function KimusaePage() {
  return (
    <main className="flex h-dvh flex-col overflow-hidden bg-[#f4f1ff] pt-[calc(env(safe-area-inset-top)+8px)] pb-[calc(env(safe-area-inset-bottom)+16px)]">
      {/* 고정 화면(12/11 석이 요청): 페이지는 움직이지 않고, 게시물은 아래 쪽 번호 · 좌우 밀기로 넘겨요. */}
      <ScrollLock />
      <NestHeader />
      <div className="flex min-h-0 flex-1 flex-col gap-[8px] px-[19px] pt-[12px] tracking-[-0.02em] max-[400px]:px-[12px]">
        <Suspense fallback={<ProfileCard posts={null} open={null} />}>
          <Body />
        </Suspense>
      </div>
    </main>
  );
}

async function Body() {
  const res = await listNests();
  if (!res.ok)
    return (
      <>
        <ProfileCard posts={null} open={null} />
        <DbNotice reason={res.reason} />
      </>
    );
  // listNests가 요청마다 새로 읽은 뒤라 '지금'을 써도 돼요.
  const now = serviceNow();
  const nests = res.data.map((n) => ({
    nest: n,
    open: isOpen(n.closesAt, n.closedAt, now),
  }));
  return (
    <>
      <ProfileCard
        posts={nests.length}
        open={nests.filter((n) => n.open).length}
      />
      <section
        aria-labelledby="kimusae-posts"
        className="flex min-h-0 flex-1 flex-col rounded-[26px] bg-white px-[25px] pt-[20px] pb-[8px] max-[400px]:px-[16px]"
      >
        <h2
          id="kimusae-posts"
          className="shrink-0 text-[18px] leading-[25px] font-bold text-[#222]"
        >
          키무새 게시물
        </h2>
        {nests.length === 0 ? (
          <p className="py-[20px] text-[15px] leading-[22px] text-[#999]">
            아직 올라온 게시물이 없어요.
          </p>
        ) : (
          <Pager
            label="키무새 게시물"
            listClassName="flex flex-col"
            items={nests.map(({ nest, open }) => (
              <PostRow key={nest.id} nest={nest} open={open} />
            ))}
          />
        )}
      </section>
    </>
  );
}

// 숫자를 아직 모르거나 못 읽었으면(null) 숫자 줄을 빼요.
function ProfileCard({
  posts,
  open,
}: {
  posts: number | null;
  open: number | null;
}) {
  return (
    <section className="flex shrink-0 flex-col gap-[14px] rounded-[26px] bg-white px-[25px] py-[22px] max-[400px]:px-[16px]">
      <div className="flex items-center gap-[14px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/figma/06/kimusae.svg"
          alt=""
          className="size-[60px] shrink-0 rounded-full"
        />
        <div className="flex min-w-0 flex-1 items-center gap-[6px]">
          <h1 className="truncate text-[20px] leading-[28px] font-bold text-[#222]">
            키무새
          </h1>
          <OfficialBadge />
        </div>
        <FollowButton />
      </div>
      <p className="text-[15px] leading-[22px] break-keep text-[#444]">
        {INTRO}
      </p>
      {posts !== null && open !== null && (
        <dl className="flex gap-[20px]">
          <Stat label="게시물" value={posts} />
          <Stat label="열린 둥지" value={open} />
        </dl>
      )}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center gap-[6px]">
      <dt className="text-[14px] leading-[17px] text-[#888]">{label}</dt>
      <dd className="text-[16px] leading-[20px] font-bold text-[#222]">
        {value.toLocaleString("ko-KR")}
      </dd>
    </div>
  );
}

function PostRow({ nest, open }: { nest: NestCard; open: boolean }) {
  const title = nest.country
    ? `${COUNTRY_NAME[nest.country]}, ${nest.title}`
    : nest.title;
  return (
    <li className="border-t border-solid border-[#f0f0f3] first:border-t-0">
      <Link
        href={`/nest/${nest.id}`}
        className="flex items-center gap-[10px] py-[14px] active:opacity-70"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-[4px]">
          <span className="flex items-center gap-[6px] text-[13px] leading-[18px]">
            <span
              className={`shrink-0 rounded-[6px] px-[6px] py-px font-medium ${
                open
                  ? "bg-[#f0ebfc] text-[#6a42de]"
                  : "bg-[#f4f4f6] text-[#888]"
              }`}
            >
              {open ? "열린 둥지" : "닫힌 둥지"}
            </span>
            <span className="text-[#999]">{postTime(nest.openedAt)}</span>
          </span>
          <span className="line-clamp-2 text-[16px] leading-[23px] font-bold break-keep text-[#222]">
            {title}
          </span>
          {nest.sectorNames.length > 0 && (
            <span className="truncate text-[13px] leading-[18px] text-[#888]">
              {nest.sectorNames.join(" · ")}
            </span>
          )}
        </span>
        <svg
          aria-hidden
          viewBox="0 0 16 16"
          className="size-[16px] shrink-0"
          fill="none"
          stroke="#bbb"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m6 3.5 4.5 4.5L6 12.5" />
        </svg>
      </Link>
    </li>
  );
}
