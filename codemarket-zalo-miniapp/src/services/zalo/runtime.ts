import { getSystemInfo } from "zmp-sdk";
import type { AppProps } from "zmp-ui/app";

export function isZaloRuntime(): boolean {
  const userAgent = globalThis.navigator?.userAgent ?? "";
  return /zalo/i.test(userAgent) || "ZaloJavaScriptInterface" in globalThis;
}

export function getZaloTheme(): AppProps["theme"] {
  try {
    const theme = getSystemInfo().zaloTheme;
    return theme === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}
