'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShoppingCart, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Toast } from '@/components/ui/toast';
import { cartApi } from '@/lib/commerce';

export function ProductDetailActions({ productId }: { productId: string }) {
  const router = useRouter();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [toastType, setToastType] = useState<'success' | 'error'>('success');
  const [loading, setLoading] = useState(false);

  async function addToCart(redirectToCheckout = false) {
    setLoading(true);
    setToast('');

    try {
      await cartApi.addItem(productId);
      setToastType('success');
      setToast('Da them vao gio hang.');
      if (redirectToCheckout) {
        router.push('/checkout');
      }
    } catch (error) {
      setToastType('error');
      setToast(error instanceof Error ? error.message : 'Khong the them vao gio hang.');
      setDialogOpen(true);
    } finally {
      setLoading(false);
      window.setTimeout(() => setToast(''), 2600);
    }
  }

  return (
    <>
      <div className="grid gap-3">
        <Button type="button" variant="yellow" className="w-full" onClick={() => addToCart()} disabled={loading}>
          <ShoppingCart className="h-4 w-4" />
          {loading ? 'Adding...' : 'Add to cart'}
        </Button>
        <Button type="button" variant="pink" className="w-full" onClick={() => addToCart(true)} disabled={loading}>
          <Zap className="h-4 w-4" />
          Buy now
        </Button>
      </div>
      <Dialog open={dialogOpen} title="Checkout MVP" onClose={() => setDialogOpen(false)}>
        <p className="text-sm font-semibold leading-6 text-muted">
          Vui long dang nhap va dam bao san pham da ton tai trong database backend truoc khi checkout.
        </p>
      </Dialog>
      <Toast message={toast} type={toastType} />
    </>
  );
}
