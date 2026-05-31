import type { Cart } from '@/types/order';

export const CART_CHANGED_EVENT = 'codemarket:cart-changed';

export function emitCartChanged(cart?: Cart | null) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(CART_CHANGED_EVENT, { detail: cart ?? null }));
}

export function findCartItem(cart: Cart | null, productId: string) {
  return cart?.items.find((item) => item.productId === productId) ?? null;
}
