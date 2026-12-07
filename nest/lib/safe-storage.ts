// 브라우저 저장소(localStorage · sessionStorage)를 막아 둔 환경(사생활 보호 모드, 앱 안 웹뷰 설정 등)에서도
// 화면이 멈추지 않게 감싸요. 실패하면 읽기는 null, 쓰기는 false예요.

type Area = "local" | "session";

function area(kind: Area): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return kind === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

export function storageGet(key: string, kind: Area = "local"): string | null {
  try {
    return area(kind)?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export function storageSet(
  key: string,
  value: string,
  kind: Area = "local",
): boolean {
  try {
    const s = area(kind);
    if (!s) return false;
    s.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function storageRemove(key: string, kind: Area = "local"): void {
  try {
    area(kind)?.removeItem(key);
  } catch {
    // 지우지 못해도 화면은 그대로 둬요.
  }
}
