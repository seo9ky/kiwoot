import Link from "next/link";

// 없는 주소일 때 보여 줘요(Next 기본 영어 화면 대신). 맨 위 틀(layout) 안에서 그려요.
export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-1 flex-col items-center justify-center bg-[#f4f1ff] px-[32px] pb-[calc(env(safe-area-inset-bottom)+48px)] pt-[env(safe-area-inset-top)] text-center tracking-[-0.02em]">
      <h1 className="text-[22px] font-bold leading-[1.3] text-[#222]">
        찾는 화면이 없어요
      </h1>
      <p className="mt-[10px] text-[16px] leading-[1.5] text-[#666]">
        주소가 바뀌었거나 없는 화면이에요.
      </p>
      <div className="mt-[28px] flex w-full max-w-[300px] flex-col gap-[10px]">
        <Link
          href="/community"
          className="flex h-[50px] items-center justify-center rounded-[14px] bg-[#001e5a] text-[16px] font-bold leading-[21px] text-white"
        >
          커뮤니티로 가기
        </Link>
        <Link
          href="/nests"
          className="flex h-[50px] items-center justify-center rounded-[14px] bg-white text-[16px] font-medium leading-[21px] text-[#555]"
        >
          둥지 목록 보기
        </Link>
      </div>
    </main>
  );
}
