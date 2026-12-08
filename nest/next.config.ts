import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 01 설정 창의 '배포' 줄(비밀값 아님). Vercel이 빌드 때 주는 값이고, 내 컴퓨터에서는 비어요.
  env: {
    KIWOOT_DEPLOY_ENV: process.env.VERCEL_ENV ?? "local",
    KIWOOT_COMMIT: process.env.VERCEL_GIT_COMMIT_SHA ?? "",
    KIWOOT_BUILT_AT: new Date().toISOString(),
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
