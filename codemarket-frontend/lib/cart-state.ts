import type { Cart } from '@/types/order';

export const CART_CHANGED_EVENT = 'codemarket:cart-changed';

let cachedCart: Cart | null | undefined;
let pendingCartRequest: Promise<Cart | null> | null = null;

export function emitCartChanged(cart?: Cart | null) {
  if (typeof window === 'undefined') return;
  cachedCart = cart ?? null;
  window.dispatchEvent(new CustomEvent(CART_CHANGED_EVENT, { detail: cachedCart }));
}

export function getCachedCart() {
  return cachedCart;
}

export function clearCartCache() {
  cachedCart = null;
  pendingCartRequest = null;
}

export async function getSharedCart(loadCart: () => Promise<Cart>) {
  if (cachedCart !== undefined) return cachedCart;
  if (!pendingCartRequest) {
    pendingCartRequest = loadCart()
      .then((cart) => {
        cachedCart = cart;
        return cart;
      })
      .finally(() => {
        pendingCartRequest = null;
      });
  }

  return pendingCartRequest;
}

export function findCartItem(cart: Cart | null, productId: string) {
  return cart?.items.find((item) => item.productId === productId) ?? null;
}

export function getCartCount(cart: Cart | null) {
  if (!cart) return 0;
  return new Set(cart.items.map((item) => item.productId)).size;
}
