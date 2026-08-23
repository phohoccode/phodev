import type { Cart } from "@/types/order";

const CHECKOUT_ATTEMPT_STORAGE_KEY = "codemarket:checkout-attempt";
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9_-]{16,80}$/;

export interface CheckoutAttempt {
  idempotencyKey: string;
  cartFingerprint: string;
  orderId?: string;
  paymentId?: string;
}

export function fingerprintCart(cart: Cart) {
  return JSON.stringify({
    cartId: cart.id,
    userId: cart.userId,
    items: [...cart.items]
      .sort((left, right) => left.id.localeCompare(right.id))
      .map((item) => ({
        id: item.id,
        productId: item.productId,
        originalPrice: item.originalPrice,
        lineTotal: item.lineTotal,
        couponId: item.coupon?.id ?? null,
        couponCode: item.coupon?.code ?? null,
      })),
  });
}

function readCheckoutAttempt(): CheckoutAttempt | null {
  try {
    const stored = window.sessionStorage.getItem(CHECKOUT_ATTEMPT_STORAGE_KEY);
    if (!stored) return null;
    const parsed = JSON.parse(stored) as Partial<CheckoutAttempt>;
    if (
      typeof parsed.cartFingerprint !== "string" ||
      typeof parsed.idempotencyKey !== "string" ||
      !IDEMPOTENCY_KEY_PATTERN.test(parsed.idempotencyKey)
    ) {
      return null;
    }
    return {
      cartFingerprint: parsed.cartFingerprint,
      idempotencyKey: parsed.idempotencyKey,
      ...(typeof parsed.orderId === "string"
        ? { orderId: parsed.orderId }
        : {}),
      ...(typeof parsed.paymentId === "string"
        ? { paymentId: parsed.paymentId }
        : {}),
    };
  } catch {
    return null;
  }
}

function persistCheckoutAttempt(attempt: CheckoutAttempt) {
  try {
    window.sessionStorage.setItem(
      CHECKOUT_ATTEMPT_STORAGE_KEY,
      JSON.stringify(attempt),
    );
  } catch {
    // The caller's in-memory ref still keeps retries stable for this page lifecycle.
  }
  return attempt;
}

export function getOrCreateCheckoutAttempt(cart: Cart): CheckoutAttempt {
  const cartFingerprint = fingerprintCart(cart);
  const stored = readCheckoutAttempt();
  if (stored?.cartFingerprint === cartFingerprint) return stored;

  return persistCheckoutAttempt({
    cartFingerprint,
    idempotencyKey: window.crypto.randomUUID(),
  });
}

export function updateCheckoutAttempt(
  attempt: CheckoutAttempt,
  values: Pick<CheckoutAttempt, "orderId" | "paymentId">,
) {
  return persistCheckoutAttempt({ ...attempt, ...values });
}

export function clearCheckoutAttempt(orderId?: string) {
  try {
    if (orderId) {
      const stored = readCheckoutAttempt();
      if (!stored || stored.orderId !== orderId) return false;
    }
    window.sessionStorage.removeItem(CHECKOUT_ATTEMPT_STORAGE_KEY);
    return true;
  } catch {
    // Checkout completion/cancellation must not depend on sessionStorage.
    return false;
  }
}

export function rotateCheckoutAttempt(cart: Cart) {
  clearCheckoutAttempt();
  return getOrCreateCheckoutAttempt(cart);
}
