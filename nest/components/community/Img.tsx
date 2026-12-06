import type { ImgHTMLAttributes } from "react";

// 피그마에서 받은 아이콘·그림(public/figma/)을 크기 그대로 넣어요.
// 작은 SVG라 next/image의 최적화를 거치지 않아요.
export function Img({ alt = "", ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img alt={alt} {...props} />;
}
