import { openWebview } from "zmp-sdk";
import { env } from "@/config/env";
import { isZaloRuntime } from "@/services/zalo/runtime";

const PAYOS_CHECKOUT_HOST = "pay.payos.vn";

export async function openPayosCheckout(url: string): Promise<void> {
  const parsed = new URL(url);
  const isLocal = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  const isTrustedPayosHost = parsed.hostname === PAYOS_CHECKOUT_HOST;
  const isUnsafeProductionUrl = env.miniAppEnv === "production" &&
    (parsed.protocol !== "https:" || isLocal || parsed.hostname === "0.0.0.0");
  if (
    !isTrustedPayosHost ||
    (parsed.protocol !== "https:" && !(isLocal && parsed.protocol === "http:")) ||
    isUnsafeProductionUrl ||
    parsed.username ||
    parsed.password
  ) {
    throw new Error("Liên kết thanh toán không hợp lệ.");
  }
  if (isZaloRuntime()) { await openWebview({ url, config: { style: "normal", leftButton: "back" } }); return; }
  const opened = globalThis.open(url, "_blank", "noopener,noreferrer");
  if (!opened) throw new Error("Không thể mở liên kết thanh toán. Vui lòng cho phép cửa sổ mới.");
}
