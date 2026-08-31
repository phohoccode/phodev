import { cartApi } from "./api";
import type { Cart } from "./types";

let cachedCart: Cart | null = null;
let refreshRequest: Promise<Cart> | null = null;
let cacheRevision = 0;
const listeners = new Set<() => void>();

function notify(): void { listeners.forEach((listener) => listener()); }

export function getCachedCart(): Cart | null { return cachedCart; }
export function subscribeCart(listener: () => void): () => void { listeners.add(listener); return () => listeners.delete(listener); }
export function setCachedCart(cart: Cart | null): void {
  cacheRevision += 1;
  cachedCart = cart;
  notify();
}
export function clearCartCache(): void {
  cacheRevision += 1;
  cachedCart = null;
  refreshRequest = null;
  notify();
}
export function refreshCart(): Promise<Cart> {
  if (refreshRequest) return refreshRequest;

  const revisionAtStart = cacheRevision;
  let nextRequest: Promise<Cart>;
  nextRequest = cartApi.getCart().then((cart) => {
    // A mutation may finish while this GET is in flight. Keep its authoritative result.
    const currentCart = cacheRevision === revisionAtStart
      ? (cachedCart = cart)
      : (cachedCart ?? cart);
    if (cacheRevision === revisionAtStart) notify();
    if (refreshRequest === nextRequest) refreshRequest = null;
    return currentCart;
  }, (error: unknown) => {
    if (refreshRequest === nextRequest) refreshRequest = null;
    throw error;
  });
  refreshRequest = nextRequest;
  return nextRequest;
}
export function getCartCount(cart: Cart | null = cachedCart): number { return cart?.items.length ?? 0; }
