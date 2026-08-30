import { cartApi } from "./api";
import type { Cart } from "./types";

let cachedCart: Cart | null = null;
let request: Promise<Cart> | null = null;
const listeners = new Set<() => void>();

function notify(): void { listeners.forEach((listener) => listener()); }

export function getCachedCart(): Cart | null { return cachedCart; }
export function subscribeCart(listener: () => void): () => void { listeners.add(listener); return () => listeners.delete(listener); }
export function setCachedCart(cart: Cart | null): void { cachedCart = cart; notify(); }
export function clearCartCache(): void { cachedCart = null; request = null; notify(); }
export function refreshCart(): Promise<Cart> {
  if (!request) request = cartApi.getCart().then((cart) => { cachedCart = cart; notify(); request = null; return cart; }, (error: unknown) => { request = null; throw error; });
  return request;
}
export function getCartCount(cart: Cart | null = cachedCart): number { return cart?.items.length ?? 0; }
