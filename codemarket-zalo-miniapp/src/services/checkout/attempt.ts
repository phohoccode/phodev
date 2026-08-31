import type { Cart } from "@/services/cart";

const KEY = "codemarket:miniapp:checkout-attempt";
export interface CheckoutAttempt { key: string; fingerprint: string; orderId?: string; paymentId?: string; }
let memoryAttempt: CheckoutAttempt | null = null;
const fingerprint = (cart: Cart): string => JSON.stringify({ cartId: cart.id, items: cart.items.map((item) => ({ id: item.id, productId: item.productId, lineTotal: item.lineTotal, coupon: item.coupon?.id ?? null })) });
function read(): CheckoutAttempt | null { try { const value: unknown = JSON.parse(globalThis.sessionStorage.getItem(KEY) ?? "null"); if (!value || typeof value !== "object") return memoryAttempt; const item = value as Partial<CheckoutAttempt>; return typeof item.key === "string" && typeof item.fingerprint === "string" ? { key: item.key, fingerprint: item.fingerprint, ...(typeof item.orderId === "string" ? { orderId: item.orderId } : {}), ...(typeof item.paymentId === "string" ? { paymentId: item.paymentId } : {}) } : memoryAttempt; } catch { return memoryAttempt; } }
function save(attempt: CheckoutAttempt): CheckoutAttempt { memoryAttempt = attempt; try { globalThis.sessionStorage.setItem(KEY, JSON.stringify(attempt)); } catch { /* Zalo/runtime storage may be unavailable. */ } return attempt; }
export function getAttempt(cart: Cart): CheckoutAttempt { const current = read(); const nextFingerprint = fingerprint(cart); if (current?.fingerprint === nextFingerprint) return current; return save({ key: globalThis.crypto.randomUUID(), fingerprint: nextFingerprint }); }
export function updateAttempt(attempt: CheckoutAttempt, values: Pick<CheckoutAttempt, "orderId" | "paymentId">): CheckoutAttempt { return save({ ...attempt, ...values }); }
export function clearAttempt(): void { memoryAttempt = null; try { globalThis.sessionStorage.removeItem(KEY); } catch { /* optional storage */ } }
export function rotateAttempt(cart: Cart): CheckoutAttempt { clearAttempt(); return getAttempt(cart); }
