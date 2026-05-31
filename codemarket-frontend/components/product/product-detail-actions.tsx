'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShoppingCart, Trash2, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Toast } from '@/components/ui/toast';
import { CART_CHANGED_EVENT, emitCartChanged, findCartItem } from '@/lib/cart-state';
import { cartApi } from '@/lib/commerce';
import { VI } from '@/lib/i18n/vi';
import type { CartItem } from '@/types/order';

export function ProductDetailActions({ productId }: { productId: string }) {
  const router = useRouter();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [toastType, setToastType] = useState<'success' | 'error'>('success');
  const [loading, setLoading] = useState(false);
  const [cartItem, setCartItem] = useState<CartItem | null>(null);

  useEffect(() => {
    let active = true;

    async function loadCartState() {
      try {
        const cart = await cartApi.getCart();
        if (active) setCartItem(findCartItem(cart, productId));
      } catch {
        if (active) setCartItem(null);
      }
    }

    function sync(event: Event) {
      const cart = (event as CustomEvent).detail ?? null;
      setCartItem(findCartItem(cart, productId));
    }

    void loadCartState();
    window.addEventListener(CART_CHANGED_EVENT, sync);
    return () => {
      active = false;
      window.removeEventListener(CART_CHANGED_EVENT, sync);
    };
  }, [productId]);

  async function addToCart(redirectToCheckout = false) {
    setLoading(true);
    setToast('');

    try {
      const cart = cartItem ? await cartApi.getCart() : await cartApi.addItem(productId);
      setCartItem(findCartItem(cart, productId));
      emitCartChanged(cart);
      setToastType('success');
      setToast(cartItem ? VI.CART.ALREADY_IN_CART : VI.CART.ADDED_TO_CART);
      if (redirectToCheckout) {
        router.push('/checkout');
      }
    } catch (error) {
      setToastType('error');
      setToast(error instanceof Error ? error.message : VI.MESSAGES.CANNOT_ADD_TO_CART);
      setDialogOpen(true);
    } finally {
      setLoading(false);
      window.setTimeout(() => setToast(''), 2600);
    }
  }

  async function removeFromCart() {
    if (!cartItem) return;
    setLoading(true);
    setToast('');

    try {
      const cart = await cartApi.removeItem(cartItem.id);
      setCartItem(null);
      emitCartChanged(cart);
      setToastType('success');
      setToast(VI.CART.REMOVED_FROM_CART);
    } catch (error) {
      setToastType('error');
      setToast(error instanceof Error ? error.message : VI.MESSAGES.CANNOT_UPDATE_CART);
      setDialogOpen(true);
    } finally {
      setLoading(false);
      window.setTimeout(() => setToast(''), 2600);
    }
  }

  return (
    <>
      <div className="grid gap-3">
        <Button type="button" variant="yellow" className="w-full" onClick={() => (cartItem ? removeFromCart() : addToCart())} disabled={loading}>
          {cartItem ? <Trash2 className="h-4 w-4" /> : <ShoppingCart className="h-4 w-4" />}
          {loading ? VI.COMMON.UPDATING : cartItem ? VI.CART.REMOVE_FROM_CART : VI.CART.ADD_TO_CART}
        </Button>
        <Button type="button" variant="pink" className="w-full" onClick={() => addToCart(true)} disabled={loading}>
          <Zap className="h-4 w-4" />
          {VI.CART.BUY_NOW}
        </Button>
      </div>
      <Dialog open={dialogOpen} title="Thanh toán thử nghiệm" onClose={() => setDialogOpen(false)}>
        <p className="text-sm font-semibold leading-6 text-muted">
          {VI.CART.CHECKOUT_NOTICE}
        </p>
      </Dialog>
      <Toast message={toast} type={toastType} />
    </>
  );
}
