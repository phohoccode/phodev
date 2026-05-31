'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { Button, buttonClassName } from '@/components/ui/button';
import { Toast } from '@/components/ui/toast';
import { cartApi } from '@/lib/commerce';
import { formatCurrency } from '@/lib/utils';
import type { Cart } from '@/types/order';

export default function CartPage() {
  const [cart, setCart] = useState<Cart | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [toastType, setToastType] = useState<'success' | 'error'>('success');

  async function loadCart() {
    setLoading(true);
    try {
      setCart(await cartApi.getCart());
    } catch (error) {
      setToastType('error');
      setMessage(error instanceof Error ? error.message : 'Khong the tai gio hang.');
    } finally {
      setLoading(false);
    }
  }

  async function updateQuantity(itemId: string, quantity: number) {
    if (quantity < 1) return;
    setCart(await cartApi.updateItem(itemId, quantity));
  }

  async function removeItem(itemId: string) {
    setCart(await cartApi.removeItem(itemId));
    setToastType('success');
    setMessage('Da xoa san pham khoi gio hang.');
    window.setTimeout(() => setMessage(''), 2200);
  }

  useEffect(() => {
    void loadCart();
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="neo-panel mb-6 bg-cyber p-6">
        <p className="text-sm font-black uppercase text-black">Cart</p>
        <h1 className="mt-2 text-4xl font-black uppercase text-black">Your cart</h1>
      </div>

      {loading ? <div className="neo-card p-6 font-black">Loading cart...</div> : null}

      {!loading && (!cart || cart.items.length === 0) ? (
        <div className="neo-card bg-white p-8 text-center">
          <h2 className="text-2xl font-black uppercase text-black">Cart is empty</h2>
          <p className="mt-2 text-sm font-semibold text-muted">Add source code or templates before checkout.</p>
          <Link href="/products" className={buttonClassName('yellow', 'mt-5')}>
            Browse products
          </Link>
        </div>
      ) : null}

      {!loading && cart && cart.items.length > 0 ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <section className="grid gap-4">
            {cart.items.map((item) => (
              <article key={item.id} className="neo-card bg-white p-4">
                <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-center">
                  <div>
                    <Link href={`/products/${item.product.slug}`} className="text-xl font-black uppercase text-black">
                      {item.product.title}
                    </Link>
                    <p className="mt-1 text-sm font-semibold text-muted">{item.product.category.name}</p>
                    <p className="mt-3 text-sm font-black text-black">{formatCurrency(item.price)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-10 w-10 px-0"
                      onClick={() => updateQuantity(item.id, item.quantity - 1)}
                    >
                      <Minus className="h-4 w-4" />
                    </Button>
                    <span className="grid h-10 min-w-12 place-items-center border-2 border-black bg-acid px-3 font-black shadow-brutal-sm">
                      {item.quantity}
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-10 w-10 px-0"
                      onClick={() => updateQuantity(item.id, item.quantity + 1)}
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="pink"
                      className="h-10 w-10 px-0"
                      onClick={() => removeItem(item.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </article>
            ))}
          </section>

          <aside className="neo-card h-fit bg-white p-5">
            <h2 className="border-b-2 border-black pb-3 text-2xl font-black uppercase text-black">Summary</h2>
            <div className="mt-4 flex justify-between text-sm font-black uppercase">
              <span>Items</span>
              <span>{cart.itemCount}</span>
            </div>
            <div className="mt-3 flex justify-between text-xl font-black">
              <span>Total</span>
              <span>{formatCurrency(cart.subtotal)}</span>
            </div>
            <Link href="/checkout" className={buttonClassName('pink', 'mt-5 w-full')}>
              Checkout
            </Link>
          </aside>
        </div>
      ) : null}

      <Toast message={message} type={toastType} />
    </div>
  );
}
